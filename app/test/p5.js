// P5 Zero-Cost Anti-Crack Licensing, WhatsApp Plans, Hard Gates & Build/UI checks.
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const { OWNER_WHATSAPP, PLAN_CATALOG } = require('../shared/constants.js');
const {
  createLicenseManager,
  PUBLIC_KEY_PEM: LICENSE_PUBLIC_KEY_PEM,
  STARTER_GRACE_MS,
  CLOCK_ROLLBACK_TOLERANCE_MS,
  CHECKIN_DRIFT_TOLERANCE_MS,
  TRIAL_LEASE_DAYS,
  PAID_LEASE_DAYS,
} = require('../electron/license.js');
const {
  PLANS: ISSUE_PLANS,
  PUBLIC_KEY_PEM: ISSUE_PUBLIC_KEY_PEM,
  createOfflineKey,
  verifyOfflineKey,
  signPayload,
} = require('../scripts/issue-license.js');
const { PrintServer } = require('../server/index.js');

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'vendor') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function collectUniqueIds(html, label) {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  const dups = [];
  for (const id of ids) {
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  assert.deepStrictEqual(dups, [], `duplicate HTML IDs in ${label}: ${dups.join(', ')}`);
  return ids;
}

function extractTranslationMap(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const m = /const T = (\{[\s\S]*?\n\});/.exec(src);
  assert.ok(m, `const T = {...} must exist in ${filePath}`);
  const ctx = {};
  vm.runInNewContext(`this.T = ${m[1]}`, ctx);
  return ctx.T;
}

function makeMockRegistry(initial = {}) {
  let store = {
    firstBootAt: Number(initial.firstBootAt) || 0,
    lastSeen: Number(initial.lastSeen) || 0,
    revoked: !!initial.revoked,
  };
  return {
    read() {
      return { ...store };
    },
    write(next) {
      store = {
        firstBootAt: Number(next.firstBootAt) || 0,
        lastSeen: Number(next.lastSeen) || 0,
        revoked: !!next.revoked,
      };
    },
    snapshot() {
      return { ...store };
    },
  };
}

function makeMockSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (str) => Buffer.from(str, 'utf8').map((b) => b ^ 0x5a),
    decryptString: (buf) => Buffer.from(buf).map((b) => b ^ 0x5a).toString('utf8'),
  };
}

function makeSignedOnlineLease(payloadObj, privPem) {
  const signed = signPayload(payloadObj, privPem);
  return { payload: signed.payload, sig: signed.sig };
}

async function runP5Tests(ok) {
  const appRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(appRoot, '..');
  const siteRoot = path.join(repoRoot, 'site');

  // In-memory Ed25519 keypair so tests never depend on any external machine scratch file.
  const { publicKey: testPubKeyObj, privateKey: testPrivKeyObj } = crypto.generateKeyPairSync('ed25519');
  const testPubPem = testPubKeyObj.export({ type: 'spki', format: 'pem' });
  const testPrivPem = testPrivKeyObj.export({ type: 'pkcs8', format: 'pem' });

  // 1. Constants, package.json v1.5.0, afterPack hook, and embedded Ed25519 public key parity
  {
    assert.strictEqual(OWNER_WHATSAPP, '+917842076378');
    assert.deepStrictEqual(PLAN_CATALOG['1m'], { id: '1m', label: '1 Month', days: 30, mrp: 149, price: 149, save: 0 });
    assert.deepStrictEqual(PLAN_CATALOG['3m'], { id: '3m', label: '3 Months', days: 90, mrp: 447, price: 399, save: 48 });
    assert.deepStrictEqual(PLAN_CATALOG['6m'], { id: '6m', label: '6 Months', days: 180, mrp: 894, price: 699, save: 195 });
    assert.deepStrictEqual(PLAN_CATALOG['1y'], { id: '1y', label: '1 Year', days: 365, mrp: 1788, price: 1199, save: 589 });
    assert.deepStrictEqual(PLAN_CATALOG.lifetime_offline, {
      id: 'lifetime_offline',
      label: 'Lifetime Offline',
      days: null,
      mrp: null,
      price: null,
      save: 0,
      offlineOnly: true,
    });
    assert.deepStrictEqual(PLAN_CATALOG.custom, {
      id: 'custom',
      label: 'Custom Plan',
      days: null,
      mrp: null,
      price: null,
      save: 0,
    });

    for (const id of ['1m', '3m', '6m', '1y', 'lifetime_offline', 'custom']) {
      assert.deepStrictEqual(ISSUE_PLANS[id], PLAN_CATALOG[id], `issue-license.js PLANS.${id} must match PLAN_CATALOG`);
    }

    assert.strictEqual(
      LICENSE_PUBLIC_KEY_PEM.trim(),
      ISSUE_PUBLIC_KEY_PEM.trim(),
      'license.js and issue-license.js must embed the exact same Ed25519 PUBLIC_KEY_PEM',
    );
    assert.ok(!LICENSE_PUBLIC_KEY_PEM.includes('PRIVATE KEY'));

    const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
    const verParts = String(pkg.version || '').split('.').map(Number);
    assert.ok(
      verParts.length === 3 && verParts[0] >= 1 && (verParts[0] > 1 || verParts[1] >= 5),
      `app/package.json version must be >= 1.5.0 (got ${pkg.version})`,
    );
    assert.strictEqual(pkg.build && pkg.build.afterPack, 'electron/afterPack.js');

    const afterPackSrc = fs.readFileSync(path.join(appRoot, 'electron', 'afterPack.js'), 'utf8');
    for (const flag of [
      'RunAsNode',
      'EnableNodeOptionsEnvironmentVariable',
      'EnableNodeCliInspectArguments',
      'EnableEmbeddedAsarIntegrityValidation',
      'OnlyLoadAppFromAsar',
    ]) {
      assert.ok(afterPackSrc.includes(flag), `afterPack.js missing fuse ${flag}`);
    }

    ok('P5 constants (OWNER_WHATSAPP, PLAN_CATALOG ₹149–₹1,199/lifetime_offline/custom), public-key parity, v1.5.0 & afterPack fuses');
  }

  // 2. 48h TRIAL_STARTER -> NEEDS_ONLINE + lic.bin deletion blocked by Registry/monotonic watermark
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p5-starter-'));
    try {
      const reg = makeMockRegistry();
      let curNow = Date.parse('2026-12-15T10:00:00.000Z');
      const mgr1 = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-starter-01',
        logger: { log() {}, error() {} },
      });

      const s0 = mgr1.getStatus();
      assert.strictEqual(s0.state, 'TRIAL_STARTER');
      assert.strictEqual(s0.allowed, true);
      assert.strictEqual(s0.cloudAllowed, true);
      assert.ok(fs.existsSync(path.join(dir, 'lic.bin')), 'lic.bin must be created on boot');
      assert.ok(fs.readFileSync(path.join(dir, 'lic.bin')).subarray(0, 9).toString('utf8') === 'PSALIC1E\0');

      curNow += STARTER_GRACE_MS + 1000;
      const sExpired = mgr1.getStatus();
      assert.strictEqual(sExpired.state, 'NEEDS_ONLINE');
      assert.strictEqual(sExpired.allowed, false);
      assert.strictEqual(sExpired.cloudAllowed, false);

      // Delete lic.bin + lic.bin.bak and reboot: Registry watermarks must still block starter reset!
      fs.rmSync(path.join(dir, 'lic.bin'), { force: true });
      fs.rmSync(path.join(dir, 'lic.bin.bak'), { force: true });

      const mgr2 = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-starter-01',
        logger: { log() {}, error() {} },
      });
      const sReboot = mgr2.getStatus();
      assert.strictEqual(sReboot.state, 'NEEDS_ONLINE', 'deleting lic.bin must not reset 48h starter grace');
      assert.strictEqual(sReboot.allowed, false);
      ok('P5 license.js 48h TRIAL_STARTER -> NEEDS_ONLINE & lic.bin deletion blocked by Registry watermark');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. CLOCK_ROLLBACK (< lastSeen - 5m) and CLOCK_WRONG (±30m drift without wiping existing valid lease)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p5-clock-'));
    try {
      const reg = makeMockRegistry();
      let curNow = Date.parse('2026-12-15T10:00:00.000Z');
      let nextIssuedAt = curNow;
      let leaseMode = 'trial';

      const mgr = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-clock-01',
        fetchFn: async (_url, init) => {
          const body = JSON.parse(init.body);
          const payload = {
            v: 1,
            m: body.machineHash,
            shopId: '11111111-1111-4111-8111-111111111111',
            plan: leaseMode,
            paid: leaseMode !== 'trial',
            trialEnds: new Date(curNow + 30 * 86400000).toISOString(),
            paidUntil: null,
            cloudUntil: new Date(curNow + 30 * 86400000).toISOString(),
            issuedAt: new Date(nextIssuedAt).toISOString(),
            leaseEnds: new Date(curNow + TRIAL_LEASE_DAYS * 86400000).toISOString(),
          };
          return {
            ok: true,
            status: 200,
            json: async () => makeSignedOnlineLease(payload, testPrivPem),
          };
        },
        logger: { log() {}, error() {} },
      });

      // a) Clock wrong during starter check-in (> 30m drift) without active lease -> surfaces CLOCK_WRONG
      nextIssuedAt = curNow + CHECKIN_DRIFT_TOLERANCE_MS + 10 * 60 * 1000;
      const badClockFirst = await mgr.checkIn({ force: true });
      assert.strictEqual(badClockFirst.ok, false);
      assert.strictEqual(badClockFirst.code, 'CLOCK_WRONG');
      assert.strictEqual(mgr.getStatus().state, 'CLOCK_WRONG');
      assert.strictEqual(mgr.getStatus().allowed, false);

      // b) Drift within ±30m (e.g. +20m) succeeds cleanly and grants 14-day TRIAL_ACTIVE lease
      nextIssuedAt = curNow + 20 * 60 * 1000;
      const okCheck = await mgr.checkIn({ force: true });
      assert.strictEqual(okCheck.ok, true);
      assert.strictEqual(mgr.getStatus().state, 'TRIAL_ACTIVE');
      assert.strictEqual(mgr.getStatus().allowed, true);

      // c) Later checkIn with >30m drift returns CLOCK_WRONG WITHOUT wiping the valid existing lease
      curNow += 2 * 60 * 60 * 1000;
      nextIssuedAt = curNow - (CHECKIN_DRIFT_TOLERANCE_MS + 15 * 60 * 1000);
      const driftFail = await mgr.checkIn({ force: true });
      assert.strictEqual(driftFail.ok, false);
      assert.strictEqual(driftFail.code, 'CLOCK_WRONG');
      assert.strictEqual(mgr.getStatus().state, 'TRIAL_ACTIVE', 'existing valid lease must NOT be wiped by drift check');
      assert.strictEqual(mgr.getStatus().allowed, true);

      // d) Clock rollback (> 5m backwards) -> CLOCK_ROLLBACK, allowed: false, checkIn/applyKey refused
      curNow -= CLOCK_ROLLBACK_TOLERANCE_MS + 60 * 1000;
      const rb = mgr.getStatus();
      assert.strictEqual(rb.state, 'CLOCK_ROLLBACK');
      assert.strictEqual(rb.allowed, false);
      assert.strictEqual(rb.cloudAllowed, false);
      assert.strictEqual((await mgr.checkIn({ force: true })).code, 'CLOCK_ROLLBACK');
      const sampleKey = createOfflineKey({ plan: '1m', machine: '*', nowMs: curNow }, testPrivPem);
      assert.strictEqual(mgr.applyKey(sampleKey).code, 'CLOCK_ROLLBACK');

      ok('P5 license.js CLOCK_ROLLBACK (< lastSeen-5m) & CLOCK_WRONG (±30m drift without wiping existing lease)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4. Online Ed25519 leases: 14d trial, 30d paid, TRIAL_EXPIRED, SUBSCRIPTION_EXPIRED, REVOKED, DEVICE_LIMIT
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p5-online-'));
    try {
      const reg = makeMockRegistry();
      let curNow = Date.parse('2026-12-15T12:00:00.000Z');
      const DAY_MS = 86400000;
      const trialEndsMs = curNow + 30 * DAY_MS;
      let serverBehavior = 'trial_14d';

      const mgr = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-online-01',
        fetchFn: async (_url, init) => {
          const { machineHash } = JSON.parse(init.body);
          if (serverBehavior === 'revoked') {
            return { ok: false, status: 403, json: async () => ({ code: 'REVOKED', error: 'License revoked' }) };
          }
          if (serverBehavior === 'device_limit') {
            return { ok: false, status: 403, json: async () => ({ code: 'DEVICE_LIMIT', error: 'Device limit reached' }) };
          }
          if (serverBehavior === 'paid_30d') {
            const paidUntilMs = curNow + 90 * DAY_MS;
            const leaseEndsMs = curNow + PAID_LEASE_DAYS * DAY_MS;
            return {
              ok: true,
              status: 200,
              json: async () =>
                makeSignedOnlineLease(
                  {
                    v: 1,
                    m: machineHash,
                    shopId: '22222222-2222-4222-8222-222222222222',
                    plan: '3m',
                    paid: true,
                    trialEnds: new Date(trialEndsMs).toISOString(),
                    paidUntil: new Date(paidUntilMs).toISOString(),
                    cloudUntil: new Date(paidUntilMs).toISOString(),
                    issuedAt: new Date(curNow).toISOString(),
                    leaseEnds: new Date(leaseEndsMs).toISOString(),
                  },
                  testPrivPem,
                ),
            };
          }
          return {
            ok: true,
            status: 200,
            json: async () =>
              makeSignedOnlineLease(
                {
                  v: 1,
                  m: machineHash,
                  shopId: null,
                  plan: 'trial',
                  paid: false,
                  trialEnds: new Date(trialEndsMs).toISOString(),
                  paidUntil: null,
                  cloudUntil: new Date(trialEndsMs).toISOString(),
                  issuedAt: new Date(curNow).toISOString(),
                  leaseEnds: new Date(curNow + TRIAL_LEASE_DAYS * DAY_MS).toISOString(),
                },
                testPrivPem,
              ),
          };
        },
        logger: { log() {}, error() {} },
      });

      // 14d trial lease
      assert.strictEqual((await mgr.checkIn({ force: true })).ok, true);
      let st = mgr.getStatus();
      assert.strictEqual(st.state, 'TRIAL_ACTIVE');
      assert.strictEqual(st.allowed, true);
      assert.strictEqual(st.cloudAllowed, true);
      assert.strictEqual(st.daysLeft, 30);

      // Past 14d leaseEnds (day 15, before 30d trialEnds) -> NEEDS_ONLINE
      curNow += (TRIAL_LEASE_DAYS + 1) * DAY_MS;
      st = mgr.getStatus();
      assert.strictEqual(st.state, 'NEEDS_ONLINE');
      assert.strictEqual(st.allowed, false);

      // Refresh past 30d trialEnds (with valid 14d lease issued earlier on day 20) -> TRIAL_EXPIRED
      curNow = trialEndsMs - 5 * DAY_MS;
      assert.strictEqual((await mgr.checkIn({ force: true })).ok, true);
      curNow = trialEndsMs + 1000;
      st = mgr.getStatus();
      assert.strictEqual(st.state, 'TRIAL_EXPIRED');
      assert.strictEqual(st.allowed, false);

      // Paid 30d lease (3m plan) -> LICENSED -> SUBSCRIPTION_EXPIRED after paidUntil
      serverBehavior = 'paid_30d';
      assert.strictEqual((await mgr.checkIn({ force: true })).ok, true);
      st = mgr.getStatus();
      assert.strictEqual(st.state, 'LICENSED');
      assert.strictEqual(st.plan, '3m');
      assert.strictEqual(st.allowed, true);
      assert.strictEqual(st.cloudAllowed, true);

      curNow += 95 * DAY_MS;
      st = mgr.getStatus();
      assert.strictEqual(st.state, 'SUBSCRIPTION_EXPIRED');
      assert.strictEqual(st.allowed, false);

      // DEVICE_LIMIT
      serverBehavior = 'device_limit';
      const dl = await mgr.checkIn({ force: true });
      assert.strictEqual(dl.code, 'DEVICE_LIMIT');
      assert.strictEqual(mgr.getStatus().state, 'DEVICE_LIMIT');
      assert.strictEqual(mgr.getStatus().allowed, false);

      // REVOKED (persists across lic.bin deletion via Registry)
      serverBehavior = 'revoked';
      const rv = await mgr.checkIn({ force: true });
      assert.strictEqual(rv.code, 'REVOKED');
      assert.strictEqual(mgr.getStatus().state, 'REVOKED');
      assert.strictEqual(mgr.getStatus().allowed, false);
      assert.strictEqual(reg.snapshot().revoked, true);

      fs.rmSync(path.join(dir, 'lic.bin'), { force: true });
      const mgrAfterDelete = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-online-01',
        logger: { log() {}, error() {} },
      });
      assert.strictEqual(mgrAfterDelete.getStatus().state, 'REVOKED');

      ok('P5 license.js online Ed25519 leases (14d trial, 30d paid, NEEDS_ONLINE, TRIAL_EXPIRED, SUBSCRIPTION_EXPIRED, DEVICE_LIMIT, REVOKED)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 5. Offline PSA1.* keys: *, full machineHash, 12-char machineCode prefix, tampered sig, lifetime_offline + cloudUntil
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p5-offline-'));
    try {
      let curNow = Date.parse('2026-12-15T12:00:00.000Z');
      const DAY_MS = 86400000;
      const reg = makeMockRegistry();
      const mgr = createLicenseManager({
        dataRoot: dir,
        publicKeyPem: testPubPem,
        safeStorage: makeMockSafeStorage(),
        registry: reg,
        now: () => curNow,
        getMachineId: () => 'shop-pc-offline-01',
        logger: { log() {}, error() {} },
      });

      // Wrong machine rejected
      const wrongKey = createOfflineKey({ plan: '1m', machine: 'deadbeef1234', nowMs: curNow }, testPrivPem);
      assert.strictEqual(mgr.applyKey(wrongKey).code, 'INVALID_KEY');

      // Tampered signature rejected (both by license.js and issue-license.js verifyOfflineKey)
      const starKey = createOfflineKey({ plan: '1m', machine: '*', nowMs: curNow }, testPrivPem);
      assert.strictEqual(verifyOfflineKey(starKey, testPubPem).valid, true);
      const parts = starKey.split('.');
      const badSig = parts[2].slice(0, -4) + (parts[2].endsWith('AAAA') ? 'BBBB' : 'AAAA');
      const tamperedKey = `${parts[0]}.${parts[1]}.${badSig}`;
      assert.strictEqual(verifyOfflineKey(tamperedKey, testPubPem).valid, false);
      assert.strictEqual(verifyOfflineKey(starKey).valid, false, 'real embedded PUBLIC_KEY_PEM must reject test-signed key');
      assert.strictEqual(mgr.applyKey(tamperedKey).code, 'INVALID_KEY');

      // Wildcard '*' key accepted
      const resStar = mgr.applyKey(starKey);
      assert.strictEqual(resStar.ok, true);
      assert.strictEqual(resStar.status.state, 'LICENSED');
      assert.strictEqual(resStar.status.plan, '1m');
      assert.strictEqual(resStar.status.allowed, true);
      assert.strictEqual(resStar.status.cloudAllowed, true);

      // Full 64-hex machineHash key accepted
      const fullHashKey = createOfflineKey({ plan: '3m', machine: mgr.machineHash, nowMs: curNow }, testPrivPem);
      const resHash = mgr.applyKey(fullHashKey);
      assert.strictEqual(resHash.ok, true);
      assert.strictEqual(resHash.status.plan, '3m');

      // 12-char machineCode prefix key accepted
      assert.strictEqual(mgr.machineCode.length, 12);
      const prefixKey = createOfflineKey({ plan: '6m', machine: mgr.machineCode, nowMs: curNow }, testPrivPem);
      const resPrefix = mgr.applyKey(prefixKey);
      assert.strictEqual(resPrefix.ok, true);
      assert.strictEqual(resPrefix.status.plan, '6m');

      // lifetime_offline without cloudDays -> allowed: true, lifetime: true, cloudAllowed: false
      const lifeNoCloud = createOfflineKey({ plan: 'lifetime_offline', machine: mgr.machineCode, nowMs: curNow }, testPrivPem);
      const resLife1 = mgr.applyKey(lifeNoCloud);
      assert.strictEqual(resLife1.ok, true);
      assert.strictEqual(resLife1.status.state, 'LICENSED');
      assert.strictEqual(resLife1.status.lifetime, true);
      assert.strictEqual(resLife1.status.allowed, true);
      assert.strictEqual(resLife1.status.cloudAllowed, false);

      // lifetime_offline with --cloud-days 30 -> cloudAllowed: true while cloudUntil > now, then false after 30d while allowed stays true!
      const lifeWithCloud = createOfflineKey(
        { plan: 'lifetime_offline', machine: mgr.machineCode, cloudDays: 30, nowMs: curNow },
        testPrivPem,
      );
      const resLife2 = mgr.applyKey(lifeWithCloud);
      assert.strictEqual(resLife2.ok, true);
      assert.strictEqual(resLife2.status.allowed, true);
      assert.strictEqual(resLife2.status.cloudAllowed, true);

      curNow += 31 * DAY_MS;
      const afterCloudAddon = mgr.getStatus();
      assert.strictEqual(afterCloudAddon.state, 'LICENSED');
      assert.strictEqual(afterCloudAddon.allowed, true, 'lifetime_offline must stay allowed after cloudUntil expires');
      assert.strictEqual(afterCloudAddon.cloudAllowed, false, 'cloudAllowed must drop to false after cloudUntil expires');

      ok('P5 offline PSA1.* keys (*, machineHash, 12-char machineCode, tampered rejected, lifetime_offline cloudAllowed gating)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 6. Server hard gates (PrintServer with isAllowed: () => false)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p5-gate-'));
    let gateAllowed = true;
    const srv = new PrintServer({
      dataDir: dir,
      publicDir: path.join(appRoot, 'public'),
      preferredPort: 49520,
      isAllowed: () => gateAllowed,
      getLicenseStatus: () => ({
        state: gateAllowed ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED',
        allowed: gateAllowed,
        cloudAllowed: gateAllowed,
        plan: 'trial',
        daysLeft: gateAllowed ? 15 : 0,
      }),
      logger: { log() {}, error: console.error },
    });
    const port = await srv.start();
    const base = `http://127.0.0.1:${port}`;
    const shopToken = srv.store.getSettings().shopToken;
    const shopHeaders = { 'x-shop-token': shopToken };

    try {
      // Create one order while allowed
      const f1 = new FormData();
      f1.append('customer', 'Pre-Lock Student');
      f1.append('copies', '1');
      f1.append('pages', '2');
      f1.append('file', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'prelock.pdf');
      const ordRes = await fetch(`${base}/api/orders`, { method: 'POST', body: f1 });
      assert.strictEqual(ordRes.status, 201);
      const ord = await ordRes.json();

      // Lock license
      gateAllowed = false;

      // POST /api/orders -> 402
      const f2 = new FormData();
      f2.append('copies', '1');
      f2.append('pages', '1');
      f2.append('file', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'blocked.pdf');
      const blockedUpload = await fetch(`${base}/api/orders`, { method: 'POST', body: f2 });
      assert.strictEqual(blockedUpload.status, 402, 'POST /api/orders must return 402 when !isAllowed()');
      assert.strictEqual((await blockedUpload.json()).code, 'TRIAL_EXPIRED');

      // POST /api/orders/:id/approve -> 402
      const blockedApprove = await fetch(`${base}/api/orders/${ord.id}/approve`, {
        method: 'POST',
        headers: shopHeaders,
      });
      assert.strictEqual(blockedApprove.status, 402, 'POST /api/orders/:id/approve must return 402 when !isAllowed()');
      assert.strictEqual((await blockedApprove.json()).code, 'TRIAL_EXPIRED');

      // Read-only accounting/status routes remain 200
      for (const route of ['/api/orders', '/api/reports', '/api/khata', '/api/license']) {
        const res = await fetch(`${base}${route}`, { headers: shopHeaders });
        assert.strictEqual(res.status, 200, `GET ${route} must return 200 when locked for CSV/status access`);
        if (route === '/api/license') {
          const body = await res.json();
          assert.strictEqual(body.license && body.license.allowed, false);
          assert.strictEqual(body.license && body.license.state, 'TRIAL_EXPIRED');
        }
      }

      ok('P5 PrintServer hard gates (POST /api/orders & /approve -> 402; GET orders/reports/khata/license -> 200)');
    } finally {
      await srv.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 7. UI Plan cards, exact ₹149/399/699/1199 pricing, WhatsApp +917842076378, T.en/hi/te parity, unique IDs & node --check
  {
    const rendererHtmlPath = path.join(appRoot, 'electron', 'renderer', 'index.html');
    const rendererJsPath = path.join(appRoot, 'electron', 'renderer', 'app.js');
    const siteIndexPath = path.join(siteRoot, 'index.html');
    const siteDownloadPath = path.join(siteRoot, 'download.html');

    const rendererHtml = fs.readFileSync(rendererHtmlPath, 'utf8');
    const rendererJs = fs.readFileSync(rendererJsPath, 'utf8');
    const siteIndexHtml = fs.readFileSync(siteIndexPath, 'utf8');
    const siteDownloadHtml = fs.readFileSync(siteDownloadPath, 'utf8');

    const rendererIds = collectUniqueIds(rendererHtml, 'app/electron/renderer/index.html');
    collectUniqueIds(siteIndexHtml, 'site/index.html');
    collectUniqueIds(siteDownloadHtml, 'site/download.html');

    for (const reqId of [
      'view-plan',
      'navPlan',
      'navPlanBadge',
      'planStatusCard',
      'planStateBadge',
      'planCloudBadge',
      'planCurrentPlan',
      'planDaysLeft',
      'planMachineCode',
      'planCopyMachineBtn',
      'planCardsGrid',
      'planKeyInput',
      'planApplyKeyBtn',
      'planRefreshBtn',
      'planExportCsvBtn',
      'openCounter',
      'buyPlan',
      'zPhone',
      'wPhone',
    ]) {
      assert.ok(rendererIds.includes(reqId), `renderer/index.html missing #${reqId}`);
    }

    for (const planId of ['1m', '3m', '6m', '1y', 'lifetime_offline']) {
      assert.ok(rendererHtml.includes(`data-plan-card="${planId}"`), `missing plan card ${planId}`);
    }
    for (const priceStr of ['₹149', '₹399', '₹699', '₹1,199']) {
      assert.ok(rendererHtml.includes(priceStr), `renderer/index.html missing price ${priceStr}`);
      assert.ok(siteIndexHtml.includes(priceStr), `site/index.html missing price ${priceStr}`);
    }
    assert.ok(rendererHtml.includes('+91 7842076378'), 'renderer/index.html missing WhatsApp +91 7842076378');
    assert.ok(rendererJs.includes("const OWNER_WHATSAPP = '+917842076378'"), 'renderer/app.js missing OWNER_WHATSAPP');
    assert.ok(siteIndexHtml.includes('wa.me/917842076378'), 'site/index.html missing wa.me/917842076378');
    assert.ok(siteDownloadHtml.includes('wa.me/917842076378'), 'site/download.html missing wa.me/917842076378');

    const T = extractTranslationMap(rendererJsPath);
    assert.ok(T.en && T.hi && T.te);
    const enKeys = Object.keys(T.en).sort();
    const hiKeys = Object.keys(T.hi).sort();
    const teKeys = Object.keys(T.te).sort();
    assert.deepStrictEqual(hiKeys, enKeys, 'renderer/app.js T.hi keys must match T.en');
    assert.deepStrictEqual(teKeys, enKeys, 'renderer/app.js T.te keys must match T.en');
    for (const lang of ['en', 'hi', 'te']) {
      for (const k of enKeys) {
        assert.ok(typeof T[lang][k] === 'string' && T[lang][k].trim().length > 0, `T.${lang}.${k} empty`);
      }
    }
    const htmlI18nKeys = [...rendererHtml.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    for (const key of htmlI18nKeys) {
      assert.ok(Object.prototype.hasOwnProperty.call(T.en, key), `renderer/index.html data-i18n="${key}" missing in T.en`);
    }

    const jsFiles = [
      ...collectJsFiles(appRoot),
      ...collectJsFiles(siteRoot),
    ];
    for (const jsFile of jsFiles) {
      execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
    }

    ok(`P5 UI Plan cards, ₹149–₹1,199 pricing, WhatsApp +917842076378, T.en/hi/te parity (${enKeys.length} keys), ${rendererIds.length} unique IDs & node --check (${jsFiles.length} JS files)`);
  }
}

module.exports = { runP5Tests };

if (require.main === module) {
  runP5Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P5 TEST FAILED:', err);
    process.exit(1);
  });
}

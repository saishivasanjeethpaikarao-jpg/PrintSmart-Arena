// PrintSmart Arena — Desktop Main-Process Anti-Crack Licensing Engine.
// Verifies Ed25519 online leases & offline PSA1 keys, stores encrypted lic.bin via safeStorage,
// and mirrors monotonic watermarks into HKCU\Software\PrintSmartArena on Windows.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { SUPABASE_URL, SUPABASE_ANON_KEY } = require('../cloud/config.js');
const { PLAN_CATALOG, OWNER_WHATSAPP } = require('../shared/constants.js');

const PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MCowBQYDK2VwAyEA4FKJeqq2Gm06VOMuSa0d1OBqjd3K8zPaF7J/dfHVLyI=',
  '-----END PUBLIC KEY-----',
].join('\n');

const SALT = 'printsmart-arena-v1';
const DAY_MS = 24 * 60 * 60 * 1000;
const STARTER_GRACE_MS = 48 * 60 * 60 * 1000; // 48 hours offline starter grace
const TRIAL_LEASE_DAYS = 14;
const PAID_LEASE_DAYS = 30;
const REFRESH_AFTER_MS = 2 * DAY_MS;
const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes
const CHECKIN_DRIFT_TOLERANCE_MS = 30 * 60 * 1000; // +/- 30 minutes
const BACKGROUND_POLL_MS = 6 * 60 * 60 * 1000; // 6 hours

const REG_KEY_PATH = 'HKCU\\Software\\PrintSmartArena';
const MAGIC_ENC = Buffer.from('PSALIC1E\0', 'utf8');
const MAGIC_PLAIN = Buffer.from('PSALIC1P\0', 'utf8');

const ALLOWED_STATES = Object.freeze(['TRIAL_STARTER', 'TRIAL_ACTIVE', 'LICENSED']);
const LOCKED_STATES = Object.freeze([
  'TRIAL_EXPIRED',
  'SUBSCRIPTION_EXPIRED',
  'NEEDS_ONLINE',
  'CLOCK_ROLLBACK',
  'CLOCK_WRONG',
  'REVOKED',
  'DEVICE_LIMIT',
]);

function resolveRawMachineId(deps = {}) {
  if (typeof deps.getMachineId === 'function') {
    try {
      const v = deps.getMachineId();
      if (v) return String(v);
    } catch {}
  }
  if (typeof deps.machineId === 'string' && deps.machineId.trim()) {
    return deps.machineId.trim();
  }
  try {
    const { machineIdSync } = require('node-machine-id');
    const id = machineIdSync(true);
    if (id) return String(id);
  } catch {}
  try {
    return `${os.hostname()}${os.arch()}`;
  } catch {
    return 'unknown-machine';
  }
}

function parseTimeMs(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : null;
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const parsed = Date.parse(s);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function toIsoOrNull(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

function matchesMachine(target, machineHash) {
  if (typeof target !== 'string' || !target) return false;
  const clean = target.trim();
  if (clean === '*') return true;
  const lower = clean.toLowerCase();
  if (lower === machineHash) return true;
  return lower.length >= 12 && /^[0-9a-f]+$/.test(lower) && machineHash.startsWith(lower);
}

function writeAtomicBuffer(file, buf) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.tmp`;
  const bak = `${file}.bak`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    let offset = 0;
    while (offset < buf.length) {
      offset += fs.writeSync(fd, buf, offset, buf.length - offset);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, bak);
  } catch {
    /* backup is best effort */
  }
  fs.renameSync(tmp, file);
}

function createWindowsRegistryAdapter(logger = console) {
  if (process.platform !== 'win32') {
    return {
      read() {
        return { firstBootAt: 0, lastSeen: 0, revoked: false };
      },
      write() {},
    };
  }
  return {
    read() {
      const out = { firstBootAt: 0, lastSeen: 0, revoked: false };
      try {
        const stdout = execFileSync('reg.exe', ['query', REG_KEY_PATH], {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 2000,
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        for (const line of String(stdout || '').split(/\r?\n/)) {
          const m = /^\s*(firstBootAt|lastSeen|revoked)\s+REG_\w+\s+(.+?)\s*$/i.exec(line);
          if (!m) continue;
          const name = m[1].toLowerCase();
          const val = m[2].trim();
          if (name === 'firstbootat') {
            const n = Number(val);
            if (Number.isFinite(n) && n > 0) out.firstBootAt = n;
          } else if (name === 'lastseen') {
            const n = Number(val);
            if (Number.isFinite(n) && n > 0) out.lastSeen = n;
          } else if (name === 'revoked') {
            out.revoked = val === '1' || val.toLowerCase() === '0x1' || val.toLowerCase() === 'true';
          }
        }
      } catch {
        /* key may not exist on first boot */
      }
      return out;
    },
    write({ firstBootAt, lastSeen, revoked }) {
      const pairs = [
        ['firstBootAt', String(Math.floor(Number(firstBootAt) || 0))],
        ['lastSeen', String(Math.floor(Number(lastSeen) || 0))],
        ['revoked', revoked ? '1' : '0'],
      ];
      for (const [name, val] of pairs) {
        try {
          execFileSync(
            'reg.exe',
            ['add', REG_KEY_PATH, '/v', name, '/t', 'REG_SZ', '/d', val, '/f'],
            {
              windowsHide: true,
              timeout: 2000,
              stdio: ['ignore', 'ignore', 'ignore'],
            }
          );
        } catch (err) {
          logger.error?.('[license] registry write failed:', name, err?.message || err);
        }
      }
    },
  };
}

function createLicenseManager(deps = {}) {
  const dataRoot = deps.dataRoot || os.tmpdir();
  const safeStorage = deps.safeStorage || null;
  const supabaseUrl = String(deps.supabaseUrl || SUPABASE_URL).replace(/\/+$/, '');
  const supabaseAnonKey = String(deps.supabaseAnonKey || SUPABASE_ANON_KEY);
  const getAccessToken = typeof deps.getAccessToken === 'function' ? deps.getAccessToken : null;
  const getPhone = typeof deps.getPhone === 'function' ? deps.getPhone : null;
  const fetchFn = typeof deps.fetchFn === 'function' ? deps.fetchFn : globalThis.fetch;
  const now = typeof deps.now === 'function' ? deps.now : () => Date.now();
  const onChange = typeof deps.onChange === 'function' ? deps.onChange : null;
  const logger = deps.logger || console;
  const selftest = !!deps.selftest;

  const publicKey = crypto.createPublicKey(deps.publicKeyPem || PUBLIC_KEY_PEM);
  const rawMachineId = resolveRawMachineId(deps);
  const machineHash = crypto.createHash('sha256').update(`${rawMachineId}${SALT}`).digest('hex');
  const machineCode = machineHash.slice(0, 12).toUpperCase();

  const licFile = path.join(dataRoot, 'lic.bin');
  const hasCustomRegistry = deps.registry !== undefined;
  const registry =
    deps.registry === null || deps.registry === false
      ? { read: () => ({ firstBootAt: 0, lastSeen: 0, revoked: false }), write: () => {} }
      : deps.registry || createWindowsRegistryAdapter(logger);

  function canEncrypt() {
    try {
      return !!(safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  }

  function verifyOnlineLease(leaseObj) {
    if (!leaseObj || typeof leaseObj !== 'object') return null;
    if (typeof leaseObj.payload !== 'string' || typeof leaseObj.sig !== 'string') return null;
    try {
      const payloadBuf = Buffer.from(leaseObj.payload, 'base64');
      const sigBuf = Buffer.from(leaseObj.sig, 'base64');
      if (!payloadBuf.length || !sigBuf.length) return null;
      if (!crypto.verify(null, payloadBuf, publicKey, sigBuf)) return null;
      const p = JSON.parse(payloadBuf.toString('utf8'));
      if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
      if (p.v !== undefined && p.v !== 1) return null;
      if (p.m !== machineHash) return null;
      return p;
    } catch {
      return null;
    }
  }

  function verifyOfflineKey(rawKey) {
    const clean = String(rawKey || '').replace(/\s+/g, '').trim();
    const parts = clean.split('.');
    if (parts.length !== 3 || parts[0] !== 'PSA1' || !parts[1] || !parts[2]) {
      return { ok: false, reason: 'Invalid key format (expected PSA1.<payload>.<sig>).' };
    }
    try {
      const payloadBuf = Buffer.from(parts[1], 'base64url');
      const sigBuf = Buffer.from(parts[2], 'base64url');
      if (!payloadBuf.length || !sigBuf.length) {
        return { ok: false, reason: 'Malformed activation key.' };
      }
      if (!crypto.verify(null, payloadBuf, publicKey, sigBuf)) {
        return { ok: false, reason: 'Invalid activation key signature.' };
      }
      const p = JSON.parse(payloadBuf.toString('utf8'));
      if (!p || typeof p !== 'object' || Array.isArray(p)) {
        return { ok: false, reason: 'Corrupt activation key payload.' };
      }
      if (p.v !== undefined && p.v !== 1) {
        return { ok: false, reason: 'Unsupported activation key version.' };
      }
      if (!matchesMachine(p.m, machineHash)) {
        return { ok: false, reason: `Key belongs to a different PC (this PC: ${machineCode}).` };
      }
      const plan = String(p.plan || '').trim();
      if (!plan) {
        return { ok: false, reason: 'Activation key is missing plan information.' };
      }
      return { ok: true, payload: p, normalizedKey: clean };
    } catch {
      return { ok: false, reason: 'Activation key could not be decoded.' };
    }
  }

  function readLicFile() {
    for (const candidate of [licFile, `${licFile}.bak`]) {
      try {
        if (!fs.existsSync(candidate)) continue;
        const raw = fs.readFileSync(candidate);
        if (!raw || !raw.length) continue;
        let jsonStr = '';
        if (raw.subarray(0, MAGIC_ENC.length).equals(MAGIC_ENC)) {
          if (!safeStorage || typeof safeStorage.decryptString !== 'function') continue;
          jsonStr = safeStorage.decryptString(raw.subarray(MAGIC_ENC.length));
        } else if (raw.subarray(0, MAGIC_PLAIN.length).equals(MAGIC_PLAIN)) {
          jsonStr = raw.subarray(MAGIC_PLAIN.length).toString('utf8');
        } else {
          jsonStr = raw.toString('utf8');
        }
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return { data: parsed, fromPrimary: candidate === licFile };
        }
      } catch (err) {
        logger.error?.('[license] failed reading lic.bin:', err?.message || err);
      }
    }
    return { data: null, fromPrimary: false };
  }

  let clockWrong = false;
  let lastSavedAt = 0;
  let lastRegWriteAt = 0;
  let lastNotifiedKey = '';
  let refreshTimer = null;
  let inFlightCheckIn = null;

  // Load persisted file + monotonic Registry watermarks.
  const loaded = readLicFile();
  const fileState = loaded.data || {};
  let regState = { firstBootAt: 0, lastSeen: 0, revoked: false };
  try {
    const r = registry.read?.();
    if (r && typeof r === 'object') {
      regState = {
        firstBootAt: Number(r.firstBootAt) > 0 ? Number(r.firstBootAt) : 0,
        lastSeen: Number(r.lastSeen) > 0 ? Number(r.lastSeen) : 0,
        revoked: !!r.revoked,
      };
    }
  } catch {}

  const bootNow = now();
  const firstBootCandidates = [Number(fileState.firstBootAt), regState.firstBootAt].filter(
    (n) => Number.isFinite(n) && n > 0
  );
  const initialFirstBootAt = firstBootCandidates.length ? Math.min(...firstBootCandidates) : bootNow;
  const initialLastSeen = Math.max(
    Number(fileState.lastSeen) > 0 ? Number(fileState.lastSeen) : 0,
    regState.lastSeen,
    bootNow
  );
  // Note: if bootNow < regState.lastSeen - 5m, initialLastSeen remains regState.lastSeen (not bootNow).
  const rawMaxWater = Math.max(
    Number(fileState.lastSeen) > 0 ? Number(fileState.lastSeen) : 0,
    regState.lastSeen
  );
  const initialClockRollback = rawMaxWater > 0 && bootNow < rawMaxWater - CLOCK_ROLLBACK_TOLERANCE_MS;

  const state = {
    v: 1,
    firstBootAt: initialFirstBootAt,
    lastSeen: initialClockRollback ? rawMaxWater : initialLastSeen,
    revoked: Boolean(fileState.revoked || regState.revoked),
    deviceLimit: Boolean(fileState.deviceLimit),
    lease: verifyOnlineLease(fileState.lease) ? fileState.lease : null,
    offlineKey: fileState.offlineKey && verifyOfflineKey(fileState.offlineKey).ok ? verifyOfflineKey(fileState.offlineKey).normalizedKey : null,
    lastCheckInAt: Number(fileState.lastCheckInAt) > 0 ? Number(fileState.lastCheckInAt) : 0,
    lastError: String(fileState.lastError || ''),
  };

  function persistState(t, { forceRegistry = false } = {}) {
    if (t >= state.lastSeen - CLOCK_ROLLBACK_TOLERANCE_MS && t > state.lastSeen) {
      state.lastSeen = t;
    }
    const json = JSON.stringify(state);
    try {
      if (canEncrypt()) {
        const enc = safeStorage.encryptString(json);
        writeAtomicBuffer(licFile, Buffer.concat([MAGIC_ENC, enc]));
      } else {
        writeAtomicBuffer(licFile, Buffer.concat([MAGIC_PLAIN, Buffer.from(json, 'utf8')]));
      }
      lastSavedAt = t;
    } catch (err) {
      logger.error?.('[license] failed writing lic.bin:', err?.message || err);
    }

    const shouldWriteReg =
      forceRegistry ||
      hasCustomRegistry ||
      regState.firstBootAt !== state.firstBootAt ||
      regState.revoked !== state.revoked ||
      t - lastRegWriteAt >= 60 * 1000;

    if (shouldWriteReg) {
      try {
        registry.write?.({
          firstBootAt: state.firstBootAt,
          lastSeen: state.lastSeen,
          revoked: state.revoked,
        });
        regState = { firstBootAt: state.firstBootAt, lastSeen: state.lastSeen, revoked: state.revoked };
        lastRegWriteAt = t;
      } catch (err) {
        logger.error?.('[license] failed mirroring registry:', err?.message || err);
      }
    }
  }

  // Anchor firstBootAt + monotonic watermarks immediately on startup unless clock is rolled back.
  if (!initialClockRollback && (!loaded.fromPrimary || regState.firstBootAt !== state.firstBootAt || regState.lastSeen < state.lastSeen)) {
    persistState(bootNow, { forceRegistry: true });
  }

  function evaluateOfflineKey(t) {
    if (!state.offlineKey) return null;
    const verified = verifyOfflineKey(state.offlineKey);
    if (!verified.ok) return null;
    const p = verified.payload;
    const plan = String(p.plan || 'custom').trim();
    const paidUntil = parseTimeMs(p.paidUntil);
    const cloudUntil = parseTimeMs(p.cloudUntil);
    const isLifetime = plan === 'lifetime_offline';
    const active = isLifetime ? (paidUntil === null || t <= paidUntil) : (paidUntil !== null && t <= paidUntil);
    const cloudAllowed = isLifetime
      ? !!(cloudUntil !== null && t <= cloudUntil)
      : active && (cloudUntil === null || t <= cloudUntil);
    return {
      source: 'offline_key',
      active,
      paid: true,
      plan,
      paidUntil,
      cloudUntil,
      trialEnds: null,
      leaseEnds: null,
      cloudAllowed,
      daysLeft: isLifetime && paidUntil === null ? null : Math.max(0, Math.ceil(((paidUntil || t) - t) / DAY_MS)),
      lifetime: isLifetime && paidUntil === null,
    };
  }

  function evaluateOnlineLease(t) {
    if (!state.lease) return null;
    const p = verifyOnlineLease(state.lease);
    if (!p) return null;
    const plan = String(p.plan || 'trial').trim();
    const paid = !!p.paid || (plan !== 'trial' && PLAN_CATALOG[plan] !== undefined);
    const trialEnds = parseTimeMs(p.trialEnds);
    const paidUntil = parseTimeMs(p.paidUntil);
    const cloudUntil = parseTimeMs(p.cloudUntil);
    const leaseEnds = parseTimeMs(p.leaseEnds);
    const isLifetime = paid && plan === 'lifetime_offline';

    if (paid) {
      const subValid = isLifetime ? (paidUntil === null || t <= paidUntil) : (paidUntil === null || t <= paidUntil);
      const leaseValid = leaseEnds === null || t <= leaseEnds;
      const active = subValid && leaseValid;
      const expiredReason = !subValid ? 'SUBSCRIPTION_EXPIRED' : !leaseValid ? 'NEEDS_ONLINE' : null;
      const cloudAllowed =
        active &&
        (isLifetime ? !!(cloudUntil !== null && t <= cloudUntil) : (cloudUntil === null || t <= cloudUntil));
      return {
        source: 'online_lease',
        active,
        expiredReason,
        paid: true,
        plan,
        paidUntil,
        cloudUntil,
        trialEnds,
        leaseEnds,
        cloudAllowed,
        daysLeft: isLifetime && paidUntil === null ? null : Math.max(0, Math.ceil(((paidUntil || leaseEnds || t) - t) / DAY_MS)),
        lifetime: isLifetime && paidUntil === null,
      };
    }

    const trialValid = trialEnds === null || t <= trialEnds;
    const leaseValid = leaseEnds === null || t <= leaseEnds;
    const active = trialValid && leaseValid;
    const expiredReason = !trialValid ? 'TRIAL_EXPIRED' : !leaseValid ? 'NEEDS_ONLINE' : null;
    return {
      source: 'online_lease',
      active,
      expiredReason,
      paid: false,
      plan: 'trial',
      paidUntil: null,
      cloudUntil: cloudUntil || trialEnds,
      trialEnds,
      leaseEnds,
      cloudAllowed: active,
      daysLeft: trialEnds ? Math.max(0, Math.ceil((trialEnds - t) / DAY_MS)) : 0,
      lifetime: false,
    };
  }

  function buildStatus(overrides) {
    const plan = overrides.plan || 'trial';
    const catalogEntry = PLAN_CATALOG[plan];
    const planLabel = catalogEntry ? catalogEntry.label : plan === 'trial' ? 'Free Trial' : plan;
    const allowed = ALLOWED_STATES.includes(overrides.state);
    const needsRefresh =
      overrides.state === 'TRIAL_STARTER' ||
      overrides.state === 'NEEDS_ONLINE' ||
      (overrides.source === 'online_lease' &&
        (now() - state.lastCheckInAt >= REFRESH_AFTER_MS ||
          (overrides.leaseEnds && overrides.leaseEnds - now() <= REFRESH_AFTER_MS)));

    return {
      state: overrides.state,
      allowed,
      active: allowed,
      expired: !allowed,
      cloudAllowed: !!overrides.cloudAllowed,
      plan,
      planLabel,
      paid: overrides.state === 'LICENSED',
      lifetime: !!overrides.lifetime,
      daysLeft: overrides.daysLeft === undefined ? 0 : overrides.daysLeft,
      machineCode,
      machineHash,
      trialEnds: toIsoOrNull(overrides.trialEnds),
      paidUntil: toIsoOrNull(overrides.paidUntil),
      cloudUntil: toIsoOrNull(overrides.cloudUntil),
      leaseEnds: toIsoOrNull(overrides.leaseEnds),
      starterEnds: toIsoOrNull(overrides.starterEnds),
      firstBootAt: toIsoOrNull(state.firstBootAt),
      lastCheckInAt: toIsoOrNull(state.lastCheckInAt),
      lastError: state.lastError || '',
      needsRefresh: !!needsRefresh,
      source: overrides.source || 'none',
      ownerWhatsapp: OWNER_WHATSAPP,
      selftest,
    };
  }

  function getStatus() {
    const t = now();

    // 1. Clock rollback protection (5 min tolerance). Never lower lastSeen.
    if (t < state.lastSeen - CLOCK_ROLLBACK_TOLERANCE_MS) {
      return buildStatus({
        state: 'CLOCK_ROLLBACK',
        cloudAllowed: false,
        plan: state.offlineKey ? 'custom' : 'trial',
        daysLeft: 0,
        source: 'none',
      });
    }

    // Advance monotonic watermark when time moves forward.
    if (t > state.lastSeen) {
      if (t - lastSavedAt >= 30 * 1000 || hasCustomRegistry) {
        persistState(t);
      } else {
        state.lastSeen = t;
      }
    }

    // 2. Revoked check.
    if (state.revoked) {
      return buildStatus({
        state: 'REVOKED',
        cloudAllowed: false,
        plan: 'trial',
        daysLeft: 0,
        source: 'none',
      });
    }

    const off = evaluateOfflineKey(t);
    const onl = evaluateOnlineLease(t);

    // 3. Device limit check (unless an active offline key is present on this device).
    if (state.deviceLimit && !(off && off.active)) {
      return buildStatus({
        state: 'DEVICE_LIMIT',
        cloudAllowed: false,
        plan: onl?.plan || 'trial',
        daysLeft: 0,
        source: 'none',
      });
    }

    // 4. Pick active entitlement (prefer paid over trial, later paidUntil or lifetime_offline).
    if (off?.active && onl?.active && onl.paid) {
      const useOff =
        off.lifetime ||
        (!onl.lifetime && (off.paidUntil || 0) >= (onl.paidUntil || 0));
      const chosen = useOff ? off : onl;
      const mergedCloudAllowed = Boolean(off.cloudAllowed || onl.cloudAllowed);
      return buildStatus({
        ...chosen,
        cloudAllowed: mergedCloudAllowed,
        state: 'LICENSED',
      });
    }

    if (off?.active) {
      return buildStatus({
        ...off,
        state: 'LICENSED',
      });
    }

    if (onl?.active) {
      return buildStatus({
        ...onl,
        state: onl.paid ? 'LICENSED' : 'TRIAL_ACTIVE',
      });
    }

    // 5. No active entitlement: surface clockWrong if a recent checkIn failed drift check.
    if (clockWrong) {
      return buildStatus({
        state: 'CLOCK_WRONG',
        cloudAllowed: false,
        plan: onl?.plan || off?.plan || 'trial',
        daysLeft: 0,
        source: 'none',
      });
    }

    // 6. Expired offline key or online lease.
    if (off && !off.active) {
      return buildStatus({
        ...off,
        state: 'SUBSCRIPTION_EXPIRED',
        cloudAllowed: false,
        daysLeft: 0,
      });
    }

    if (onl && !onl.active) {
      return buildStatus({
        ...onl,
        state: onl.expiredReason || (onl.paid ? 'SUBSCRIPTION_EXPIRED' : 'TRIAL_EXPIRED'),
        cloudAllowed: false,
        daysLeft: 0,
      });
    }

    // 7. First-run 48-hour offline starter grace.
    const starterEnds = state.firstBootAt + STARTER_GRACE_MS;
    if (t <= starterEnds) {
      return buildStatus({
        state: 'TRIAL_STARTER',
        cloudAllowed: true,
        plan: 'trial',
        starterEnds,
        daysLeft: Math.max(1, Math.ceil((starterEnds - t) / DAY_MS)),
        source: 'starter',
      });
    }

    // 8. Starter grace elapsed with no online check-in or offline key.
    return buildStatus({
      state: 'NEEDS_ONLINE',
      cloudAllowed: false,
      plan: 'trial',
      starterEnds,
      daysLeft: 0,
      source: 'starter',
    });
  }

  function notifyIfChanged() {
    if (!onChange) return;
    const status = getStatus();
    const key = `${status.state}|${status.allowed}|${status.cloudAllowed}|${status.plan}|${status.daysLeft}|${status.lastError}`;
    if (key !== lastNotifiedKey) {
      lastNotifiedKey = key;
      try {
        onChange(status);
      } catch {}
    }
  }

  function isAllowed() {
    return getStatus().allowed;
  }

  function isCloudAllowed() {
    return getStatus().cloudAllowed;
  }

  async function checkIn({ force = false, onlyIfDue = false } = {}) {
    const t0 = now();
    if (t0 < state.lastSeen - CLOCK_ROLLBACK_TOLERANCE_MS) {
      return { ok: false, code: 'CLOCK_ROLLBACK', reason: 'PC clock was moved backwards.', status: getStatus() };
    }

    if (onlyIfDue && !force) {
      const cur = getStatus();
      if (!cur.needsRefresh && cur.source !== 'starter') {
        return { ok: true, skipped: true, status: cur };
      }
      if (state.lastCheckInAt && t0 - state.lastCheckInAt < REFRESH_AFTER_MS && cur.allowed && cur.source === 'online_lease') {
        return { ok: true, skipped: true, status: cur };
      }
    }

    if (inFlightCheckIn) return inFlightCheckIn;

    inFlightCheckIn = (async () => {
      try {
        if (typeof fetchFn !== 'function') {
          state.lastError = 'Fetch unavailable';
          return { ok: false, code: 'NETWORK_ERROR', reason: state.lastError, status: getStatus() };
        }
        const token = getAccessToken ? String((await getAccessToken()) || '').trim() : '';
        const phone = getPhone ? String(getPhone() || '').trim() : '';
        const headers = {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token || supabaseAnonKey}`,
        };

        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 15000) : null;
        timer?.unref?.();

        let res;
        try {
          res = await fetchFn(`${supabaseUrl}/functions/v1/lease`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ machineHash, phone }),
            signal: controller ? controller.signal : undefined,
          });
        } finally {
          if (timer) clearTimeout(timer);
        }

        const body = await res.json().catch(() => ({}));

        if (res.status === 403) {
          const code = String(body?.code || 'FORBIDDEN');
          if (code === 'REVOKED') {
            state.revoked = true;
            state.lastError = body?.error || 'License revoked';
            persistState(now(), { forceRegistry: true });
            notifyIfChanged();
            return { ok: false, code: 'REVOKED', reason: state.lastError, status: getStatus() };
          }
          if (code === 'DEVICE_LIMIT') {
            state.deviceLimit = true;
            state.lastError = body?.error || 'Device limit reached';
            persistState(now(), { forceRegistry: true });
            notifyIfChanged();
            return { ok: false, code: 'DEVICE_LIMIT', reason: state.lastError, status: getStatus() };
          }
          state.lastError = body?.error || 'License check forbidden';
          return { ok: false, code, reason: state.lastError, status: getStatus() };
        }

        if (!res.ok) {
          // Never wipe existing valid lease on transient server/network failures.
          state.lastError = body?.error || `HTTP ${res.status}`;
          return { ok: false, code: body?.code || 'NETWORK_ERROR', reason: state.lastError, status: getStatus() };
        }

        const parsedPayload = verifyOnlineLease(body);
        if (!parsedPayload) {
          state.lastError = 'Invalid license signature from server';
          return { ok: false, code: 'INVALID_SIGNATURE', reason: state.lastError, status: getStatus() };
        }

        const tCheck = now();
        const issuedAtMs = parseTimeMs(parsedPayload.issuedAt);
        if (issuedAtMs !== null && Math.abs(tCheck - issuedAtMs) > CHECKIN_DRIFT_TOLERANCE_MS) {
          // Do NOT wipe an existing valid lease if drift check fails!
          clockWrong = true;
          state.lastError = 'PC clock is out of sync by more than 30 minutes';
          notifyIfChanged();
          return {
            ok: false,
            code: 'CLOCK_WRONG',
            reason: state.lastError,
            driftMs: Math.abs(tCheck - issuedAtMs),
            serverTime: toIsoOrNull(issuedAtMs),
            status: getStatus(),
          };
        }

        clockWrong = false;
        state.revoked = false;
        state.deviceLimit = false;
        state.lease = { payload: body.payload, sig: body.sig };
        state.lastCheckInAt = tCheck;
        state.lastError = '';
        persistState(tCheck, { forceRegistry: true });
        notifyIfChanged();
        return { ok: true, status: getStatus() };
      } catch (err) {
        // Never wipe existing valid lease on offline/network error.
        state.lastError = err?.name === 'AbortError' ? 'License check timed out' : (err?.message || 'Network error');
        return { ok: false, code: 'NETWORK_ERROR', reason: state.lastError, status: getStatus() };
      } finally {
        inFlightCheckIn = null;
      }
    })();

    return inFlightCheckIn;
  }

  function applyKey(rawKey) {
    const t = now();
    if (t < state.lastSeen - CLOCK_ROLLBACK_TOLERANCE_MS) {
      return { ok: false, code: 'CLOCK_ROLLBACK', reason: 'Fix PC clock before activating key.', status: getStatus() };
    }
    if (state.revoked) {
      return { ok: false, code: 'REVOKED', reason: 'License is revoked. Refresh online or contact support.', status: getStatus() };
    }
    const verified = verifyOfflineKey(rawKey);
    if (!verified.ok) {
      return { ok: false, code: 'INVALID_KEY', reason: verified.reason, status: getStatus() };
    }
    const p = verified.payload;
    const plan = String(p.plan || 'custom').trim();
    const paidUntil = parseTimeMs(p.paidUntil);
    if (plan !== 'lifetime_offline' && (paidUntil === null || t > paidUntil)) {
      return { ok: false, code: 'KEY_EXPIRED', reason: 'This activation key has already expired.', status: getStatus() };
    }

    clockWrong = false;
    state.deviceLimit = false;
    state.offlineKey = verified.normalizedKey;
    state.lastError = '';
    persistState(t, { forceRegistry: true });
    notifyIfChanged();
    return { ok: true, status: getStatus() };
  }

  function getPlans() {
    return PLAN_CATALOG;
  }

  function startBackgroundRefresh() {
    stop();
    if (selftest) return;
    setImmediate(() => {
      checkIn({ onlyIfDue: true }).catch(() => {});
    });
    refreshTimer = setInterval(() => {
      checkIn({ onlyIfDue: true }).catch(() => {});
    }, BACKGROUND_POLL_MS);
    refreshTimer.unref?.();
  }

  function stop() {
    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
    const t = now();
    if (t >= state.lastSeen - CLOCK_ROLLBACK_TOLERANCE_MS) {
      persistState(t, { forceRegistry: true });
    }
  }

  // Seed initial notification baseline so only real transitions fire onChange.
  const initialStatus = getStatus();
  lastNotifiedKey = `${initialStatus.state}|${initialStatus.allowed}|${initialStatus.cloudAllowed}|${initialStatus.plan}|${initialStatus.daysLeft}|${initialStatus.lastError}`;

  return {
    machineHash,
    machineCode,
    getStatus,
    isAllowed,
    isCloudAllowed,
    checkIn,
    applyKey,
    getPlans,
    startBackgroundRefresh,
    stop,
    verifyOnlineLease,
    verifyOfflineKey,
  };
}

module.exports = {
  createLicenseManager,
  PUBLIC_KEY_PEM,
  SALT,
  STARTER_GRACE_MS,
  TRIAL_LEASE_DAYS,
  PAID_LEASE_DAYS,
  REFRESH_AFTER_MS,
  CLOCK_ROLLBACK_TOLERANCE_MS,
  CHECKIN_DRIFT_TOLERANCE_MS,
  ALLOWED_STATES,
  LOCKED_STATES,
};

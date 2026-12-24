// Multi-counter pairing, heartbeat, failover, claim race, mid-print recovery, wizard & edge-function tests.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const { stripTypeScriptTypes } = require('module');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const vm = require('vm');

const { PrintServer } = require('../server/index.js');
const { Store } = require('../server/store.js');
const { CounterRegistry } = require('../server/dispatch.js');
const { CloudClient } = require('../cloud/client.js');
const { ORDER_STATUS, MULTI_COUNTER } = require('../shared/constants.js');

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8');

function reqJson(port, method, reqPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const raw = body !== null && !Buffer.isBuffer(body) ? Buffer.from(JSON.stringify(body), 'utf8') : body;
    const h = { ...headers };
    if (raw) {
      if (!h['Content-Type']) h['Content-Type'] = 'application/json';
      h['Content-Length'] = String(raw.length);
    }
    const req = http.request({ hostname: '127.0.0.1', port, method, path: reqPath, headers: h }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let data = {};
        try {
          data = JSON.parse(text || '{}');
        } catch {}
        resolve({ status: res.statusCode, data, text });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function uploadPdfOrder(port, fields = { customer: 'Race Customer', copies: '1', pages: '2', colour: 'bw' }) {
  const boundary = '----psamc' + Math.random().toString(36).slice(2);
  const chunks = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`, 'utf8'));
  }
  chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="job.pdf"\r\nContent-Type: application/pdf\r\n\r\n`, 'utf8'));
  chunks.push(PDF_BYTES);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
  const body = Buffer.concat(chunks);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method: 'POST',
        path: '/api/orders',
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': String(body.length),
        },
      },
      (res) => {
        const r = [];
        res.on('data', (c) => r.push(c));
        res.on('end', () => {
          const text = Buffer.concat(r).toString('utf8');
          let data = {};
          try {
            data = JSON.parse(text || '{}');
          } catch {}
          resolve({ status: res.statusCode, data, text });
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function extractDictionary(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const m = /const T = (\{[\s\S]*?\n\s*\});/.exec(src);
  assert.ok(m, `Dictionary const T missing in ${filePath}`);
  const ctx = {};
  vm.runInNewContext(`this.T = ${m[1]};`, ctx);
  return { src, T: ctx.T };
}

async function loadEdgeFunctionsInNode(repoRoot) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-edge-'));
  const corsSrc = fs.readFileSync(path.join(repoRoot, 'supabase', 'functions', '_shared', 'cors.ts'), 'utf8');
  const confirmSrc = fs.readFileSync(path.join(repoRoot, 'supabase', 'functions', 'confirm-order', 'index.ts'), 'utf8');
  const createSrc = fs.readFileSync(path.join(repoRoot, 'supabase', 'functions', 'create-order', 'index.ts'), 'utf8');

  const supabaseStub = [
    'export function createClient() { return {}; }',
    'export const SupabaseClient = {};',
  ].join('\n');
  fs.writeFileSync(path.join(tmpDir, 'supabase-stub.mjs'), supabaseStub, 'utf8');

  const stripAndRewrite = (tsCode) => {
    let js = stripTypeScriptTypes(tsCode, { mode: 'strip' });
    js = js.replace(/['"]https:\/\/esm\.sh\/@supabase\/supabase-js@[^'"]+['"]/g, "'./supabase-stub.mjs'");
    js = js.replace(/['"]\.\.\/_shared\/cors\.ts['"]/g, "'./cors.mjs'");
    return js;
  };

  fs.writeFileSync(path.join(tmpDir, 'cors.mjs'), stripAndRewrite(corsSrc), 'utf8');
  fs.writeFileSync(path.join(tmpDir, 'confirm-order.mjs'), stripAndRewrite(confirmSrc), 'utf8');
  fs.writeFileSync(path.join(tmpDir, 'create-order.mjs'), stripAndRewrite(createSrc), 'utf8');

  const confirmMod = await import(pathToFileURL(path.join(tmpDir, 'confirm-order.mjs')).href);
  const createMod = await import(pathToFileURL(path.join(tmpDir, 'create-order.mjs')).href);
  return {
    confirmMod,
    createMod,
    cleanup: () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {}
    },
  };
}

async function runMultiCounterTests(ok) {
  const appRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(appRoot, '..');

  // Test 1 — Concurrent claim race (LAN + Cloud RPC + Claim-Before-Approve invariant)
  {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-race-'));
    const server = new PrintServer({ dataDir, preferredPort: 44420, logger: { log() {}, error() {} } });
    try {
      const port = await server.start();
      const shopHeaders = { 'x-shop-token': server.store.getSettings().shopToken };

      const codeRes = await reqJson(port, 'POST', '/api/counters/pair-code', shopHeaders);
      assert.strictEqual(codeRes.status, 200);
      assert.match(codeRes.data.code, /^\d{6}$/);

      const pairRes = await reqJson(port, 'POST', '/api/counters/pair', {}, {
        code: codeRes.data.code,
        deviceId: 'dev-counter-2-race',
        counterName: 'Counter 2',
      });
      assert.strictEqual(pairRes.status, 201);
      const secHeaders = {
        'x-counter-token': pairRes.data.counterToken,
        'x-device-id': pairRes.data.deviceId,
      };

      const upRes = await uploadPdfOrder(port);
      assert.strictEqual(upRes.status, 201);
      const orderId = upRes.data.id;

      const [r1, r2] = await Promise.all([
        reqJson(port, 'POST', `/api/orders/${orderId}/claim`, shopHeaders, {
          deviceId: 'dev-counter-1-primary',
          counterId: 'counter-1',
          approve: true,
          startPrint: true,
        }),
        reqJson(port, 'POST', `/api/orders/${orderId}/claim`, secHeaders, {
          deviceId: 'dev-counter-2-race',
          counterId: pairRes.data.counterId,
          approve: true,
          startPrint: true,
        }),
      ]);

      const winners = [r1, r2].filter((r) => r.status === 200 && r.data.ok === true);
      const losers = [r1, r2].filter((r) => r.status === 409 && r.data.ok === false && r.data.conflict === true);
      assert.strictEqual(winners.length, 1, 'LAN race must yield exactly 1 winner (200 ok:true)');
      assert.strictEqual(losers.length, 1, 'LAN race must yield exactly 1 loser (409 conflict:true)');
      assert.strictEqual(server.store.getOrder(orderId).status, ORDER_STATUS.APPROVED);
      assert.strictEqual(server.store.getOrder(orderId).lockedByDevice, winners[0].data.lockedBy);

      // Cloud RPC race + Claim-Before-Approve invariant
      const cloudDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-cloudrace-'));
      try {
        const locks = new Map();
        const mkCloudClient = (tokenSeed) => {
          const st = new Store(cloudDir);
          st.settings.shopToken = tokenSeed;
          return new CloudClient({
            dataRoot: cloudDir,
            store: st,
            createSupabaseClient: () => ({
              rpc: async (fn, args) => {
                assert.strictEqual(fn, 'claim_order_lock');
                // Yield microtask to verify synchronous lock check before await doesn't allow double winner
                const existing = locks.get(args.p_order_id);
                if (existing && existing !== args.p_device_id) {
                  return { data: { ok: false, error: 'Already claimed by another device', lockedBy: existing }, error: null };
                }
                locks.set(args.p_order_id, args.p_device_id);
                await Promise.resolve();
                return { data: { ok: true, lockedBy: args.p_device_id }, error: null };
              },
              functions: { invoke: async () => ({ data: {}, error: null }) },
              auth: {
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
                getSession: async () => ({ data: { session: null } }),
              },
            }),
            logger: { log() {}, error() {} },
          });
        };

        const c1 = mkCloudClient('counter-1-seed');
        const c2 = mkCloudClient('counter-2-seed');
        const [cr1, cr2] = await Promise.all([c1.claimOrderLock('cloud-order-race-1'), c2.claimOrderLock('cloud-order-race-1')]);
        const cWins = [cr1, cr2].filter((r) => r.ok === true);
        const cLosses = [cr1, cr2].filter((r) => r.ok === false && r.conflict === true);
        assert.strictEqual(cWins.length, 1, 'Cloud RPC race must have exactly 1 winner');
        assert.strictEqual(cLosses.length, 1, 'Cloud RPC race must have exactly 1 conflict loser');

        const rendererJs = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'app.js'), 'utf8');
        const approveMatch = /async function approveAndPrint[\s\S]*?\n\}/.exec(rendererJs);
        assert.ok(approveMatch, 'renderer/app.js must define approveAndPrint');
        assert.ok(approveMatch[0].includes('approveFirst: true'), 'approveAndPrint must pass approveFirst: true');
        assert.ok(!approveMatch[0].includes("act(id, 'approve')"), 'approveAndPrint must NOT call act(id, approve) before claim');

        const mainJs = fs.readFileSync(path.join(appRoot, 'electron', 'main.js'), 'utf8');
        const execMatch = /async function executePrintOrder[\s\S]*?\n  \}/.exec(mainJs);
        assert.ok(execMatch, 'main.js must define executePrintOrder');
        const idxCloudClaim = execMatch[0].indexOf('claimOrderLock(order.cloudOrderId)');
        const idxLanClaim = execMatch[0].indexOf('askPrimaryClaim(orderId');
        const idxApprove = execMatch[0].indexOf('/approve`,');
        assert.ok(idxCloudClaim > 0 && idxLanClaim > idxCloudClaim && idxApprove > idxLanClaim, 'main.js must claim before approving');
      } finally {
        fs.rmSync(cloudDir, { recursive: true, force: true });
      }

      ok('Multi-counter Test 1: Concurrent claim race (LAN 200/409 + Cloud RPC) & Claim-Before-Approve invariant');
    } finally {
      await server.stop();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  }

  // Test 2 — Mid-print holder death -> needs_review (local crash recovery + remote 3-miss dead holder)
  {
    const localDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-crash-'));
    try {
      const store = new Store(localDir);
      const oldCreated = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();
      const startedOrder = store.addOrder({
        id: 'aaaa111122223333',
        token: 'tok-started',
        customer: 'MidPrint User',
        file: 'thesis.pdf',
        saved: 'aaaa111122223333.pdf',
        status: ORDER_STATUS.APPROVED,
        printStartedAt: new Date().toISOString(),
        lockedByDevice: 'dev-crashed',
        created: oldCreated,
        fileDeleted: false,
      });
      fs.writeFileSync(store.filePath(startedOrder.saved), PDF_BYTES);

      const unstartedOrder = store.addOrder({
        id: 'bbbb111122223333',
        token: 'tok-unstarted',
        customer: 'Unstarted User',
        file: 'notes.pdf',
        saved: 'bbbb111122223333.pdf',
        status: ORDER_STATUS.APPROVED,
        printStartedAt: '',
        lockedByDevice: '',
        created: new Date().toISOString(),
        fileDeleted: false,
      });

      const recovered = store.recoverInterruptedOrders();
      assert.strictEqual(recovered.length, 2);
      const afterStarted = store.getOrder(startedOrder.id);
      const afterUnstarted = store.getOrder(unstartedOrder.id);

      assert.strictEqual(afterStarted.status, ORDER_STATUS.NEEDS_REVIEW);
      assert.strictEqual(afterStarted.needsReviewReason, 'mid_print_interrupted');
      assert.strictEqual(afterStarted.printStartedAt, '');
      assert.strictEqual(afterUnstarted.status, ORDER_STATUS.PRINT_FAILED);

      // sweepFiles must NEVER delete needs_review files even if created >24h ago
      store.sweepFiles();
      assert.strictEqual(afterStarted.fileDeleted, false);
      assert.ok(fs.existsSync(store.filePath(startedOrder.saved)), 'needs_review file must remain on disk across sweepFiles');

      // Cannot silently re-claim needs_review without explicit staff allowNeedsReview: true
      const silentClaim = store.claimOrder(startedOrder.id, { deviceId: 'dev-other' });
      assert.strictEqual(silentClaim.ok, false);
      assert.strictEqual(silentClaim.status, 409);

      const explicitClaim = store.claimOrder(startedOrder.id, { deviceId: 'dev-other', allowNeedsReview: true });
      assert.strictEqual(explicitClaim.ok, true);
      assert.strictEqual(store.getOrder(startedOrder.id).status, ORDER_STATUS.APPROVED);
    } finally {
      fs.rmSync(localDir, { recursive: true, force: true });
    }

    // Remote peer 3-miss holder death on PrintServer
    const srvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-peerdeath-'));
    const changedEvents = [];
    const server = new PrintServer({
      dataDir: srvDir,
      preferredPort: 44440,
      onOrdersChanged: (list) => changedEvents.push(...list),
      logger: { log() {}, error() {} },
    });
    try {
      const port = await server.start();
      const shopHeaders = { 'x-shop-token': server.store.getSettings().shopToken };
      const codeRes = await reqJson(port, 'POST', '/api/counters/pair-code', shopHeaders);
      const pairRes = await reqJson(port, 'POST', '/api/counters/pair', {}, {
        code: codeRes.data.code,
        deviceId: 'dev-counter-2-die',
        counterName: 'Counter 2',
      });
      assert.strictEqual(pairRes.status, 201);
      const secHeaders = {
        'x-counter-token': pairRes.data.counterToken,
        'x-device-id': pairRes.data.deviceId,
      };

      const upRes = await uploadPdfOrder(port);
      assert.strictEqual(upRes.status, 201);
      const ordId = upRes.data.id;

      const claimRes = await reqJson(port, 'POST', `/api/orders/${ordId}/claim`, secHeaders, {
        deviceId: pairRes.data.deviceId,
        counterId: pairRes.data.counterId,
        approve: true,
        startPrint: true,
      });
      assert.strictEqual(claimRes.status, 200);
      assert.strictEqual(changedEvents.some((o) => o.id === ordId), true, 'M1-fix: counter claim triggers onOrdersChanged');

      changedEvents.length = 0;
      const peerNode = server.counters._nodes.get(pairRes.data.counterId);
      assert.ok(peerNode, 'paired counter node must exist');
      const deadAt = peerNode.lastSeenAt + 3 * MULTI_COUNTER.HEARTBEAT_INTERVAL_MS + 500;
      const deadRecovered = server.sweepDeadPeers(deadAt);
      assert.strictEqual(deadRecovered.length, 1);
      const finalOrd = server.store.getOrder(ordId);
      assert.strictEqual(finalOrd.status, ORDER_STATUS.NEEDS_REVIEW);
      assert.strictEqual(finalOrd.needsReviewReason, 'holder_offline_mid_print');
      assert.strictEqual(finalOrd.printStartedAt, '');
      assert.strictEqual(changedEvents.some((o) => o.id === ordId && o.status === ORDER_STATUS.NEEDS_REVIEW), true);
      server.store.sweepFiles();
      assert.ok(fs.existsSync(server.store.filePath(finalOrd.saved)), 'remote dead-holder file preserved');

      // Also verify explicit POST /api/orders/:id/needs-review by secondary triggers onOrdersChanged (M1-fix)
      const upRes2 = await uploadPdfOrder(port);
      await reqJson(port, 'POST', `/api/orders/${upRes2.data.id}/claim`, secHeaders, { approve: true, startPrint: true });
      changedEvents.length = 0;
      const nrRes = await reqJson(port, 'POST', `/api/orders/${upRes2.data.id}/needs-review`, secHeaders, { reason: 'paper_jam' });
      assert.strictEqual(nrRes.status, 200);
      assert.strictEqual(nrRes.data.status, ORDER_STATUS.NEEDS_REVIEW);
      assert.strictEqual(changedEvents.some((o) => o.id === upRes2.data.id), true);

      ok('Multi-counter Test 2: Mid-print holder death -> needs_review (local crash & 3-miss dead peer), file preserved, no auto-reprint');
    } finally {
      await server.stop();
      fs.rmSync(srvDir, { recursive: true, force: true });
    }
  }

  // Test 3 — Primary offline blocks Counter #2 + "Primary offline: Take over"
  {
    const secDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-sec-'));
    const secServer = new PrintServer({ dataDir: secDir, preferredPort: 44460, logger: { log() {}, error() {} } });
    try {
      const port = await secServer.start();
      const shopHeaders = { 'x-shop-token': secServer.store.getSettings().shopToken };
      secServer.store.setSecondaryPairing({
        primaryUrl: 'http://127.0.0.1:49999',
        pairedCounterId: 'counter-2',
        pairedCounterToken: 'sec-tok-123',
        counterName: 'Counter 2',
      });

      assert.strictEqual(secServer.counters.canSecondaryClaimOrPrint({ counterRole: 'secondary' }), true);
      const earlyTakeover = await reqJson(port, 'POST', '/api/counters/takeover', shopHeaders);
      assert.strictEqual(earlyTakeover.status, 409, 'takeover must return 409 when primary is still online');

      secServer.counters.recordPrimaryHeartbeatMiss();
      secServer.counters.recordPrimaryHeartbeatMiss();
      secServer.counters.recordPrimaryHeartbeatMiss();
      assert.strictEqual(secServer.counters.primaryOffline, true);
      assert.strictEqual(secServer.counters.canSecondaryClaimOrPrint({ counterRole: 'secondary' }), false);

      const takeoverRes = await reqJson(port, 'POST', '/api/counters/takeover', shopHeaders);
      assert.strictEqual(takeoverRes.status, 200);
      assert.strictEqual(takeoverRes.data.manualTakeover, true);
      assert.strictEqual(secServer.counters.canSecondaryClaimOrPrint({ counterRole: 'secondary' }), true);

      const renHtml = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'index.html'), 'utf8');
      assert.ok(/<div[^>]+id="primaryOfflineBanner"[^>]+class="banner warn hidden"/.test(renHtml), '#primaryOfflineBanner must be hidden by default');
      assert.ok(renHtml.includes('id="takeOverPrimaryBtn"'), 'renderer/index.html missing #takeOverPrimaryBtn');
      const { src: renJs, T: renT } = extractDictionary(path.join(appRoot, 'electron', 'renderer', 'app.js'));
      assert.strictEqual(renT.en.primaryOfflineTakeover, 'Primary offline: Take over');
      assert.ok(renJs.includes("api.counters.takeover()"), '#takeOverPrimaryBtn must invoke api.counters.takeover()');

      ok('Multi-counter Test 3: Primary offline blocks Counter #2 until manual "Primary offline: Take over"');
    } finally {
      await secServer.stop();
      fs.rmSync(secDir, { recursive: true, force: true });
    }
  }

  // Test 4 — 3-missed-heartbeat threshold
  {
    const reg = new CounterRegistry();
    assert.strictEqual(reg.missedThreshold, 3);
    assert.strictEqual(MULTI_COUNTER.HEARTBEAT_INTERVAL_MS, 2000);

    reg.recordPrimaryHeartbeatMiss(1000);
    assert.strictEqual(reg.missedHeartbeats, 1);
    assert.strictEqual(reg.primaryOffline, false);
    assert.strictEqual(reg.primaryOnline, true);

    reg.recordPrimaryHeartbeatMiss(3000);
    assert.strictEqual(reg.missedHeartbeats, 2);
    assert.strictEqual(reg.primaryOffline, false);
    assert.strictEqual(reg.primaryOnline, true);

    reg.recordPrimaryHeartbeatMiss(5000);
    assert.strictEqual(reg.missedHeartbeats, 3);
    assert.strictEqual(reg.primaryOffline, true);
    assert.strictEqual(reg.primaryOnline, false);

    reg.recordPrimaryHeartbeatSuccess(7000);
    assert.strictEqual(reg.missedHeartbeats, 0);
    assert.strictEqual(reg.primaryOffline, false);
    assert.strictEqual(reg.primaryOnline, true);
    assert.strictEqual(reg.manualTakeover, false);

    const mainJs = fs.readFileSync(path.join(appRoot, 'electron', 'main.js'), 'utf8');
    assert.ok(
      mainJs.includes('secondaryHeartbeatTimer = setInterval') && mainJs.includes('MULTI_COUNTER.HEARTBEAT_INTERVAL_MS'),
      'main.js must use MULTI_COUNTER.HEARTBEAT_INTERVAL_MS (2000ms) for secondaryHeartbeatTimer'
    );

    ok('Multi-counter Test 4: 3-missed-heartbeat threshold (1/2 miss online, 3rd miss offline, success resets)');
  }

  // Test 5 — Idempotent double-approve (confirm-order + notifyOrderPush) & create-order + 007 SQL
  {
    const { confirmMod, createMod, cleanup } = await loadEdgeFunctionsInNode(repoRoot);
    try {
      const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

      const makeConfirmSupabase = (ordersMap) => ({
        from(table) {
          assert.strictEqual(table, 'orders');
          let mode = 'select';
          let patch = null;
          const filters = {};
          const builder = {
            select() { return builder; },
            update(p) { mode = 'update'; patch = p; return builder; },
            eq(col, val) { filters[col] = val; return builder; },
            async maybeSingle() {
              const row = ordersMap.get(filters.id);
              if (mode === 'select') {
                return { data: row ? { ...row } : null, error: null };
              }
              if (mode === 'update') {
                if (!row || (filters.status && row.status !== filters.status)) {
                  return { data: null, error: null };
                }
                Object.assign(row, patch);
                return { data: { ...row }, error: null };
              }
              return { data: null, error: null };
            },
          };
          return builder;
        },
        async rpc(fn, args) {
          assert.strictEqual(fn, 'get_customer_order');
          const row = ordersMap.get(args.p_order_id);
          if (!row || row.order_token_hash !== args.p_token_hash) return { data: null, error: { message: 'Not found' } };
          return {
            data: {
              id: row.id,
              orderId: row.id,
              branchId: row.branch_id,
              tokenNo: row.token_no,
              status: row.status,
              price: row.total_price,
              assignedCounterName: row.assigned_counter_name || 'Main Counter',
            },
            error: null,
          };
        },
      });

      const pushCalls = [];
      const mockFetch = async (url, init) => {
        pushCalls.push({ url, body: JSON.parse(init.body) });
        return { ok: true, status: 200 };
      };
      const env = {
        SUPABASE_URL: 'https://mock.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'srv-key',
        SUPABASE_ANON_KEY: 'anon-key',
      };

      const orderAId = '11111111-1111-4111-8111-111111111111';
      const tokenA = 'secret-token-a';
      const orderBId = '22222222-2222-4222-8222-222222222222';
      const tokenB = 'secret-token-b';
      const dbOrders = new Map([
        [orderAId, { id: orderAId, branch_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', status: 'Uploading', token_no: 11, total_price: 20, order_token_hash: sha256(tokenA) }],
        [orderBId, { id: orderBId, branch_id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', status: 'Uploading', token_no: 12, total_price: 30, order_token_hash: sha256(tokenB) }],
      ]);
      const supabaseConfirm = makeConfirmSupabase(dbOrders);

      const mkConfirmReq = (orderId, token) =>
        new Request('https://mock.supabase.co/functions/v1/confirm-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, token }),
        });

      // Sequential double-approve
      const seq1 = await confirmMod.handleConfirmOrder(mkConfirmReq(orderAId, tokenA), { supabase: supabaseConfirm, fetch: mockFetch, env });
      const seq2 = await confirmMod.handleConfirmOrder(mkConfirmReq(orderAId, tokenA), { supabase: supabaseConfirm, fetch: mockFetch, env });
      assert.strictEqual(seq1.status, 200);
      assert.strictEqual(seq2.status, 200);
      assert.strictEqual((await seq1.json()).status, 'Pending');
      assert.strictEqual((await seq2.json()).status, 'Pending');
      assert.strictEqual(pushCalls.filter((c) => c.body.orderId === orderAId).length, 1, 'sequential double-approve must trigger push exactly once');

      // Concurrent double-approve
      const [conc1, conc2] = await Promise.all([
        confirmMod.handleConfirmOrder(mkConfirmReq(orderBId, tokenB), { supabase: supabaseConfirm, fetch: mockFetch, env }),
        confirmMod.handleConfirmOrder(mkConfirmReq(orderBId, tokenB), { supabase: supabaseConfirm, fetch: mockFetch, env }),
      ]);
      assert.strictEqual(conc1.status, 200);
      assert.strictEqual(conc2.status, 200);
      assert.strictEqual((await conc1.json()).status, 'Pending');
      assert.strictEqual((await conc2.json()).status, 'Pending');
      assert.strictEqual(pushCalls.filter((c) => c.body.orderId === orderBId).length, 1, 'concurrent double-approve must trigger push exactly once');

      // Test real create-order Edge Function reading counter_heartbeats & returning assignedCounterName
      const nowMs = 1_750_000_000_000;
      const insertedOrders = [];
      const insertedItems = [];
      const branchId = '33333333-3333-4333-8333-333333333333';
      const shopId = '44444444-4444-4444-8444-444444444444';
      const freshSeen = new Date(nowMs - 1000).toISOString();

      const supabaseCreate = {
        async rpc(fn) {
          if (fn === 'get_public_branch') {
            return {
              data: {
                id: branchId,
                shop_id: shopId,
                shop_name: 'Arena Copy Shop',
                branch_name: 'Main',
                counterLabel: 'Main Counter',
                bw: 2,
                colour: 10,
                upiId: 'arena@okaxis',
                theme: 'violet',
                dark: true,
                trialActive: true,
              },
              error: null,
            };
          }
          if (fn === 'next_daily_token') {
            return { data: [{ token_no: 42, token_date: '2026-12-24' }], error: null };
          }
          return { data: null, error: null };
        },
        from(table) {
          if (table === 'counter_heartbeats') {
            const chain = {
              select() { return chain; },
              eq() { return chain; },
              gt: async () => ({
                data: [
                  {
                    counter_id: 'counter-1',
                    counter_name: 'Counter 1 - B/W',
                    bw_printer_name: 'HP LaserJet',
                    colour_printer_name: '',
                    bw_ready: true,
                    colour_ready: false,
                    queue_length: 1,
                    last_seen_at: freshSeen,
                  },
                  {
                    counter_id: 'counter-2',
                    counter_name: 'Counter 2 - Colour',
                    bw_printer_name: '',
                    colour_printer_name: 'Canon Pixma Colour',
                    bw_ready: false,
                    colour_ready: true,
                    queue_length: 0,
                    last_seen_at: freshSeen,
                  },
                ],
                error: null,
              }),
            };
            return chain;
          }
          if (table === 'orders') {
            return {
              insert: async (row) => {
                insertedOrders.push(row);
                return { error: null };
              },
              delete: () => ({ eq: async () => ({ error: null }) }),
            };
          }
          if (table === 'order_items') {
            return {
              insert: async (rows) => {
                insertedItems.push(...rows);
                return { error: null };
              },
            };
          }
          throw new Error('Unexpected table ' + table);
        },
        storage: {
          from() {
            return {
              createSignedUploadUrl: async (storagePath) => ({
                data: { path: storagePath, signedUrl: 'https://mock.supabase.co/upload/' + storagePath, token: 'up-tok' },
                error: null,
              }),
            };
          },
        },
      };

      const createReq = new Request('https://mock.supabase.co/functions/v1/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId,
          customer: 'Cloud Buyer',
          items: [{ name: 'poster.pdf', size: 12000, copies: 1, pages: 3, colour: 'colour' }],
        }),
      });
      const createRes = await createMod.handleCreateOrder(createReq, {
        supabase: supabaseCreate,
        supabaseUrl: 'https://mock.supabase.co',
        now: () => nowMs,
        uuid: () => '55555555-5555-4555-8555-555555555555',
      });
      assert.strictEqual(createRes.status, 201);
      const createBody = await createRes.json();
      assert.strictEqual(createBody.assignedCounterId, 'counter-2');
      assert.strictEqual(createBody.assignedCounterName, 'Counter 2 - Colour');
      assert.strictEqual(createBody.assignedPrinterLabel, 'Canon Pixma Colour');
      assert.strictEqual(insertedOrders[0].assigned_counter_name, 'Counter 2 - Colour');
      assert.strictEqual(insertedItems[0].assigned_counter_id, 'counter-2');

      // Verify 007 SQL & CloudClient _ingestCloudOrder
      const mig007 = fs.readFileSync(path.join(repoRoot, 'supabase', 'migrations', '007_multi_counter_dispatch.sql'), 'utf8');
      assert.ok(mig007.includes("'needs_review'") && mig007.includes('orders_status_check'), '007 SQL must include needs_review status check');
      assert.ok(mig007.includes('get_expired_storage_paths') && mig007.includes("not in ('Approved', 'PrintFailed', 'needs_review')"), '007 SQL must protect needs_review from sweep');
      assert.ok(mig007.includes('claim_order_lock') && mig007.includes("'needs_review'"), '007 SQL claim_order_lock must block needs_review');
      assert.ok(mig007.includes('get_customer_order') && mig007.includes('counter_heartbeats') && mig007.includes("'assignedCounterName'"), '007 SQL get_customer_order must read counter_heartbeats & return assignedCounterName');

      const cloudClientSrc = fs.readFileSync(path.join(appRoot, 'cloud', 'client.js'), 'utf8');
      const ingestMatch = /async _ingestCloudOrder\(cloudOrder\) \{[\s\S]*?\n  \}/.exec(cloudClientSrc);
      assert.ok(ingestMatch, 'CloudClient._ingestCloudOrder must exist');
      assert.ok(!ingestMatch[0].includes('notifyOrderPush'), '_ingestCloudOrder must NOT call notifyOrderPush');
      assert.strictEqual(typeof CloudClient.prototype.notifyOrderPush, 'function');

      ok('Multi-counter Test 5: Real confirm-order idempotent push (seq + concurrent), create-order dispatch & 007 SQL verified');
    } finally {
      cleanup();
    }
  }

  // Test 6 — Pairing, revocation, Setup Wizard Step 3 close, duplicate keys & 4-UI EN/HI/TE parity
  {
    // 6a. Pairing, revocation, re-pair, unpair on PrintServer
    const srvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-mc-pair-'));
    const server = new PrintServer({ dataDir: srvDir, preferredPort: 44480, logger: { log() {}, error() {} } });
    try {
      const port = await server.start();
      const shopHeaders = { 'x-shop-token': server.store.getSettings().shopToken };

      const code1 = await reqJson(port, 'POST', '/api/counters/pair-code', shopHeaders);
      assert.strictEqual(code1.status, 200);
      assert.match(code1.data.code, /^\d{6}$/);

      const badPair = await reqJson(port, 'POST', '/api/counters/pair', {}, { code: '000000', deviceId: 'dev-rev-1' });
      assert.strictEqual(badPair.status, 403);

      const pair1 = await reqJson(port, 'POST', '/api/counters/pair', {}, {
        code: code1.data.code,
        deviceId: 'dev-rev-1',
        counterName: 'Counter 2',
      });
      assert.strictEqual(pair1.status, 201);
      assert.strictEqual(pair1.data.deviceId, 'dev-rev-1');

      const pairedList1 = await reqJson(port, 'GET', '/api/counters/paired', shopHeaders);
      assert.strictEqual(pairedList1.status, 200);
      assert.strictEqual(pairedList1.data.paired.length, 1);
      assert.strictEqual('tokenHash' in pairedList1.data.paired[0], false, 'paired list must hide tokenHash');

      const upRes = await uploadPdfOrder(port);
      assert.strictEqual(upRes.status, 201);

      const secHeaders1 = { 'x-counter-token': pair1.data.counterToken, 'x-device-id': 'dev-rev-1' };
      assert.strictEqual((await reqJson(port, 'GET', '/api/orders', secHeaders1)).status, 200);
      assert.strictEqual((await reqJson(port, 'GET', `/files/${upRes.data.id}.pdf`, secHeaders1)).status, 200);

      const revRes = await reqJson(port, 'POST', '/api/counters/revoke', shopHeaders, { deviceId: 'dev-rev-1' });
      assert.strictEqual(revRes.status, 200);
      assert.strictEqual(revRes.data.revoked, true);

      for (const [m, p, b] of [
        ['POST', '/api/counters/heartbeat', { counterName: 'Counter 2' }],
        ['POST', `/api/orders/${upRes.data.id}/claim`, { deviceId: 'dev-rev-1' }],
        ['GET', '/api/orders', null],
        ['GET', `/files/${upRes.data.id}.pdf`, null],
      ]) {
        const res = await reqJson(port, m, p, secHeaders1, b);
        assert.strictEqual(res.status, 401, `revoked ${m} ${p} must return 401`);
        assert.strictEqual(res.data.code, 'COUNTER_REVOKED', `revoked ${m} ${p} must return COUNTER_REVOKED`);
      }

      // Re-pairing the revoked deviceId clears revoked
      const code2 = await reqJson(port, 'POST', '/api/counters/pair-code', shopHeaders);
      const pair2 = await reqJson(port, 'POST', '/api/counters/pair', {}, {
        code: code2.data.code,
        deviceId: 'dev-rev-1',
        counterName: 'Counter 2 Re-paired',
      });
      assert.strictEqual(pair2.status, 201);
      const pairedList2 = await reqJson(port, 'GET', '/api/counters/paired', shopHeaders);
      assert.strictEqual(pairedList2.data.paired[0].revoked, false);
      const secHeaders2 = { 'x-counter-token': pair2.data.counterToken, 'x-device-id': 'dev-rev-1' };
      assert.strictEqual((await reqJson(port, 'POST', '/api/counters/heartbeat', secHeaders2, { counterName: 'Counter 2' })).status, 200);

      // Unpair resets secondary back to primary
      server.store.setSecondaryPairing({
        primaryUrl: 'http://127.0.0.1:4180',
        pairedCounterId: 'counter-2',
        pairedCounterToken: 'tok-unpair',
        counterName: 'Counter 2',
        manualTakeover: true,
      });
      const unpairRes = await reqJson(port, 'POST', '/api/counters/unpair', shopHeaders);
      assert.strictEqual(unpairRes.status, 200);
      assert.strictEqual(unpairRes.data.counterRole, 'primary');
      assert.strictEqual(server.store.getSettings().counterRole, 'primary');
      assert.strictEqual(server.store.getSettings().pairedCounterToken, '');
    } finally {
      await server.stop();
      fs.rmSync(srvDir, { recursive: true, force: true });
    }

    // 6b. Setup Wizard Step 3 close harness on real renderer/app.js source
    {
      const renSrc = fs.readFileSync(path.join(appRoot, 'electron', 'renderer', 'app.js'), 'utf8');
      const closeMatch = /function closeWizard[\s\S]*?\n\}/.exec(renSrc);
      const wireMatch = /\$\('wClose'\)\.addEventListener[\s\S]*?\$\('zEnableCloudBtn'\)\.addEventListener[\s\S]*?\n\}/.exec(renSrc);
      assert.ok(closeMatch && wireMatch, 'renderer/app.js must define closeWizard, wClose, wNext, and zEnableCloudBtn');

      const makeEl = (id, init = {}) => {
        const cls = new Set(init.classes || []);
        const listeners = {};
        return {
          id,
          value: init.value ?? '',
          checked: !!init.checked,
          listeners,
          classList: {
            add: (...c) => c.forEach((x) => cls.add(x)),
            remove: (...c) => c.forEach((x) => cls.delete(x)),
            contains: (x) => cls.has(x),
          },
          addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
          clickAsync: async () => { for (const fn of listeners.click || []) await fn(); },
        };
      };
      const els = {
        wizard: makeEl('wizard'),
        wClose: makeEl('wClose'),
        wBack: makeEl('wBack'),
        wNext: makeEl('wNext'),
        zShopName: makeEl('zShopName', { value: 'Test Shop' }),
        zBw: makeEl('zBw', { value: '2' }),
        zColour: makeEl('zColour', { value: '10' }),
        zUpiId: makeEl('zUpiId', { value: '' }),
        zPhone: makeEl('zPhone', { value: '' }),
        zDark: makeEl('zDark', { checked: true }),
        zPrinter: makeEl('zPrinter', { value: '' }),
        zTestPrint: makeEl('zTestPrint'),
        zTestResult: makeEl('zTestResult'),
        zCopyLink: makeEl('zCopyLink'),
        zPoster: makeEl('zPoster'),
        zEnableCloudBtn: makeEl('zEnableCloudBtn'),
      };
      const savedPatches = [];
      const views = [];
      let refreshed = 0;
      const sandbox = {
        $: (id) => els[id] || null,
        wizardFrom: 'setup',
        wStep: 3,
        S: { theme: 'violet', setupDone: false },
        api: { printTest: async () => ({ ok: true }) },
        t: (k) => k,
        toast: () => {},
        isValidUpi: () => true,
        saveSettings: async (p) => { savedPatches.push(p); },
        setStep: (n) => { sandbox.wStep = n; },
        loadQr: async () => {},
        setView: (v, force, sub) => { views.push({ v, force, sub }); },
        refreshOrders: async () => { refreshed += 1; },
        copyLink: () => {},
        printPoster: () => {},
      };
      vm.runInNewContext(`${closeMatch[0]}\n${wireMatch[0]}\nthis.closeWizard = closeWizard;`, sandbox);

      await els.wClose.clickAsync();
      assert.strictEqual(els.wizard.classList.contains('hidden'), false, 'closeWizard(false) must stay blocked during setup');

      await els.wNext.clickAsync();
      assert.strictEqual(sandbox.S.setupDone, true);
      assert.strictEqual(savedPatches.at(-1)?.setupDone, true);
      assert.strictEqual(els.wizard.classList.contains('hidden'), true, 'wNext Step 3 must close #wizard');
      assert.deepStrictEqual(views.at(-1), { v: 'counter', force: undefined, sub: undefined });
      assert.strictEqual(refreshed, 1);

      els.wizard.classList.remove('hidden');
      sandbox.wizardFrom = 'setup';
      sandbox.S.setupDone = false;
      await els.zEnableCloudBtn.clickAsync();
      assert.strictEqual(sandbox.S.setupDone, true);
      assert.strictEqual(els.wizard.classList.contains('hidden'), true, 'zEnableCloudBtn must close #wizard');
      assert.deepStrictEqual(views.at(-1), { v: 'settings', force: false, sub: 'cloud' });
    }

    // 6c. No duplicate tierAfter / tierBwRate / tierColourRate keys in app/server/index.js + 4-UI EN/HI/TE parity
    {
      const srvLines = fs.readFileSync(path.join(appRoot, 'server', 'index.js'), 'utf8').split('\n');
      for (let i = 0; i < srvLines.length; i += 1) {
        const winLines = srvLines.slice(i, Math.min(srvLines.length, i + 12)).join('\n');
        for (const key of ['tierAfter', 'tierBwRate', 'tierColourRate']) {
          const matches = winLines.match(new RegExp(`\\b${key}\\s*:`, 'g')) || [];
          assert.ok(matches.length <= 1, `Duplicate object key ${key} near app/server/index.js:${i + 1}`);
        }
      }

      const uiFiles = [
        path.join(appRoot, 'electron', 'renderer', 'app.js'),
        path.join(appRoot, 'public', 'app.js'),
        path.join(repoRoot, 'site', 's', 'app.js'),
        path.join(repoRoot, 'site', 'owner', 'app.js'),
      ];
      for (const f of uiFiles) {
        const { src, T } = extractDictionary(f);
        assert.ok(T.en && T.hi && T.te, `Missing en/hi/te in ${f}`);
        const enKeys = Object.keys(T.en).sort();
        assert.deepStrictEqual(Object.keys(T.hi).sort(), enKeys, `HI parity mismatch in ${f}`);
        assert.deepStrictEqual(Object.keys(T.te).sort(), enKeys, `TE parity mismatch in ${f}`);
        for (const lang of ['en', 'hi', 'te']) {
          for (const k of enKeys) {
            assert.ok(typeof T[lang][k] === 'string' && T[lang][k].trim().length > 0, `Empty ${lang}.${k} in ${f}`);
          }
        }
        assert.ok(src.includes('needs_review'), `Missing needs_review handling in ${f}`);
      }

      for (const custFile of [path.join(appRoot, 'public', 'app.js'), path.join(repoRoot, 'site', 's', 'app.js')]) {
        const { src, T } = extractDictionary(custFile);
        assert.ok(src.includes('counterAssignNote') && 'assignedToFmt' in T.en, `Missing counter assignment display in ${custFile}`);
      }
      const cloudSiteHtml = fs.readFileSync(path.join(repoRoot, 'site', 's', 'index.html'), 'utf8');
      assert.ok(cloudSiteHtml.includes('id="counterAssignNote"'), 'site/s/index.html missing #counterAssignNote');
    }

    ok('Multi-counter Test 6: Pairing, 401 COUNTER_REVOKED, re-pair, unpair, wizard Step 3 close, no dup keys & 4-UI EN/HI/TE parity');
  }
}

module.exports = { runMultiCounterTests };

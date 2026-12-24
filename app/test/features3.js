// Multi-counter smart dispatch, Plan limits table, Customer expiry countdown & auto-delete tests.
'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { PrintServer } = require('../server/index.js');
const { CounterRegistry } = require('../server/dispatch.js');

function reqJson(port, method, reqPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const raw = body && !Buffer.isBuffer(body) ? Buffer.from(JSON.stringify(body), 'utf8') : body;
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
        try { data = JSON.parse(text || '{}'); } catch {}
        resolve({ status: res.statusCode, data, text });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function uploadMultipartPdf(port, fields = {}, pdfPages = 3, extraHeaders = {}) {
  const boundary = '----psaboundary' + Math.random().toString(36).slice(2);
  const chunks = [];
  for (const [k, v] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`, 'utf8'));
  }
  const pdf = Buffer.from(`%PDF-1.4\n% ${pdfPages} pages synthetic\n%%EOF\n`, 'utf8');
  chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="doc.pdf"\r\nContent-Type: application/pdf\r\n\r\n`, 'utf8'));
  chunks.push(pdf);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));
  const body = Buffer.concat(chunks);
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      method: 'POST',
      path: '/api/orders',
      headers: {
        ...extraHeaders,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(body.length),
      },
    }, (res) => {
      const r = [];
      res.on('data', (c) => r.push(c));
      res.on('end', () => {
        const txt = Buffer.concat(r).toString('utf8');
        let data = {};
        try { data = JSON.parse(txt || '{}'); } catch {}
        resolve({ status: res.statusCode, data, text: txt });
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function loadDict(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const m = src.match(/const T = (\{[\s\S]*?\n\});/);
  assert.ok(m, `Dictionary T missing in ${filePath}`);
  const sb = {};
  vm.runInNewContext(`const T = ${m[1]}; this.T = T;`, sb);
  return { src, T: sb.T };
}

async function runFeatures3Tests(ok) {
  // 1. Unit tests on CounterRegistry: cached routing, mixed B/W+Colour split routing, stale peer eviction.
  {
    const now = 1_700_000_000_000;
    const reg = new CounterRegistry({ ttlMs: 8000 });
    reg.heartbeat({
      counterId: 'counter-1',
      counterName: 'Counter 1 - B/W',
      bwPrinterName: 'HP LaserJet M1005',
      colourPrinterName: '',
      bwReady: true,
      colourReady: false,
      queueLength: 1,
      isSelf: true,
    }, now);
    reg.heartbeat({
      counterId: 'counter-2',
      counterName: 'Counter 2 - Colour',
      bwPrinterName: '',
      colourPrinterName: 'Canon Pixma G3010',
      bwReady: false,
      colourReady: true,
      queueLength: 0,
    }, now);

    const mixedOrder = {
      items: [
        { file: 'notes.pdf', colour: 'B/W', splitPart: 'bw' },
        { file: 'notes.pdf', colour: 'Colour', splitPart: 'colour' },
      ],
    };
    reg.dispatchOrder(mixedOrder, now + 500);
    assert.strictEqual(mixedOrder.items[0].assignedCounterId, 'counter-1');
    assert.strictEqual(mixedOrder.items[0].assignedPrinterLabel, 'HP LaserJet M1005');
    assert.strictEqual(mixedOrder.items[1].assignedCounterId, 'counter-2');
    assert.strictEqual(mixedOrder.items[1].assignedPrinterLabel, 'Canon Pixma G3010');
    assert.ok(mixedOrder.assignedCounterName.includes('Counter 1') && mixedOrder.assignedCounterName.includes('Counter 2'));

    // Stale peer after >8 s TTL falls back to active counter cleanly.
    const activeLater = reg.listCounters(now + 12000);
    assert.strictEqual(activeLater.length, 1);
    assert.strictEqual(activeLater[0].counterId, 'counter-1');
    ok('CounterRegistry routes B/W + Colour split parts to specialized ready counters and evicts stale peers');
  }

  // 2. Integration tests on PrintServer: /api/counters*, /api/orders/:id/assign, assignment persistence, expiry & auto-delete status.
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-f3-'));
  const server = new PrintServer({ dataDir, preferredPort: 44380, logger: { log() {}, error() {} } });
  const port = await server.start();
  const shopHeaders = { 'x-shop-token': server.store.getSettings().shopToken };

  try {
    // Unauthenticated /api/counters blocked (401).
    const unauth = await reqJson(port, 'GET', '/api/counters');
    assert.strictEqual(unauth.status, 401);

    // Update self counter name/labels via settings & register Counter 2 via heartbeat.
    await reqJson(port, 'PUT', '/api/settings', shopHeaders, {
      counterName: 'Counter 1 - B/W',
      bwPrinterLabel: 'Front Laser',
      colourPrinterLabel: '',
    });
    server.counters.updateSelfRuntime({ bwReady: true, colourReady: false });

    const hb = await reqJson(port, 'POST', '/api/counters/heartbeat', shopHeaders, {
      counterId: 'counter-2',
      counterName: 'Counter 2 - Colour',
      colourPrinterName: 'Epson L3250',
      bwReady: false,
      colourReady: true,
      queueLength: 0,
    });
    assert.strictEqual(hb.status, 200);
    assert.strictEqual(hb.data.counters.length, 2);

    // Colour upload routes to Counter 2 - Colour automatically!
    const colOrder = await uploadMultipartPdf(port, {
      customer: 'Kiran',
      copies: '1',
      pages: '3',
      colour: 'colour',
    });
    assert.strictEqual(colOrder.status, 201);
    assert.strictEqual(colOrder.data.assignedCounterId, 'counter-2');
    assert.strictEqual(colOrder.data.assignedCounterName, 'Counter 2 - Colour');
    assert.strictEqual(colOrder.data.assignedPrinterLabel, 'Epson L3250');

    // Customer GET /api/orders/:id returns assignedCounterName + expiresAt + fileDeleted: false.
    const st1 = await reqJson(port, 'GET', `/api/orders/${colOrder.data.id}?token=${encodeURIComponent(colOrder.data.token)}`);
    assert.strictEqual(st1.status, 200);
    assert.strictEqual(st1.data.assignedCounterName, 'Counter 2 - Colour');
    assert.strictEqual(st1.data.fileDeleted, false);
    assert.ok(Date.parse(st1.data.expiresAt) > Date.now());

    // Manual reassign moves order back to Counter 1 - B/W and updates customer view.
    const assignRes = await reqJson(port, 'POST', `/api/orders/${colOrder.data.id}/assign`, shopHeaders, { counterId: 'counter-1' });
    assert.strictEqual(assignRes.status, 200);
    assert.strictEqual(assignRes.data.assignedCounterId, 'counter-1');

    const st2 = await reqJson(port, 'GET', `/api/orders/${colOrder.data.id}?token=${encodeURIComponent(colOrder.data.token)}`);
    assert.strictEqual(st2.data.assignedCounterName, 'Counter 1 - B/W');

    // Rejecting order marks fileDeleted: true immediately for customer auto-delete confirmation.
    const rejRes = await reqJson(port, 'POST', `/api/orders/${colOrder.data.id}/reject`, shopHeaders);
    assert.strictEqual(rejRes.status, 200);
    const st3 = await reqJson(port, 'GET', `/api/orders/${colOrder.data.id}?token=${encodeURIComponent(colOrder.data.token)}`);
    assert.strictEqual(st3.data.fileDeleted, true);

    // Finished order cannot be reassigned (409).
    const badAssign = await reqJson(port, 'POST', `/api/orders/${colOrder.data.id}/assign`, shopHeaders, { counterId: 'counter-2' });
    assert.strictEqual(badAssign.status, 409);

    // POST /api/orders Idempotency-Key deduplication returns existing order (200) on retry.
    const countBefore = server.store.listOrders().length;
    const idem1 = await uploadMultipartPdf(port, { customer: 'Retry Test', copies: '1', pages: '2', colour: 'bw' }, 2, { 'Idempotency-Key': 'idem-small-order-001' });
    assert.strictEqual(idem1.status, 201);
    const idem2 = await uploadMultipartPdf(port, { customer: 'Retry Test', copies: '1', pages: '2', colour: 'bw' }, 2, { 'Idempotency-Key': 'idem-small-order-001' });
    assert.strictEqual(idem2.status, 200);
    assert.strictEqual(idem2.data.id, idem1.data.id);
    assert.strictEqual(idem2.data.tokenNo, idem1.data.tokenNo);
    assert.strictEqual(idem2.data.token, idem1.data.token);
    assert.strictEqual(server.store.listOrders().length, countBefore + 1);

    ok('PrintServer multi-counter heartbeat, auto-dispatch, manual reassign, idempotent small-order retry & auto-delete status passed');
  } finally {
    await server.stop();
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }

  // 3. Static checks: customer DOM elements, EN/HI/TE parity, Plan limits table, & SQL 007 migration.
  {
    const lanHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const lanStatusHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'status.html'), 'utf8');
    const cloudHtml = fs.readFileSync(path.join(__dirname, '..', '..', 'site', 's', 'index.html'), 'utf8');
    const renHtml = fs.readFileSync(path.join(__dirname, '..', 'electron', 'renderer', 'index.html'), 'utf8');
    assert.ok(lanHtml.includes('id="counterAssignNote"') && lanHtml.includes('id="filePrivacyNote"') && lanHtml.includes('id="pollNetNote"'));
    assert.ok(lanStatusHtml.includes('id="counterAssignNote"') && lanStatusHtml.includes('id="filePrivacyNote"') && lanStatusHtml.includes('id="pollNetNote"'));
    assert.ok(cloudHtml.includes('id="filePrivacyNote"'));
    assert.ok(renHtml.includes('id="planLimitsCard"') && renHtml.includes('id="planLimitsTable"'));

    for (const f of [path.join(__dirname, '..', 'public', 'app.js'), path.join(__dirname, '..', '..', 'site', 's', 'app.js')]) {
      const { src, T } = loadDict(f);
      new vm.Script(src);
      const enKeys = Object.keys(T.en).sort();
      assert.deepStrictEqual(Object.keys(T.hi).sort(), enKeys, `HI keys mismatch in ${f}`);
      assert.deepStrictEqual(Object.keys(T.te).sort(), enKeys, `TE keys mismatch in ${f}`);
      assert.ok(src.includes("addEventListener('online'"), `Missing online auto-resume handler in ${f}`);
    }
    const lanDict = loadDict(path.join(__dirname, '..', 'public', 'app.js'));
    assert.ok(/beech me|ruk gaya/i.test(lanDict.T.hi.wifiDropRetry), 'LAN T.hi.wifiDropRetry must stay Hinglish');
    assert.ok(lanDict.src.includes('CHUNK_STALL_MS') && lanDict.src.includes('putChunkWithRetry') && lanDict.src.includes('postSmallOrderWithRetry'));

    const mig007 = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'migrations', '007_multi_counter_dispatch.sql'), 'utf8');
    assert.ok(mig007.includes('counter_heartbeats') && mig007.includes('assigned_counter_name'));
    ok('Customer expiry/auto-delete UI, Plan limits table, 007 SQL & EN/HI/TE parity verified');
  }
}

module.exports = { runFeatures3Tests };

// Cross-platform integration smoke test for the local server.
// Run: npm test  (no Windows-only tools needed)
'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { PrintServer } = require('../server/index.js');
const { Store } = require('../server/store.js');
const { parseMultipart } = require('../server/multipart.js');
const { runP1Tests } = require('./p1.js');
const { runP2Tests } = require('./p2.js');
const { runP3Tests } = require('./p3.js');
const { runP4Tests } = require('./p4.js');
const { runP5Tests } = require('./p5.js');
const { runP6Tests } = require('./p6.js');
const { runLargeFileTests } = require('./large-files.js');
const { runFeatureTests } = require('./features2.js');
const { runFeatures3Tests } = require('./features3.js');
const { runMultiCounterTests } = require('./multi-counter.js');

function rawRequest(port, { method = 'GET', path: reqPath = '/', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, method, path: reqPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const results = [];
function ok(name) {
  results.push(name);
  console.log('  ✓ ' + name);
}
async function expectStatus(promise, status, label) {
  const res = await promise;
  assert.strictEqual(res.status, status, `${label}: expected ${status}, got ${res.status}`);
  return res;
}

(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-test-'));
  const server = new PrintServer({ dataDir, publicDir: path.join(__dirname, '..', 'public'), preferredPort: 49200, logger: { log() {}, error: console.error } });
  const port = await server.start();
  const base = `http://127.0.0.1:${port}`;
  const shopToken = server.store.getSettings().shopToken;
  const shopHeaders = { 'x-shop-token': shopToken };
  const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

  try {
    console.log('PrintSmart Arena server tests');

    const health = await (await fetch(`${base}/api/health`)).json();
    assert.strictEqual(health.ok, true);
    ok('health endpoint');

    const pageRes = await fetch(`${base}/`);
    assert.strictEqual(pageRes.status, 200);
    const pageHtml = await pageRes.text();
    assert.ok(pageHtml.includes('PrintSmart Arena'), 'customer page missing brand');
    assert.ok(String(pageRes.headers.get('content-security-policy') || '').includes("default-src 'self'"));
    ok('customer page served with CSP');
    const logo = await fetch(`${base}/logo.png`);
    assert.strictEqual(logo.status, 200);
    assert.strictEqual(logo.headers.get('content-type'), 'image/png');
    ok('customer page logo served');
    const dl = await fetch(`${base}/download.html`);
    assert.strictEqual(dl.status, 200);
    assert.ok((await dl.text()).includes('print.arenaai.in'));
    ok('download page points to print.arenaai.in');

    const shop = await (await fetch(`${base}/api/shop`)).json();
    assert.strictEqual(shop.name, 'My Print Shop');
    assert.strictEqual(shop.bw, 2);
    ok('public shop info (rates, no token)');
    assert.ok(!('shopToken' in shop), 'shop token leaked');

    const qr = await fetch(`${base}/api/qr`);
    const qrBuf = Buffer.from(await qr.arrayBuffer());
    assert.strictEqual(qrBuf.subarray(1, 4).toString(), 'PNG');
    ok('QR code PNG');

    // Upload a real PDF via FormData.
    const form = new FormData();
    form.append('customer', '<b>Test</b> Customer');
    form.append('phone', '9999999999');
    form.append('copies', '2');
    form.append('pages', '3');
    form.append('colour', 'bw');
    form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'notes.pdf');
    const created = await (await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: form }), 201, 'upload')).json();
    assert.strictEqual(created.price, 12); // 2 copies x 3 pages x ₹2
    assert.ok(created.id && created.token);
    ok('upload PDF + correct price from shop rates');

    const bad = new FormData();
    bad.append('file', new Blob([Buffer.from('MZ this is not a pdf')], { type: 'application/pdf' }), 'virus.pdf');
    await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: bad }), 400, 'fake pdf');
    ok('rejects fake PDF (magic-byte check)');

    const badExt = new FormData();
    badExt.append('file', new Blob([pdfBytes], { type: 'image/png' }), 'really.png');
    await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: badExt }), 400, 'mismatched ext');
    ok('rejects extension/type mismatch');

    await expectStatus(fetch(`${base}/api/orders`), 401, 'orders without token');
    ok('order list locked without shop token');
    await expectStatus(fetch(`${base}/api/orders`, { headers: { 'x-shop-token': 'wrong' } }), 401, 'orders wrong token');
    ok('order list locked with wrong token');

    const list = await (await fetch(`${base}/api/orders`, { headers: shopHeaders })).json();
    assert.strictEqual(list.length, 1);
    assert.ok(!('token' in list[0]), 'order token leaked in admin list');
    ok('admin order list');

    await expectStatus(fetch(`${base}/files/${created.id}.pdf`), 403, 'file without token');
    ok('file download locked without token');
    const fileRes = await fetch(`${base}/files/${created.id}.pdf?token=${created.token}`);
    assert.strictEqual(fileRes.status, 200);
    assert.strictEqual(fileRes.headers.get('x-frame-options'), 'DENY');
    assert.strictEqual(fileRes.headers.get('referrer-policy'), 'no-referrer');
    assert.strictEqual(fileRes.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    assert.strictEqual(Buffer.from(await fileRes.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    const fileDlRes = await fetch(`${base}/files/${created.id}.pdf?token=${created.token}&dl=1`);
    assert.strictEqual(fileDlRes.status, 200);
    assert.strictEqual(fileDlRes.headers.get('x-frame-options'), 'DENY');
    assert.strictEqual(fileDlRes.headers.get('content-security-policy'), null);
    ok('customer downloads own file with order token + inline CSP/X-Frame-Options headers');

    // CORS: Origin: null and invalid Host header must not receive Access-Control-Allow-Origin.
    const corsNull = await rawRequest(port, { path: '/api/shop', headers: { Origin: 'null' } });
    assert.strictEqual(corsNull.status, 200);
    assert.strictEqual(corsNull.headers['access-control-allow-origin'], undefined, 'Origin: null must be rejected');
    const corsBadHost = await rawRequest(port, { path: '/api/shop', headers: { Host: 'evil.com/path', Origin: 'http://evil.com/path' } });
    assert.strictEqual(corsBadHost.headers['access-control-allow-origin'], undefined, 'invalid Host header must be rejected');
    const corsLocal = await rawRequest(port, { path: '/api/shop', headers: { Origin: `http://127.0.0.1:${port}` } });
    assert.strictEqual(corsLocal.headers['access-control-allow-origin'], `http://127.0.0.1:${port}`);
    ok('CORS rejects Origin: null and invalid Host header');

    await expectStatus(fetch(`${base}/api/orders/${created.id}?token=deadbeef`), 404, 'status wrong token');
    const status1 = await (await fetch(`${base}/api/orders/${created.id}?token=${created.token}`)).json();
    assert.strictEqual(status1.status, 'Pending');
    ok('customer status page');

    const approve = await (await fetch(`${base}/api/orders/${created.id}/approve`, { method: 'POST', headers: shopHeaders })).json();
    assert.strictEqual(approve.status, 'Approved');
    await expectStatus(fetch(`${base}/api/orders/${created.id}/approve`, { method: 'POST', headers: shopHeaders }), 409, 'double approve');
    ok('approve + invalid double transition blocked');

    const printed = await (await fetch(`${base}/api/orders/${created.id}/printed`, { method: 'POST', headers: shopHeaders })).json();
    assert.strictEqual(printed.status, 'Printed');
    assert.ok(printed.finishedAt);
    ok('printed transition');

    const done = await (await fetch(`${base}/api/orders/${created.id}/done`, { method: 'POST', headers: shopHeaders })).json();
    assert.strictEqual(done.status, 'Done');
    ok('done transition');

    // Rates flow: change shop rates (including decimal) then price changes.
    const put = await (await fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...shopHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ bwRate: 1.5, colourRate: 15 }) })).json();
    assert.strictEqual(put.bwRate, 1.5);
    const form2 = new FormData();
    form2.append('copies', '2');
    form2.append('pages', '3');
    form2.append('colour', 'bw');
    form2.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'two.pdf');
    const created2 = await (await fetch(`${base}/api/orders`, { method: 'POST', body: form2 })).json();
    assert.strictEqual(created2.price, 9); // 2 x 3 x ₹1.5
    ok('wizard/shop rates actually drive pricing (including decimals)');

    // Counter bill adjustment (e.g. customer left pages=1, shop verifies PDF and adjusts).
    await expectStatus(fetch(`${base}/api/orders/${created2.id}/adjust`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: 10 }) }), 401, 'adjust locked');
    const adjusted = await (await expectStatus(fetch(`${base}/api/orders/${created2.id}/adjust`, { method: 'POST', headers: { ...shopHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: 10, copies: 2, colour: 'colour' }) }), 200, 'adjust order')).json();
    assert.strictEqual(adjusted.pages, 10);
    assert.strictEqual(adjusted.rate, 15);
    assert.strictEqual(adjusted.price, 300); // 2 x 10 x ₹15
    const status2 = await (await fetch(`${base}/api/orders/${created2.id}?token=${created2.token}`)).json();
    assert.strictEqual(status2.price, 300);
    await expectStatus(fetch(`${base}/api/orders/${created.id}/adjust`, { method: 'POST', headers: { ...shopHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: 5 }) }), 409, 'adjust done order blocked');
    ok('counter order bill adjustment + customer status sync');

    // Multi-file upload + Office/image formats (PDF + PNG + PPTX + DOCX + WEBP in one order).
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const pptxBytes = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('[Content_Types].xmlppt/presentation.xml')]);
    const docxBytes = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('[Content_Types].xmlword/document.xml')]);
    const webpBytes = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
    const multiForm = new FormData();
    multiForm.append('customer', 'Multi Student');
    multiForm.append('items', JSON.stringify([
      { copies: 1, pages: 4, colour: 'bw' },      // 4 * 1.5 = 6
      { copies: 2, pages: 1, colour: 'colour' },  // 2 * 15  = 30
      { copies: 1, pages: 10, colour: 'bw' },     // 10 * 1.5 = 15
      { copies: 1, pages: 2, colour: 'bw' },      // 2 * 1.5 = 3
      { copies: 1, pages: 1, colour: 'colour' },  // 1 * 15  = 15 -> total 69
    ]));
    multiForm.append('file', new Blob([pdfBytes]), 'unit1.pdf');
    multiForm.append('file', new Blob([pngBytes]), 'photo.png');
    multiForm.append('file', new Blob([pptxBytes]), 'slides.pptx');
    multiForm.append('file', new Blob([docxBytes]), 'report.docx');
    multiForm.append('file', new Blob([webpBytes]), 'scan.webp');
    const multi = await (await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: multiForm }), 201, 'multi upload')).json();
    assert.strictEqual(multi.fileCount, 5);
    assert.strictEqual(multi.price, 69);
    assert.strictEqual(multi.items.length, 5);
    const multiAdjust = await (await expectStatus(fetch(`${base}/api/orders/${multi.id}/adjust`, {
      method: 'POST',
      headers: { ...shopHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIndex: 2, pages: 20, copies: 1, colour: 'bw' }),
    }), 200, 'multi item adjust')).json();
    assert.strictEqual(multiAdjust.price, 84); // 69 - 15 + 30
    const multiFile2 = await fetch(`${base}/files/${multi.id}-2.pptx?token=${multi.token}`);
    assert.strictEqual(multiFile2.status, 200);
    ok('multi-file upload (PDF + PNG + PPTX + DOCX + WEBP) + per-item adjust + file access');

    // Fake PPTX (plain zip without ppt/ or without [Content_Types].xml) rejected.
    const fakeZip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('not-office/evil.exe')]);
    const badPptx = new FormData();
    badPptx.append('file', new Blob([fakeZip]), 'fake.pptx');
    await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: badPptx }), 400, 'fake pptx rejected');
    const fakeNoCt = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('ppt/presentation.xml')]);
    const badPptxNoCt = new FormData();
    badPptxNoCt.append('file', new Blob([fakeNoCt]), 'no-ct.pptx');
    await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: badPptxNoCt }), 400, 'zip without [Content_Types].xml rejected');
    ok('rejects fake pptx/zip without Office OOXML structure');

    // Multipart hardening: __proto__ field safety, zero-copy file buffer, RFC 5987 filename*=, escaped quotes.
    const boundary = '----psaBoundary123';
    const mpBody = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="__proto__"\r\n\r\npolluted\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="quote\\"x.pdf"; filename*=UTF-8''%E0%A4%A8%E0%A5%8B%E0%A4%9F%E0%A5%8D%E0%A4%B8.pdf\r\nContent-Type: application/pdf\r\n\r\n`),
      pdfBytes,
      Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="my \\"notes\\".pdf"\r\nContent-Type: application/pdf\r\n\r\n`),
      pdfBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const parsedMp = parseMultipart(mpBody, `multipart/form-data; boundary=${boundary}`);
    assert.strictEqual(parsedMp.error, undefined);
    assert.strictEqual(Object.getPrototypeOf(parsedMp.fields), null, 'fields must use null prototype');
    assert.strictEqual(parsedMp.fields['__proto__'], 'polluted');
    assert.strictEqual(({}).polluted, undefined, 'Object.prototype must not be polluted');
    assert.strictEqual(parsedMp.files.length, 2);
    assert.strictEqual(parsedMp.files[0].name, 'नोट्स.pdf');
    assert.strictEqual(parsedMp.files[1].name, 'my "notes".pdf');
    assert.strictEqual(parsedMp.files[0].data.buffer, mpBody.buffer, 'file buffer should be zero-copy subarray');
    const mpUpload = await rawRequest(port, {
      method: 'POST',
      path: '/api/orders',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': String(mpBody.length) },
      body: mpBody,
    });
    assert.strictEqual(mpUpload.status, 201);
    const mpOrder = JSON.parse(mpUpload.body.toString('utf8'));
    assert.ok(mpOrder.items[0].file.includes('नोट्स.pdf'));
    assert.strictEqual(mpOrder.items[1].file, 'my "notes".pdf');
    ok('multipart __proto__ safety, zero-copy view, RFC 5987 filename*=, escaped quotes');

    // UPI id: invalid rejected (400), valid published on the public shop endpoint.
    const putHeaders = { ...shopHeaders, 'Content-Type': 'application/json' };
    await expectStatus(fetch(`${base}/api/settings`, { method: 'PUT', headers: putHeaders, body: JSON.stringify({ upiId: 'not a upi id' }) }), 400, 'invalid upi rejected');
    let pub = await (await fetch(`${base}/api/shop`)).json();
    assert.strictEqual(pub.upiId, '', 'invalid UPI id must be rejected');
    await expectStatus(fetch(`${base}/api/settings`, { method: 'PUT', headers: putHeaders, body: JSON.stringify({ upiId: 'sharma@okaxis' }) }), 200, 'valid upi accepted');
    pub = await (await fetch(`${base}/api/shop`)).json();
    assert.strictEqual(pub.upiId, 'sharma@okaxis');
    assert.ok(!('shopToken' in pub), 'shop token leaked via public shop');
    ok('UPI id validated + published to customer page');

    // Path traversal must not read source files.
    const trav = await fetch(`${base}/..%2f..%2fserver.js`, { redirect: 'manual' });
    assert.notStrictEqual(trav.status, 200);
    ok('path traversal blocked');

    // Trial gate: after 30 days the shop can still print queued orders, but new uploads stop.
    server.store.settings.trialStartedAt = new Date(Date.now() - 31 * 86400000).toISOString();
    server.store._flushSettings();
    const expiredUpload = new FormData();
    expiredUpload.append('copies', '1');
    expiredUpload.append('pages', '1');
    expiredUpload.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'late.pdf');
    await expectStatus(fetch(`${base}/api/orders`, { method: 'POST', body: expiredUpload }), 402, 'expired upload');
    const lic = await (await fetch(`${base}/api/license`, { headers: shopHeaders })).json();
    assert.strictEqual(lic.trial.active, false);
    ok('new uploads blocked after 30-day trial expiry');
    server.store.settings.trialStartedAt = new Date().toISOString();
    server.store._flushSettings();

    // App lock: hashed PIN verify.
    server.store.setPin('pin', '1234');
    assert.strictEqual(server.store.verifyPin('1234'), true);
    assert.strictEqual(server.store.verifyPin('0000'), false);
    const settingsRes = await (await fetch(`${base}/api/settings`, { headers: shopHeaders })).json();
    assert.ok(!('pinHash' in settingsRes) && !('pinSalt' in settingsRes) && !('shopToken' in settingsRes));
    server.store.clearPin();
    ok('PIN hashing, verification and no secret leakage');

    // Abuse protection: the 11th upload inside a minute must be rate limited.
    let got429 = false;
    for (let i = 0; i < 11; i += 1) {
      const f = new FormData();
      f.append('copies', '1');
      f.append('pages', '1');
      f.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), `rl${i}.pdf`);
      const r = await fetch(`${base}/api/orders`, { method: 'POST', body: f });
      if (r.status === 429) {
        got429 = true;
        break;
      }
    }
    assert.ok(got429, 'upload rate limit not applied');
    ok('upload rate limit (10/min)');

    // File TTL sweep: finished order file deleted after 1h, Pending >24h expired, PrintFailed/Approved >24h preserved.
    const doneOrder = server.store.getOrder(created.id);
    doneOrder.finishedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    await fetch(`${base}/api/orders/${multi.id}/approve`, { method: 'POST', headers: shopHeaders });
    await fetch(`${base}/api/orders/${multi.id}/printed`, { method: 'POST', headers: shopHeaders });
    const doneMulti = server.store.getOrder(multi.id);
    doneMulti.finishedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    await expectStatus(fetch(`${base}/api/orders/${created2.id}/approve`, { method: 'POST', headers: shopHeaders }), 200, 'approve created2');
    await expectStatus(fetch(`${base}/api/orders/${created2.id}/failed`, { method: 'POST', headers: shopHeaders }), 200, 'mark created2 PrintFailed');
    const failedOrder = server.store.getOrder(created2.id);
    failedOrder.created = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();
    failedOrder.printFailedAt = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();

    const stalePending = server.store.getOrder(mpOrder.id);
    stalePending.created = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();

    server.store._flushOrders();
    const removed = server.store.sweepFiles();
    assert.ok(removed >= 8, 'finished + stale pending order files should be deleted by sweep');
    assert.strictEqual(server.store.getOrder(created.id).fileDeleted, true);
    assert.strictEqual(server.store.getOrder(multi.id).fileDeleted, true);
    assert.strictEqual(server.store.getOrder(mpOrder.id).status, 'Rejected');
    assert.strictEqual(server.store.getOrder(mpOrder.id).fileDeleted, true);
    assert.strictEqual(server.store.getOrder(created2.id).fileDeleted, false, 'PrintFailed file must be preserved during sweepFiles');
    await expectStatus(fetch(`${base}/files/${created.id}.pdf?token=${created.token}`), 404, 'swept file gone');
    await expectStatus(fetch(`${base}/files/${multi.id}-2.pptx?token=${multi.token}`), 404, 'swept multi file gone');
    await expectStatus(fetch(`${base}/files/${created2.id}.pdf?token=${created2.token}`), 200, 'PrintFailed file still downloadable');
    ok('file sweep deletes finished/stale Pending but preserves PrintFailed files');

    // Rate limit on /api/orders/:id and /files/* (120/min).
    let orderGet429 = false;
    for (let i = 0; i < 125; i += 1) {
      const r = await fetch(`${base}/api/orders/${created.id}?token=deadbeef`);
      if (r.status === 429) {
        orderGet429 = true;
        break;
      }
    }
    assert.ok(orderGet429, '/api/orders/:id rate limit not applied');
    let files429 = false;
    for (let i = 0; i < 125; i += 1) {
      const r = await fetch(`${base}/files/nonexistent.pdf?token=deadbeef`);
      if (r.status === 429) {
        files429 = true;
        break;
      }
    }
    assert.ok(files429, '/files/* rate limit not applied');
    ok('rate limits applied on /api/orders/:id and /files/*');

    // 413 oversized payload returns Connection: close and destroys stream without draining.
    const bigSettings = await rawRequest(port, {
      method: 'PUT',
      path: '/api/settings',
      headers: { ...shopHeaders, 'Content-Type': 'application/json', 'Content-Length': String(32 * 1024) },
      body: Buffer.alloc(32 * 1024, 0x61),
    });
    assert.strictEqual(bigSettings.status, 413);
    assert.strictEqual(bigSettings.headers.connection, 'close');
    ok('413 oversized payload sends Connection: close');

    // Persistence: restart store from disk + corrupt JSON preservation (even with keep-alive socket open).
    const kaAgent = new http.Agent({ keepAlive: true });
    await new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port, path: '/api/health', agent: kaAgent }, (res) => {
        res.resume();
        res.on('end', resolve);
      }).on('error', reject);
    });
    await server.stop();
    kaAgent.destroy();
    const store2 = new Store(dataDir);
    const persisted = store2.getOrder(created.id);
    assert.ok(persisted && persisted.status === 'Done');
    ok('orders persist across restart (atomic JSON)');

    const corruptDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-corrupt-'));
    try {
      fs.writeFileSync(path.join(corruptDir, 'settings.json'), '{not-valid-json', 'utf8');
      fs.writeFileSync(path.join(corruptDir, 'settings.json.bak'), '{also-bad', 'utf8');
      fs.writeFileSync(path.join(corruptDir, 'orders.json'), '[broken', 'utf8');
      const recovered = new Store(corruptDir);
      assert.ok(recovered.getSettings().shopToken);
      assert.deepStrictEqual(recovered.listOrders(), []);
      const filesAfter = fs.readdirSync(corruptDir);
      assert.ok(filesAfter.some((f) => f.startsWith('settings.json.corrupt-')), 'corrupt settings.json must be preserved');
      assert.ok(filesAfter.some((f) => f.startsWith('settings.json.bak.corrupt-')), 'corrupt settings.json.bak must be preserved');
      assert.ok(filesAfter.some((f) => f.startsWith('orders.json.corrupt-')), 'corrupt orders.json must be preserved');
      ok('corrupt settings/orders renamed to .corrupt-<ts> instead of destroyed');
    } finally {
      fs.rmSync(corruptDir, { recursive: true, force: true });
    }

    await runP1Tests(ok);
    await runP2Tests(ok);
    await runP3Tests(ok);
    await runP4Tests(ok);
    await runP5Tests(ok);
    await runP6Tests(ok);
    await runFeatureTests(ok);
    await runFeatures3Tests(ok);
    await runMultiCounterTests(ok);
    await runLargeFileTests(ok);

    console.log(`\nSMOKE OK — ${results.length} checks passed`);
  } catch (err) {
    console.error('\nSMOKE FAILED:', err.message);
    try {
      await server.stop();
    } catch {}
    process.exitCode = 1;
  } finally {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {}
  }
})();

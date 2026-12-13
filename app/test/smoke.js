// Cross-platform integration smoke test for the local server.
// Run: npm test  (no Windows-only tools needed)
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { PrintServer } = require('../server/index.js');
const { Store } = require('../server/store.js');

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
    assert.ok((await dl.text()).includes('printsmart.arenaai.in'));
    ok('download page points to printsmart.arenaai.in');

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
    assert.strictEqual(Buffer.from(await fileRes.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    ok('customer downloads own file with order token');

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

    // Rates flow: change shop rates then price changes.
    const put = await (await fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...shopHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ bwRate: 3, colourRate: 15 }) })).json();
    assert.strictEqual(put.bwRate, 3);
    const form2 = new FormData();
    form2.append('copies', '1');
    form2.append('pages', '2');
    form2.append('colour', 'bw');
    form2.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'two.pdf');
    const created2 = await (await fetch(`${base}/api/orders`, { method: 'POST', body: form2 })).json();
    assert.strictEqual(created2.price, 6); // 1 x 2 x ₹3
    ok('wizard/shop rates actually drive pricing');

    // UPI id: invalid rejected, valid published on the public shop endpoint.
    const putHeaders = { ...shopHeaders, 'Content-Type': 'application/json' };
    await fetch(`${base}/api/settings`, { method: 'PUT', headers: putHeaders, body: JSON.stringify({ upiId: 'not a upi id' }) });
    let pub = await (await fetch(`${base}/api/shop`)).json();
    assert.strictEqual(pub.upiId, '', 'invalid UPI id must be rejected');
    await fetch(`${base}/api/settings`, { method: 'PUT', headers: putHeaders, body: JSON.stringify({ upiId: 'sharma@okaxis' }) });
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

    // Persistence: restart store from disk.
    await server.stop();
    const store2 = new Store(dataDir);
    const persisted = store2.getOrder(created.id);
    assert.ok(persisted && persisted.status === 'Done');
    ok('orders persist across restart (atomic JSON)');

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

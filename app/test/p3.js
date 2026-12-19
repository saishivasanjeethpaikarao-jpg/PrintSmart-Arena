// P3 Desktop Pro & Gen-Z QR Studio tests (qr.js, poster.js, KhataStore, P3 server APIs, print.js routing/status, i18n parity & syntax).
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const { PrintServer } = require('../server/index.js');
const { KhataStore } = require('../server/khata.js');
const { Store } = require('../server/store.js');
const { RECON_COLUMNS, reconValues } = require('../shared/report-csv.js');
const { QR_STYLES, QR_EYES, buildQrSvg, qrToSvgDataUrl } = require('../electron/qr.js');
const { buildPosterHtml, posterDimensionsPx, TEMPLATES } = require('../electron/poster.js');
const { pickPrinterForOrder, classifyPrinterStatus } = require('../electron/print.js');

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);

function collectJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'vendor') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJsFiles(full, out);
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function extractTranslationMap(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const m = /const T = (\{[\s\S]*?\n\});/.exec(src);
  assert.ok(m, `const T = {...} must exist in ${filePath}`);
  const ctx = {};
  vm.runInNewContext(`this.T = ${m[1]}`, ctx);
  return ctx.T;
}

async function runP3Tests(ok) {
  // 1. qr.js unit checks (styles, eyes, SVG output, center badge normalization, invalid hex fallback)
  {
    assert.deepStrictEqual(QR_STYLES, ['square', 'dots', 'rounded', 'diamond']);
    assert.deepStrictEqual(QR_EYES, ['sharp', 'rounded', 'leaf']);

    for (const style of QR_STYLES) {
      for (const eye of QR_EYES) {
        const svg = buildQrSvg('https://print.arenaai.in/s/branch-1', {
          style,
          eye,
          color: '#1E293B',
          bg: '#FFFFFF',
          margin: 4,
        });
        assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `${style}/${eye} must produce valid SVG`);
        assert.ok(svg.includes('viewBox="0 0 '), `${style}/${eye} missing viewBox`);
        if (style === 'dots') assert.ok(svg.includes('<circle '), 'dots style must emit <circle>');
        if (style === 'diamond') assert.ok(svg.includes('<polygon '), 'diamond style must emit <polygon>');
        if (eye === 'leaf') assert.ok(svg.includes('<path '), 'leaf eye must emit <path>');
      }
    }

    const badgeDataUrl = qrToSvgDataUrl('upi://pay?pa=sharma@okaxis', {
      style: 'rounded',
      eye: 'leaf',
      color: 'not-a-hex',
      bg: '#XYZ',
      badge: '  ab123456  ',
    });
    assert.ok(badgeDataUrl.startsWith('data:image/svg+xml;charset=utf-8,'));
    const decoded = decodeURIComponent(badgeDataUrl.slice('data:image/svg+xml;charset=utf-8,'.length));
    assert.ok(decoded.includes('fill="#0F172A"'), 'invalid color must fall back to #0F172A');
    assert.ok(decoded.includes('fill="#FFFFFF"'), 'invalid bg must fall back to #FFFFFF');
    assert.ok(decoded.includes('>AB1234</text>'), 'badge must uppercase & cap at 6 chars');

    const xssSvg = buildQrSvg('https://example.com', { badge: '<x>' });
    assert.ok(!xssSvg.includes('<x>'), 'badge must XML-escape angle brackets');
    ok('P3 qr.js QR_STYLES, QR_EYES, buildQrSvg, and qrToSvgDataUrl (badge + invalid hex fallback)');
  }

  // 2. poster.js unit checks (all 9 templates, Telugu te copy, A4/A5/A6 sizes)
  {
    assert.strictEqual(TEMPLATES.length, 9);
    for (const reqTpl of ['neon', 'brutal', 'campus', 'hologram', 'standee', 'inksaver', 'bold', 'split', 'minimal']) {
      assert.ok(TEMPLATES.includes(reqTpl), `TEMPLATES missing ${reqTpl}`);
    }

    const dummyQr = 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E';
    for (const template of TEMPLATES) {
      for (const size of ['A4', 'A5', 'A6']) {
        const html = buildPosterHtml({
          shopName: 'Sri Sai <Xerox>',
          shopQr: dummyQr,
          upiQr: dummyQr,
          upiId: 'sai@okaxis',
          bw: 2,
          colour: 10,
          lang: 'te',
          template,
          color: '#7E03FC',
          size,
          showRates: true,
          showUpi: true,
          showBrand: true,
        });
        assert.ok(html.includes('<html lang="te">'), `${template}/${size} must set lang="te"`);
        assert.ok(html.includes('Sri Sai &lt;Xerox&gt;'), `${template}/${size} must escape shopName`);
        assert.ok(html.includes('QR స్కాన్ చేయండి'), `${template}/${size} missing Telugu step copy`);
        assert.ok(html.includes('/పేజీ'), `${template}/${size} missing Telugu /పేజీ rate suffix`);
        if (size === 'A4') assert.ok(html.includes('210mm 297mm'));
        if (size === 'A5') assert.ok(html.includes('148mm 210mm'));
        if (size === 'A6') assert.ok(html.includes('105mm 148mm'));
      }
    }

    assert.deepStrictEqual(posterDimensionsPx('A4'), { width: 794, height: 1123, pageSize: 'A4' });
    assert.deepStrictEqual(posterDimensionsPx('A5'), { width: 559, height: 794, pageSize: 'A5' });
    assert.deepStrictEqual(posterDimensionsPx('A6'), { width: 397, height: 559, pageSize: 'A6' });
    ok('P3 poster.js all 9 templates (incl. neon/brutal/campus/hologram), Telugu te copy, A4/A5/A6');
  }

  // 3. KhataStore unit checks (atomic persistence, .corrupt-<ts> quarantine, math, search, dedupe/cap)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p3-khata-'));
    try {
      const k1 = new KhataStore(dir);
      const raju = k1.upsert({ name: 'Raju <Hostel>', phone: '98765-43210', note: 'Room 204' });
      assert.strictEqual(raju.name, 'Raju Hostel');
      assert.strictEqual(raju.balance, 0);

      const anita = k1.upsert({ name: 'Anita Sharma', phone: '9123456789', note: 'CS Dept' });
      const charged = k1.recordCharge(raju.id, { amount: 45.5, orderId: 'ord0001', tokenNo: 7, note: 'Notes' });
      assert.strictEqual(charged.totalBilled, 45.5);
      assert.strictEqual(charged.balance, 45.5);
      assert.strictEqual(k1.hasOrderCharge('ord0001'), true);

      // Dedupe same orderId
      const deduped = k1.recordCharge(raju.id, { amount: 45.5, orderId: 'ord0001', tokenNo: 7, note: 'Dup' });
      assert.strictEqual(deduped.totalBilled, 45.5);
      assert.strictEqual(deduped.entries.length, 1);

      const settled = k1.recordPayment(raju.id, { amount: 20.25, method: 'upi', note: 'GPay' });
      assert.strictEqual(settled.totalPaid, 20.25);
      assert.strictEqual(settled.balance, 25.25);

      // Search by name, phone, note
      assert.strictEqual(k1.list('204').length, 1);
      assert.strictEqual(k1.list('912345').length, 1);
      assert.strictEqual(k1.list('raju')[0].id, raju.id);

      // 200-entry per-customer cap
      for (let i = 0; i < 205; i += 1) {
        k1.recordCharge(anita.id, { amount: 1, orderId: `cap-${i}`, note: `entry-${i}` });
      }
      const anitaAfterCap = k1.get(anita.id);
      assert.strictEqual(anitaAfterCap.entries.length, 200);
      assert.strictEqual(anitaAfterCap.entries[0].note, 'entry-5');
      assert.strictEqual(anitaAfterCap.entries[199].note, 'entry-204');
      assert.strictEqual(anitaAfterCap.totalBilled, 205);

      // Reload from disk & verify persistence
      const k2 = new KhataStore(dir);
      assert.strictEqual(k2.get(raju.id).balance, 25.25);
      assert.strictEqual(k2.get(anita.id).entries.length, 200);
      assert.strictEqual(k2.remove(anita.id), true);
      assert.strictEqual(k2.get(anita.id), null);

      // .corrupt-<ts> quarantine when both khata.json and khata.json.bak are corrupt
      const corruptDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p3-kcorrupt-'));
      try {
        fs.writeFileSync(path.join(corruptDir, 'khata.json'), '{corrupt', 'utf8');
        fs.writeFileSync(path.join(corruptDir, 'khata.json.bak'), '{also-corrupt', 'utf8');
        const recovered = new KhataStore(corruptDir);
        assert.deepStrictEqual(recovered.list(), []);
        const files = fs.readdirSync(corruptDir);
        assert.ok(files.some((f) => f.startsWith('khata.json.corrupt-')), 'corrupt khata.json must be quarantined');
        assert.ok(files.some((f) => f.startsWith('khata.json.bak.corrupt-')), 'corrupt khata.json.bak must be quarantined');
      } finally {
        fs.rmSync(corruptDir, { recursive: true, force: true });
      }
      ok('P3 KhataStore atomic persistence, .corrupt-<ts> quarantine, math, search, dedupe & 200-entry cap');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4. Server P3 APIs (Khata endpoints, payment dedupe, reports, display privacy, photoEnhance persistence)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p3-srv-'));
    const srv = new PrintServer({
      dataDir: dir,
      publicDir: path.join(__dirname, '..', 'public'),
      preferredPort: 49400,
      logger: { log() {}, error: console.error },
    });
    const port = await srv.start();
    const base = `http://127.0.0.1:${port}`;
    const shopToken = srv.store.getSettings().shopToken;
    const shopHeaders = { 'x-shop-token': shopToken };
    const jsonHeaders = { ...shopHeaders, 'Content-Type': 'application/json' };

    try {
      // Auth checks on P3 endpoints
      assert.strictEqual((await fetch(`${base}/api/khata`)).status, 401);
      assert.strictEqual((await fetch(`${base}/api/khata`, { method: 'POST', body: '{}' })).status, 401);
      assert.strictEqual((await fetch(`${base}/api/khata/abc`, { method: 'DELETE' })).status, 401);
      assert.strictEqual((await fetch(`${base}/api/reports`)).status, 401);
      assert.strictEqual((await fetch(`${base}/api/orders/0123456789abcdef/payment`, { method: 'POST', body: '{}' })).status, 401);

      // Khata CRUD + search + charge + settle + delete
      const kCreate = await fetch(`${base}/api/khata`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ name: 'Kiran Patel', phone: '9988776655', note: 'MBA Block' }),
      });
      assert.strictEqual(kCreate.status, 201);
      const cust = await kCreate.json();
      assert.ok(cust.id);

      const kUpdate = await fetch(`${base}/api/khata`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ id: cust.id, note: 'MBA Block B' }),
      });
      assert.strictEqual(kUpdate.status, 200);
      assert.strictEqual((await kUpdate.json()).note, 'MBA Block B');

      const kSearch = await (await fetch(`${base}/api/khata?q=kiran`, { headers: shopHeaders })).json();
      assert.strictEqual(kSearch.length, 1);

      const kCharge = await fetch(`${base}/api/khata/${cust.id}/charge`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ amount: 30, note: 'Manual copy' }),
      });
      assert.strictEqual(kCharge.status, 200);
      assert.strictEqual((await kCharge.json()).balance, 30);

      const kSettle = await fetch(`${base}/api/khata/${cust.id}/settle`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ amount: 10, method: 'upi', note: 'Part' }),
      });
      assert.strictEqual(kSettle.status, 200);
      assert.strictEqual((await kSettle.json()).balance, 20);

      const kTemp = await (await fetch(`${base}/api/khata`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ name: 'Temp Delete' }),
      })).json();
      assert.strictEqual((await fetch(`${base}/api/khata/${kTemp.id}`, { method: 'DELETE', headers: shopHeaders })).status, 200);
      assert.strictEqual((await fetch(`${base}/api/khata/${kTemp.id}`, { method: 'DELETE', headers: shopHeaders })).status, 404);
      ok('P3 server /api/khata* x-shop-token auth, CRUD, search, charge/settle, and delete');

      // photoEnhance item persistence + adjust + payment dedupe
      const imgForm = new FormData();
      imgForm.append('customer', 'Kiran Patel');
      imgForm.append('paymentMethod', 'upi');
      imgForm.append('printerTarget', 'HP LaserJet');
      imgForm.append('items', JSON.stringify([{ copies: 1, pages: 2, colour: 'bw', photoEnhance: true }]));
      imgForm.append('file', new Blob([PNG_BYTES], { type: 'image/png' }), 'id-scan-secret-name.png');
      const imgOrderRes = await fetch(`${base}/api/orders`, { method: 'POST', body: imgForm });
      assert.strictEqual(imgOrderRes.status, 201);
      const imgOrder = await imgOrderRes.json();
      assert.strictEqual(imgOrder.items[0].photoEnhance, true);
      assert.strictEqual(imgOrder.paymentMethod, 'upi');

      const getImgOrder = await (await fetch(`${base}/api/orders/${imgOrder.id}?token=${imgOrder.token}`)).json();
      assert.strictEqual(getImgOrder.items[0].photoEnhance, true);

      const adjImg = await (await fetch(`${base}/api/orders/${imgOrder.id}/adjust`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ itemIndex: 0, copies: 1, pages: 2, colour: 'bw', photoEnhance: false }),
      })).json();
      assert.strictEqual(adjImg.items[0].photoEnhance, false);

      // Verify Store reload preserves photoEnhance
      const adjTrue = await (await fetch(`${base}/api/orders/${imgOrder.id}/adjust`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ itemIndex: 0, copies: 1, pages: 2, colour: 'bw', photoEnhance: true }),
      })).json();
      assert.strictEqual(adjTrue.items[0].photoEnhance, true);
      const reloadedStore = new Store(dir);
      assert.strictEqual(reloadedStore.getOrder(imgOrder.id).items[0].photoEnhance, true);
      assert.strictEqual(reloadedStore.getOrder(imgOrder.id).printerTarget, 'HP LaserJet');
      ok('P3 server photoEnhance & printerTarget persistence + /adjust + Store reload');

      // POST /api/orders/:id/payment dedupe (Khata charged once per orderId)
      const payBad = await fetch(`${base}/api/orders/${imgOrder.id}/payment`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ paymentMethod: 'bitcoin' }),
      });
      assert.strictEqual(payBad.status, 400);

      const pay1 = await fetch(`${base}/api/orders/${imgOrder.id}/payment`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ paymentMethod: 'khata', khataCustomerId: cust.id }),
      });
      assert.strictEqual(pay1.status, 200);
      const pay1Json = await pay1.json();
      assert.strictEqual(pay1Json.paymentMethod, 'khata');
      assert.strictEqual(pay1Json.khataCharged, true);

      const custAfter1 = await (await fetch(`${base}/api/khata?q=${cust.id}`, { headers: shopHeaders })).json();
      assert.strictEqual(custAfter1[0].balance, 24); // 20 + 4

      const pay2 = await fetch(`${base}/api/orders/${imgOrder.id}/payment`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ paymentMethod: 'khata', khataCustomerId: cust.id }),
      });
      assert.strictEqual(pay2.status, 200);
      const custAfter2 = await (await fetch(`${base}/api/khata?q=${cust.id}`, { headers: shopHeaders })).json();
      assert.strictEqual(custAfter2[0].balance, 24, 'repeat payment=khata must not double-charge');
      ok('P3 server POST /api/orders/:id/payment Khata dedupe & validation');

      // Display screen routes & privacy check (zero filenames/file URLs/tokens leaked)
      const secretPdfForm = new FormData();
      secretPdfForm.append('customer', 'Display Student');
      secretPdfForm.append('copies', '1');
      secretPdfForm.append('pages', '5');
      secretPdfForm.append('colour', 'colour');
      secretPdfForm.append('file', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'confidential-thesis-999.pdf');
      const dispOrder = await (await fetch(`${base}/api/orders`, { method: 'POST', body: secretPdfForm })).json();
      await fetch(`${base}/api/orders/${dispOrder.id}/approve`, { method: 'POST', headers: shopHeaders });

      const dispHtmlRes = await fetch(`${base}/display`);
      assert.strictEqual(dispHtmlRes.status, 200);
      assert.ok((await dispHtmlRes.text()).includes('PrintSmart Arena'));
      assert.ok(String(dispHtmlRes.headers.get('content-security-policy') || '').includes("default-src 'self'"));

      const dispJsRes = await fetch(`${base}/display.js`);
      assert.strictEqual(dispJsRes.status, 200);
      assert.ok(String(dispJsRes.headers.get('content-type') || '').includes('javascript'));

      const dispApiRes = await fetch(`${base}/api/display`);
      assert.strictEqual(dispApiRes.status, 200);
      const dispText = await dispApiRes.text();
      const dispPayload = JSON.parse(dispText);
      assert.ok(Array.isArray(dispPayload.nowPrinting) && dispPayload.nowPrinting.length === 1);
      assert.strictEqual(dispPayload.nowPrinting[0].customerName, 'Display Student');
      assert.strictEqual(dispPayload.nowPrinting[0].totalPages, 5);
      assert.ok(Array.isArray(dispPayload.ready));
      assert.ok(Array.isArray(dispPayload.waiting));
      assert.ok(!dispText.includes('confidential-thesis-999.pdf'), '/api/display leaked filename');
      assert.ok(!dispText.includes('id-scan-secret-name.png'), '/api/display leaked image filename');
      assert.ok(!dispText.includes('/files/'), '/api/display leaked file URL');
      assert.ok(!dispText.includes(shopToken), '/api/display leaked shopToken');
      assert.ok(!dispText.includes(dispOrder.token), '/api/display leaked order token');
      assert.ok(!dispText.includes(imgOrder.token), '/api/display leaked imgOrder token');
      ok('P3 server /display, /display.js, /api/display privacy (zero filenames/tokens leaked)');

      // Reports range=today|week|month|all (including rejected exclusion + old orders)
      await fetch(`${base}/api/orders/${dispOrder.id}/printed`, { method: 'POST', headers: shopHeaders });

      // Add a Rejected order (must be excluded from revenue/counts)
      const rejForm = new FormData();
      rejForm.append('customer', 'Rejected User');
      rejForm.append('copies', '1');
      rejForm.append('pages', '3');
      rejForm.append('file', new Blob([PDF_BYTES], { type: 'application/pdf' }), 'rej.pdf');
      const rejOrd = await (await fetch(`${base}/api/orders`, { method: 'POST', body: rejForm })).json();
      await fetch(`${base}/api/orders/${rejOrd.id}/reject`, { method: 'POST', headers: shopHeaders });

      // Seed 10-day-old (in month, out of week) and 40-day-old (only in all) orders
      srv.store.addOrder({
        id: '1111222233334444',
        token: 'tok-week-old',
        customer: 'Week Old',
        file: 'old10.pdf',
        saved: 'old10.pdf',
        copies: 1,
        pages: 4,
        billablePages: 4,
        colour: 'B/W',
        price: 8,
        paymentMethod: 'upi',
        status: 'Done',
        created: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
      });
      srv.store.addOrder({
        id: '5555666677778888',
        token: 'tok-month-old',
        customer: 'Month Old',
        file: 'old40.pdf',
        saved: 'old40.pdf',
        copies: 1,
        pages: 6,
        billablePages: 6,
        colour: 'B/W',
        price: 12,
        paymentMethod: 'counter',
        status: 'Printed',
        created: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(),
      });

      const repToday = await (await fetch(`${base}/api/reports?range=today`, { headers: shopHeaders })).json();
      assert.strictEqual(repToday.range, 'today');
      assert.strictEqual(repToday.orders, 2); // imgOrder (₹4, B/W 2p, khata) + dispOrder (₹50, Colour 5p, counter)
      assert.strictEqual(repToday.printedOrders, 1);
      assert.strictEqual(repToday.bwPages, 2);
      assert.strictEqual(repToday.colourPages, 5);
      assert.strictEqual(repToday.pages, 7);
      assert.strictEqual(repToday.revenue, 54);
      assert.strictEqual(repToday.byMethod.khata, 4);
      assert.strictEqual(repToday.byMethod.counter, 50);

      const repWeek = await (await fetch(`${base}/api/reports?range=week`, { headers: shopHeaders })).json();
      assert.strictEqual(repWeek.orders, 2);

      const repMonth = await (await fetch(`${base}/api/reports?range=month`, { headers: shopHeaders })).json();
      assert.strictEqual(repMonth.orders, 3);
      assert.strictEqual(repMonth.revenue, 62);
      assert.strictEqual(repMonth.byMethod.upi, 8);

      const repAll = await (await fetch(`${base}/api/reports?range=all`, { headers: shopHeaders })).json();
      assert.strictEqual(repAll.orders, 4);
      assert.strictEqual(repAll.revenue, 74);
      assert.strictEqual(repAll.topCustomers[0].name, 'Display Student');

      // Peak-hours analytics: 24 zero-filled hour buckets, totals add up, busiest hour points at the max
      for (const [label, rep] of [['today', repToday], ['week', repWeek], ['month', repMonth], ['all', repAll]]) {
        assert.ok(Array.isArray(rep.peakHours), `${label}: peakHours must be an array`);
        assert.strictEqual(rep.peakHours.length, 24, `${label}: peakHours must have 24 entries`);
        rep.peakHours.forEach((bucket, i) => {
          assert.strictEqual(bucket.hour, i, `${label}: peakHours[${i}].hour`);
          assert.ok(Number.isInteger(bucket.orders) && bucket.orders >= 0, `${label}: peakHours[${i}].orders`);
          assert.ok(typeof bucket.income === 'number' && bucket.income >= 0, `${label}: peakHours[${i}].income`);
          if (bucket.orders === 0) assert.strictEqual(bucket.income, 0, `${label}: empty hour ${i} must have 0 income`);
        });
        const peakOrders = rep.peakHours.reduce((s, b) => s + b.orders, 0);
        const peakIncome = rep.peakHours.reduce((s, b) => s + b.income, 0);
        assert.strictEqual(peakOrders, rep.orders, `${label}: peak-hour orders must add up to rep.orders`);
        assert.ok(Math.abs(peakIncome - rep.revenue) < 0.01, `${label}: peak-hour income must add up to rep.revenue`);
        const maxOrders = Math.max(...rep.peakHours.map((b) => b.orders));
        if (rep.orders > 0) {
          assert.ok(Number.isInteger(rep.busiestHour) && rep.busiestHour >= 0 && rep.busiestHour < 24, `${label}: busiestHour must be 0..23`);
          assert.strictEqual(rep.peakHours[rep.busiestHour].orders, maxOrders, `${label}: busiestHour must be the max-orders hour`);
        } else {
          assert.strictEqual(rep.busiestHour, null, `${label}: busiestHour must be null when empty`);
        }
      }
      const hourOf = (id) => new Date(Date.parse(srv.store.getOrder(id).created)).getHours();
      assert.ok(repMonth.peakHours[hourOf('1111222233334444')].orders >= 1, 'month peak hours must contain the 10-day-old order');
      assert.ok(repAll.peakHours[hourOf('5555666677778888')].orders >= 1, 'all peak hours must contain the 40-day-old order');
      ok('P3 server GET /api/reports?range=today|week|month|all accuracy (incl. 24-hour peakHours + busiestHour)');
    } finally {
      await srv.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4b. Drawer reconciliation (/api/reports payments) + CSV reconciliation columns
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p3-recon-'));
    const srv = new PrintServer({
      dataDir: dir,
      publicDir: path.join(__dirname, '..', 'public'),
      preferredPort: 49410,
      logger: { log() {}, error: console.error },
    });
    const port = await srv.start();
    const base = `http://127.0.0.1:${port}`;
    const shopHeaders = { 'x-shop-token': srv.store.getSettings().shopToken };
    const jsonHeaders = { ...shopHeaders, 'Content-Type': 'application/json' };
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const seed = (id, createdMs, patch) =>
      srv.store.addOrder({
        id,
        token: `tok-${id}`,
        customer: `Cust ${id.slice(-2)}`,
        file: `${id}.pdf`,
        saved: `${id}.pdf`,
        copies: 1,
        pages: 1,
        billablePages: 1,
        colour: 'B/W',
        status: 'Printed',
        paymentMethod: 'counter',
        price: 0,
        ...patch,
        created: new Date(createdMs).toISOString(),
      });

    try {
      // Mixed-payment day: cash + UPI + Khata order, plus a Pending cash order and a Rejected Khata order.
      seed('aaaa000000000001', now, { price: 100, status: 'Printed', paymentMethod: 'counter' });
      seed('aaaa000000000002', now, { price: 50, status: 'Done', paymentMethod: 'upi' });
      seed('aaaa000000000003', now, { price: 30, status: 'Printed', paymentMethod: 'khata' });
      seed('aaaa000000000004', now, { price: 999, status: 'Pending', paymentMethod: 'counter' });
      seed('aaaa000000000005', now, { price: 999, status: 'Rejected', paymentMethod: 'khata' });
      // Date-range boundary: exactly local midnight is "today"; one second earlier is not.
      seed('aaaa000000000006', midnight.getTime(), { price: 1, status: 'Printed', paymentMethod: 'counter' });
      seed('aaaa000000000007', midnight.getTime() - 1000, { price: 40, status: 'Printed', paymentMethod: 'counter' });
      seed('aaaa000000000008', now - 20 * DAY, { price: 7, status: 'Done', paymentMethod: 'upi' });
      seed('aaaa000000000009', now - 40 * DAY, { price: 11, status: 'Printed', paymentMethod: 'khata' });

      // Khata settlement now (₹20) + one backdated 10-day-old settlement (₹5).
      const cust = await (
        await fetch(`${base}/api/khata`, {
          method: 'POST',
          headers: jsonHeaders,
          body: JSON.stringify({ name: 'Ravi Kumar' }),
        })
      ).json();
      const settle = await fetch(`${base}/api/khata/${cust.id}/settle`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ amount: 20, method: 'cash' }),
      });
      assert.strictEqual(settle.status, 200);
      srv.khata.customers.find((c) => c.id === cust.id).entries.push({
        id: 'old-settlement',
        type: 'payment',
        amount: 5,
        orderId: '',
        tokenNo: 0,
        method: 'upi',
        note: 'backdated for range test',
        at: new Date(now - 10 * DAY).toISOString(),
      });

      const getRep = async (range) => (await fetch(`${base}/api/reports?range=${range}`, { headers: shopHeaders })).json();
      const repToday = await getRep('today');
      assert.deepStrictEqual(
        Object.keys(repToday.payments).sort(),
        ['cash', 'khataAdded', 'khataCollected', 'net', 'refunds', 'upi'],
        'payments must expose exactly cash, upi, khataAdded, khataCollected, refunds, net'
      );
      assert.strictEqual(repToday.payments.cash, 101); // ₹100 finished cash + ₹1 at exactly midnight
      assert.strictEqual(repToday.payments.upi, 50);
      assert.strictEqual(repToday.payments.khataAdded, 30); // finished Khata order
      assert.strictEqual(repToday.payments.khataCollected, 20); // settlement recorded now
      assert.strictEqual(repToday.payments.refunds, 0); // no reprint/refund totals are recorded on orders yet
      assert.strictEqual(repToday.payments.net, 171); // cash + UPI + Khata collected - refunds
      // Existing fields stay intact: revenue/byMethod still bill every valid order (incl. Pending),
      // while `payments` only counts finished ones.
      assert.strictEqual(repToday.revenue, 1180);
      assert.strictEqual(repToday.byMethod.counter, 1100);
      assert.strictEqual(repToday.byMethod.khata, 30);
      assert.strictEqual(repToday.orders, 5);

      const repWeek = await getRep('week');
      assert.strictEqual(repWeek.payments.cash, 141); // + ₹40 from 1 second before midnight (yesterday)
      assert.strictEqual(repWeek.payments.khataCollected, 20); // 10-day-old settlement is outside the week
      assert.strictEqual(repWeek.payments.net, 211);

      const repMonth = await getRep('month');
      assert.strictEqual(repMonth.payments.upi, 57); // + ₹7 from 20 days ago
      assert.strictEqual(repMonth.payments.khataCollected, 25); // + ₹5 from 10 days ago
      assert.strictEqual(repMonth.payments.net, 223);

      const repAll = await getRep('all');
      assert.strictEqual(repAll.payments.khataAdded, 41); // + ₹11 from 40 days ago
      assert.strictEqual(repAll.payments.net, 223);

      // CSV export columns: main.js appends the same reconciliation totals as the screen.
      assert.deepStrictEqual([...RECON_COLUMNS], ['cash', 'upi', 'khataAdded', 'khataCollected', 'refunds', 'net']);
      assert.deepStrictEqual(reconValues(repToday), [101, 50, 30, 20, 0, 171]);
      assert.deepStrictEqual(reconValues({}), [0, 0, 0, 0, 0, 0]);
      const mainSrc = fs.readFileSync(path.resolve(__dirname, '..', 'electron', 'main.js'), 'utf8');
      assert.ok(mainSrc.includes('...RECON_COLUMNS'), 'CSV summary header must append the reconciliation columns');
      assert.ok(mainSrc.includes('...recon'), 'CSV summary row must append the reconciliation totals');

      ok('P3 reconciliation payments (cash/UPI/Khata added/Khata collected), range boundary & CSV columns');
    } finally {
      await srv.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 5. print.js unit checks (pickPrinterForOrder + classifyPrinterStatus)
  {
    const ds = { printer: 'Default-Fallback', printerBw: 'Canon-BW', printerColour: 'Epson-Colour' };
    assert.strictEqual(pickPrinterForOrder({ colour: 'B/W' }, ds), 'Canon-BW');
    assert.strictEqual(pickPrinterForOrder({ colour: 'Colour' }, ds), 'Epson-Colour');
    assert.strictEqual(pickPrinterForOrder({ colour: 'Mixed', items: [{ colour: 'B/W' }, { colour: 'Colour' }] }, ds), 'Epson-Colour');
    assert.strictEqual(pickPrinterForOrder({ items: [{ colour: 'B/W' }, { colour: 'B/W' }] }, ds), 'Canon-BW');
    assert.strictEqual(pickPrinterForOrder({ colour: 'B/W', printerTarget: 'Order-Override' }, ds), 'Order-Override');
    assert.strictEqual(pickPrinterForOrder({ colour: 'B/W', printerTarget: 'Order-Override' }, ds, 'Explicit-Win'), 'Explicit-Win');
    assert.strictEqual(pickPrinterForOrder({ colour: 'Colour' }, { printer: 'Only-Default' }), 'Only-Default');

    assert.strictEqual(classifyPrinterStatus(null).state, 'offline');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0 }).state, 'ready');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0 }).tone, 'ok');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x0008 }).label, 'Paper Jam');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x0010 }).label, 'Out of Paper');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x0080 }).state, 'offline');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x00400000 }).label, 'Door Open');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x00040000 }).label, 'No Toner');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x0001 }).label, 'Paused');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', status: 0x0400 }).label, 'Printing');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', options: { 'printer-state-reasons': 'media-jam' } }).state, 'paper');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', options: { 'printer-state': '5' } }).state, 'error');
    assert.strictEqual(classifyPrinterStatus({ name: 'P1', options: { 'printer-state': '4' } }).state, 'busy');
    ok('P3 print.js pickPrinterForOrder B/W vs Colour routing & classifyPrinterStatus');
  }

  // 6. UI i18n parity (T.en/T.hi/T.te), unique HTML IDs, and node --check across all JS files
  {
    const htmlPath = path.resolve(__dirname, '..', 'electron', 'renderer', 'index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    const seen = new Set();
    const dups = [];
    for (const id of ids) {
      if (seen.has(id)) dups.push(id);
      seen.add(id);
    }
    assert.deepStrictEqual(dups, [], `duplicate HTML IDs found in index.html: ${dups.join(', ')}`);
    const cloudPanes = (html.match(/data-stab-pane="cloud"/g) || []).length;
    assert.strictEqual(cloudPanes, 1, 'index.html must contain exactly 1 Cloud Account pane');

    const i18nFiles = [
      path.resolve(__dirname, '..', 'electron', 'renderer', 'app.js'),
      path.resolve(__dirname, '..', 'public', 'app.js'),
      path.resolve(__dirname, '..', '..', 'site', 's', 'app.js'),
    ];
    for (const file of i18nFiles) {
      const T = extractTranslationMap(file);
      assert.ok(T.en && T.hi && T.te, `${file} must define T.en, T.hi, and T.te`);
      const enKeys = Object.keys(T.en).sort();
      const hiKeys = Object.keys(T.hi).sort();
      const teKeys = Object.keys(T.te).sort();
      assert.deepStrictEqual(hiKeys, enKeys, `${file}: T.hi keys must match T.en`);
      assert.deepStrictEqual(teKeys, enKeys, `${file}: T.te keys must match T.en`);
    }

    const jsFiles = [
      ...collectJsFiles(path.resolve(__dirname, '..')),
      ...collectJsFiles(path.resolve(__dirname, '..', '..', 'site')),
    ];
    for (const jsFile of jsFiles) {
      execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
    }
    ok(`P3 UI i18n parity (T.en/T.hi/T.te), ${ids.length} unique HTML IDs, and node --check on ${jsFiles.length} JS files`);
  }
}

module.exports = { runP3Tests };

if (require.main === module) {
  runP3Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P3 TEST FAILED:', err);
    process.exit(1);
  });
}

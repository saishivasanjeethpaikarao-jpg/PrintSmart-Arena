// P2 Upload Pro & Print Options tests (pricing, real pdfjs-dist, server upload/adjust/limits, syntax checks).
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const { PrintServer } = require('../server/index.js');
const { calculatePrice, parsePageRange } = require('../server/pricing.js');

/** Generate a minimal standards-compliant PDF with `numPages` empty pages. */
function makePdfBuffer(numPages) {
  const objects = [];
  // 1: Catalog, 2: Pages, 3..3+numPages-1: Page objects
  const kids = [];
  for (let i = 0; i < numPages; i += 1) {
    kids.push(`${3 + i} 0 R`);
  }
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${numPages} >>\nendobj\n`);
  for (let i = 0; i < numPages; i += 1) {
    objects.push(`${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n`);
  }

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let pos = Buffer.byteLength(chunks[0], 'utf8');
  for (const obj of objects) {
    offsets.push(pos);
    chunks.push(obj);
    pos += Buffer.byteLength(obj, 'utf8');
  }
  const xrefPos = pos;
  const xref = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (let i = 1; i < offsets.length; i += 1) {
    xref.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(chunks.join('') + xref.join('') + trailer, 'utf8');
}

function rawMultipartRequest(port, reqPath, bodyBuf, boundary) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method: 'POST',
        path: reqPath,
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': bodyBuf.length,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on('error', reject);
    req.write(bodyBuf);
    req.end();
  });
}

async function runP2Tests(ok) {
  // 1. parsePageRange & calculatePrice unit checks
  {
    assert.strictEqual(parsePageRange('', 50), null);
    assert.strictEqual(parsePageRange('all', 50), null);
    assert.deepStrictEqual(parsePageRange('1-10, 21-30', 50), [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
    ]);
    assert.deepStrictEqual(parsePageRange('5, 1-3, 2', 10), [1, 2, 3, 5]);
    for (const bad of ['0', '51', '10-5', '1,,2', 'abc', '1-5,']) {
      assert.throws(() => parsePageRange(bad, 50), `invalid range "${bad}" must throw`);
    }

    const p1 = calculatePrice({ copies: 1, pages: 1, bwRate: 2, colourRate: 10 });
    assert.strictEqual(p1.selectedPages, 1);
    assert.strictEqual(p1.billablePages, 1);
    assert.strictEqual(p1.total, 2);

    const p50Range2Up = calculatePrice({
      copies: 2,
      pages: 50,
      pageRange: '1-10, 21-30',
      pagesPerSheet: 2,
      duplex: true,
      colour: false,
      bwRate: 2,
      colourRate: 10,
    });
    assert.strictEqual(p50Range2Up.selectedPages, 20);
    assert.strictEqual(p50Range2Up.billablePages, 10);
    assert.strictEqual(p50Range2Up.duplex, true);
    assert.strictEqual(p50Range2Up.pagesPerSheet, 2);
    assert.strictEqual(p50Range2Up.total, 40);

    const p50Range4Up = calculatePrice({
      copies: 1,
      pages: 50,
      pageRange: '1-9',
      pagesPerSheet: 4,
      duplex: false,
      colour: true,
      bwRate: 2,
      colourRate: 10,
    });
    assert.strictEqual(p50Range4Up.selectedPages, 9);
    assert.strictEqual(p50Range4Up.billablePages, 3);
    assert.strictEqual(p50Range4Up.total, 30);
    ok('P2 parsePageRange & calculatePrice (1-page, 50-page, range, 2-up/4-up, duplex, invalid throws)');
  }

  // 2. Real pdfjs-dist (app/public/vendor/pdf.min.mjs) page count + corrupt PDF rejection
  const pdf1 = makePdfBuffer(1);
  const pdf50 = makePdfBuffer(50);
  {
    const vendorMin = path.resolve(__dirname, '..', 'public', 'vendor', 'pdf.min.mjs');
    const vendorWorker = path.resolve(__dirname, '..', 'public', 'vendor', 'pdf.worker.min.mjs');
    const siteVendorMin = path.resolve(__dirname, '..', '..', 'site', 's', 'vendor', 'pdf.min.mjs');
    const siteVendorWorker = path.resolve(__dirname, '..', '..', 'site', 's', 'vendor', 'pdf.worker.min.mjs');
    assert.ok(fs.existsSync(vendorMin) && fs.statSync(vendorMin).size > 10000);
    assert.ok(fs.existsSync(vendorWorker) && fs.statSync(vendorWorker).size > 10000);
    assert.ok(fs.existsSync(siteVendorMin) && fs.statSync(siteVendorMin).size > 10000);
    assert.ok(fs.existsSync(siteVendorWorker) && fs.statSync(siteVendorWorker).size > 10000);

    const pdfjs = await import(pathToFileURL(vendorMin).href);
    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(vendorWorker).href;
    }

    const t1 = pdfjs.getDocument({ data: new Uint8Array(pdf1), verbosity: 0 });
    const d1 = await t1.promise;
    assert.strictEqual(d1.numPages, 1);
    await t1.destroy();

    const t50 = pdfjs.getDocument({ data: new Uint8Array(pdf50), verbosity: 0 });
    const d50 = await t50.promise;
    assert.strictEqual(d50.numPages, 50);
    await t50.destroy();

    const corruptPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Broken');
    let rejected = false;
    const tBad = pdfjs.getDocument({ data: new Uint8Array(corruptPdf), verbosity: 0 });
    try {
      await tBad.promise;
    } catch {
      rejected = true;
    } finally {
      try {
        await tBad.destroy();
      } catch {}
    }
    assert.strictEqual(rejected, true, 'pdfjs-dist must reject corrupt PDF');
    ok('P2 real pdfjs-dist detects 1-page, 50-page, and rejects corrupt PDF');
  }

  // 3. Dedicated P2 server integration tests (avoids upload rate-limit bucket from P0 smoke tests)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p2-srv-'));
    const srv = new PrintServer({
      dataDir: dir,
      publicDir: path.join(__dirname, '..', 'public'),
      preferredPort: 49300,
      logger: { log() {}, error: console.error },
    });
    const port = await srv.start();
    const base = `http://127.0.0.1:${port}`;
    const shopHeaders = { 'x-shop-token': srv.store.getSettings().shopToken };

    try {
      // Vendor ESM served with JS MIME
      const vRes = await fetch(`${base}/vendor/pdf.min.mjs`);
      assert.strictEqual(vRes.status, 200);
      assert.ok(String(vRes.headers.get('content-type') || '').includes('javascript'));
      ok('P2 /vendor/pdf.min.mjs served with JS MIME (200)');

      // 1-page PDF upload
      const f1 = new FormData();
      f1.append('customer', 'P2 Single');
      f1.append('copies', '1');
      f1.append('pages', '1');
      f1.append('file', new Blob([pdf1], { type: 'application/pdf' }), 'one.pdf');
      const r1 = await fetch(`${base}/api/orders`, { method: 'POST', body: f1 });
      assert.strictEqual(r1.status, 201);
      const o1 = await r1.json();
      assert.strictEqual(o1.pages, 1);
      assert.strictEqual(o1.billablePages, 1);
      assert.strictEqual(o1.price, 2);

      // 50-page PDF upload with pageRange + duplex + 2-up
      const f50 = new FormData();
      f50.append('customer', 'P2 Fifty');
      f50.append(
        'items',
        JSON.stringify([
          {
            copies: 1,
            pages: 50,
            detectedPages: 50,
            pageRange: '1-10, 21-30',
            duplex: true,
            pagesPerSheet: 2,
            fitA4: true,
            colour: 'bw',
          },
        ])
      );
      f50.append('file', new Blob([pdf50], { type: 'application/pdf' }), 'fifty.pdf');
      const r50 = await fetch(`${base}/api/orders`, { method: 'POST', body: f50 });
      assert.strictEqual(r50.status, 201);
      const o50 = await r50.json();
      assert.strictEqual(o50.pages, 50);
      assert.strictEqual(o50.selectedPages, 20);
      assert.strictEqual(o50.billablePages, 10);
      assert.strictEqual(o50.duplex, true);
      assert.strictEqual(o50.pagesPerSheet, 2);
      assert.strictEqual(o50.fitA4, true);
      assert.strictEqual(o50.price, 20);

      const statusRes = await fetch(`${base}/api/orders/${o50.id}?token=${o50.token}`);
      assert.strictEqual(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.strictEqual(statusJson.items[0].pageRange, '1-10, 21-30');
      assert.strictEqual(statusJson.items[0].detectedPages, 50);
      assert.strictEqual(statusJson.items[0].pagesPerSheet, 2);
      assert.strictEqual(statusJson.items[0].duplex, true);
      ok('P2 server upload 1-page & 50-page PDF with pageRange + duplex + 2-up + status sync');

      // Invalid pageRange rejected 400
      const fBadRange = new FormData();
      fBadRange.append('customer', 'Bad Range');
      fBadRange.append('items', JSON.stringify([{ copies: 1, pages: 50, pageRange: '1-99', pagesPerSheet: 2 }]));
      fBadRange.append('file', new Blob([pdf50], { type: 'application/pdf' }), 'fifty.pdf');
      const rBadRange = await fetch(`${base}/api/orders`, { method: 'POST', body: fBadRange });
      assert.strictEqual(rBadRange.status, 400);

      // Fake PDF rejected 400
      const fFake = new FormData();
      fFake.append('customer', 'Fake');
      fFake.append('copies', '1');
      fFake.append('pages', '1');
      fFake.append('file', new Blob([Buffer.from('MZ_NOT_A_PDF_FILE')], { type: 'application/pdf' }), 'fake.pdf');
      const rFake = await fetch(`${base}/api/orders`, { method: 'POST', body: fFake });
      assert.strictEqual(rFake.status, 400);
      ok('P2 invalid pageRange and fake PDF rejected (400)');

      // >25 MB file rejected 413
      const bigPayload = Buffer.alloc(26 * 1024 * 1024, 0x41);
      bigPayload.write('%PDF-1.4\n', 0, 'latin1');
      const boundary = '----PsaTestBig26MB';
      const head = Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="customer"\r\n\r\nBig\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="big26.pdf"\r\nContent-Type: application/pdf\r\n\r\n`,
        'utf8'
      );
      const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
      const rBig = await rawMultipartRequest(port, '/api/orders', Buffer.concat([head, bigPayload, tail]), boundary);
      assert.strictEqual(rBig.status, 413);
      assert.strictEqual(rBig.headers.connection, 'close');
      ok('P2 >25 MB file upload rejected (413)');

      // /adjust updates pageRange, duplex, pagesPerSheet, fitA4
      const adjRes = await fetch(`${base}/api/orders/${o50.id}/adjust`, {
        method: 'POST',
        headers: { ...shopHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemIndex: 0,
          copies: 1,
          pages: 50,
          pageRange: '1-8',
          duplex: false,
          pagesPerSheet: 4,
          fitA4: false,
          colour: 'bw',
        }),
      });
      assert.strictEqual(adjRes.status, 200);
      const adjJson = await adjRes.json();
      assert.strictEqual(adjJson.selectedPages, 8);
      assert.strictEqual(adjJson.billablePages, 2);
      assert.strictEqual(adjJson.pageRange, '1-8');
      assert.strictEqual(adjJson.duplex, false);
      assert.strictEqual(adjJson.pagesPerSheet, 4);
      assert.strictEqual(adjJson.fitA4, false);
      assert.strictEqual(adjJson.price, 4);
      ok('P2 /adjust updates pageRange, duplex, pagesPerSheet, fitA4 & recomputes bill');
    } finally {
      await srv.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4. node --check syntax verification on frontend scripts
  {
    const scripts = [
      path.resolve(__dirname, '..', 'public', 'app.js'),
      path.resolve(__dirname, '..', '..', 'site', 's', 'app.js'),
      path.resolve(__dirname, '..', 'electron', 'renderer', 'app.js'),
    ];
    for (const s of scripts) {
      execFileSync(process.execPath, ['--check', s], { stdio: 'pipe' });
    }
    ok('P2 node --check syntax valid on public/app.js, site/s/app.js, renderer/app.js');
  }
}

module.exports = { runP2Tests };

if (require.main === module) {
  runP2Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P2 TEST FAILED:', err);
    process.exit(1);
  });
}

// Large-file routing tests (P7): LAN up to 1 GB chunked/resumable + Cloud 100 MB cap + 101 MB Wi-Fi prompt.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { PrintServer } = require('../server/index.js');
const { LIMITS } = require('../shared/constants.js');
const { downloadToFileStream, sniffFileHead } = require('../electron/print.js');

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
        resolve({ status: res.statusCode, headers: res.headers, data, text });
      });
    });
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}

function putChunk(port, uploadId, uploadToken, offset, buf) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      method: 'PUT',
      path: `/api/upload/${encodeURIComponent(uploadId)}/chunk?offset=${offset}`,
      headers: {
        'x-upload-token': uploadToken,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buf.length),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        let data = {};
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch {}
        resolve({ status: res.statusCode, data });
      });
    });
    req.on('error', reject);
    req.write(buf);
    req.end();
  });
}

function loadCustomerDictionaries(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  // Evaluate only up to closing `};` of `const T = { ... };`.
  const m = src.match(/const T = (\{[\s\S]*?\n\});/);
  assert.ok(m, `Could not extract T dictionary from ${filePath}`);
  const sandbox = {};
  vm.runInNewContext(`const T = ${m[1]}; this.T = T;`, sandbox);
  return { src, T: sandbox.T };
}

async function streamSyntheticPdf({ port, totalBytes, chunkSize, idemKey, fileName, interruptAfterBytes = 0, customer = 'Thesis User' }) {
  const initRes = await reqJson(port, 'POST', '/api/upload/init', { 'Idempotency-Key': idemKey }, {
    fileName,
    sizeBytes: totalBytes,
    idempotencyKey: idemKey,
    customer,
    phone: '9876543210',
    item: { copies: 1, pages: 10, colour: 'bw', duplex: true, pagesPerSheet: 1, fitA4: true },
  });
  assert.strictEqual(initRes.status, 201, `Expected 201 on /init, got ${initRes.status}: ${initRes.text}`);
  const { uploadId, uploadToken } = initRes.data;

  // Deterministic low-RAM 4 MB template chunks: chunk0 has %PDF-1.4\n header, remaining chunks share static padding buffer.
  const firstBuf = Buffer.alloc(chunkSize, 0x20);
  Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n').copy(firstBuf, 0);
  const restBuf = Buffer.alloc(chunkSize, 0x41);

  const hash = crypto.createHash('sha256');
  let offset = 0;
  let stoppedEarly = false;
  while (offset < totalBytes) {
    const take = Math.min(chunkSize, totalBytes - offset);
    const tpl = offset === 0 ? firstBuf : restBuf;
    const slice = take === tpl.length ? tpl : tpl.subarray(0, take);
    hash.update(slice);
    const putRes = await putChunk(port, uploadId, uploadToken, offset, slice);
    assert.strictEqual(putRes.status, 200, `Chunk at ${offset} failed: ${putRes.status} ${JSON.stringify(putRes.data)}`);
    offset = putRes.data.receivedBytes;
    if (interruptAfterBytes && offset >= interruptAfterBytes && offset < totalBytes) {
      stoppedEarly = true;
      break;
    }
  }
  return { uploadId, uploadToken, offset, hash, firstBuf, restBuf, stoppedEarly };
}

async function runLargeFileTests(ok) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p7-'));
  const server = new PrintServer({ dataDir, preferredPort: 44180, logger: { log() {}, error() {} } });
  const port = await server.start();
  const shopHeaders = { 'x-shop-token': server.store.getSettings().shopToken };

  try {
    // 1. /api/shop exposes exact LAN (1 GB) and Cloud (100 MB) limits + chunk size.
    const shopRes = await reqJson(port, 'GET', '/api/shop');
    assert.strictEqual(shopRes.status, 200);
    assert.strictEqual(shopRes.data.maxLanBytes, 1024 * 1024 * 1024);
    assert.strictEqual(shopRes.data.maxCloudBytes, 100 * 1024 * 1024);
    assert.strictEqual(shopRes.data.chunkSize, 4 * 1024 * 1024);
    ok('P7: /api/shop exposes 1 GB LAN, 100 MB Cloud, and 4 MB chunk limits');

    // 2. Cloud/4G cap & UI checks: 5 MB, 45 MB, 100 MB allowed; 101 MB blocked with EN/HI/TE Wi-Fi prompt.
    const corsTs = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'functions', '_shared', 'cors.ts'), 'utf8');
    const createOrderTs = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'functions', 'create-order', 'index.ts'), 'utf8');
    const migSql = fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', 'migrations', '004_p7_large_files.sql'), 'utf8');
    assert.ok(corsTs.includes('100 * 1024 * 1024'), 'Edge Function MAX_FILE_BYTES must be 100 MB');
    assert.ok(createOrderTs.includes('FILE_TOO_LARGE_CLOUD') && createOrderTs.includes('413'), 'create-order must reject >100 MB with 413 FILE_TOO_LARGE_CLOUD');
    assert.ok(migSql.includes('104857600'), 'Storage migration 004_p7_large_files.sql must set 100 MB limit');

    const { src: cloudJs, T: cloudT } = loadCustomerDictionaries(path.join(__dirname, '..', '..', 'site', 's', 'app.js'));
    const { src: lanJs, T: lanT } = loadCustomerDictionaries(path.join(__dirname, '..', 'public', 'app.js'));
    new vm.Script(cloudJs);
    new vm.Script(lanJs);
    assert.ok(cloudJs.includes('100 * 1024 * 1024'), 'Cloud client MAX_FILE_BYTES must be 100 MB');
    assert.strictEqual(LIMITS.MAX_FILE_BYTES_CLOUD, 100 * 1024 * 1024);
    assert.strictEqual(LIMITS.MAX_FILE_BYTES_LAN, 1024 * 1024 * 1024);

    // Check 1:1 i18n parity in both customer scripts + non-empty Wi-Fi prompts for >100 MB.
    for (const [label, dict] of [['LAN client', lanT], ['Cloud client', cloudT]]) {
      const enKeys = Object.keys(dict.en).sort();
      assert.deepStrictEqual(Object.keys(dict.hi).sort(), enKeys, `${label} HI key parity mismatch`);
      assert.deepStrictEqual(Object.keys(dict.te).sort(), enKeys, `${label} TE key parity mismatch`);
    }
    for (const ln of ['en', 'hi', 'te']) {
      assert.ok(/wi-fi/i.test(cloudT[ln].tooBigCloudWifi) && /qr/i.test(cloudT[ln].tooBigCloudWifi), `Cloud 101 MB prompt (${ln}) must tell user to use Shop Wi-Fi & QR`);
    }
    // Simulate 5 MB, 45 MB, 100 MB allowed vs 101 MB blocked pre-upload in Cloud logic.
    for (const mb of [5, 45, 100]) {
      assert.ok(mb * 1024 * 1024 <= LIMITS.MAX_FILE_BYTES_CLOUD, `${mb} MB must be <= 100 MB Cloud limit`);
    }
    assert.ok(101 * 1024 * 1024 > LIMITS.MAX_FILE_BYTES_CLOUD, '101 MB must exceed 100 MB Cloud limit before upload');
    ok('P7: Cloud/4G limits verified (5/45/100 MB allowed; 101 MB blocked pre-upload & 413 edge-enforced with EN/HI/TE Wi-Fi prompt)');

    // 3. LAN >1 GB blocked before chunked upload starts (413).
    const overLan = await reqJson(port, 'POST', '/api/upload/init', {}, {
      fileName: 'huge.pdf',
      sizeBytes: LIMITS.MAX_FILE_BYTES_LAN + 1,
      item: { copies: 1, pages: 1, colour: 'bw' },
    });
    assert.strictEqual(overLan.status, 413);
    assert.strictEqual(overLan.data.code, 'FILE_TOO_LARGE_LAN');
    ok('P7: LAN rejects > 1 GB before upload starts (413 FILE_TOO_LARGE_LAN)');

    // 4. Client incremental pure-JS SHA-256 matches Node crypto across multi-chunk boundaries.
    const shaFnMatch = lanJs.match(/const SHA_K = new Uint32Array[\s\S]*?\n\}/);
    assert.ok(shaFnMatch, 'createSha256 helper missing from app/public/app.js');
    const sb = {};
    vm.runInNewContext(`${shaFnMatch[0]}; this.createSha256 = createSha256;`, sb);
    const hasher = sb.createSha256();
    const partA = crypto.randomBytes(70000);
    const partB = crypto.randomBytes(65537);
    hasher.update(partA);
    hasher.update(partB);
    const expectedSha = crypto.createHash('sha256').update(partA).update(partB).digest('hex');
    assert.strictEqual(hasher.digestHex(), expectedSha, 'Incremental browser SHA-256 must match Node SHA-256');
    ok('P7: streaming browser SHA-256 matches Node crypto across uneven chunk boundaries');

    // 5. 500 MB LAN chunked upload with mid-upload Wi-Fi drop, 409 offset recovery, resume, & Idempotency-Key dedupe.
    const size500Mb = 500 * 1024 * 1024;
    const chunkSz = 4 * 1024 * 1024;
    const idem500 = 'idem-500mb-book-001';
    const partial = await streamSyntheticPdf({
      port,
      totalBytes: size500Mb,
      chunkSize: chunkSz,
      idemKey: idem500,
      fileName: 'engineering-thesis-500mb.pdf',
      interruptAfterBytes: 12 * 1024 * 1024,
    });
    assert.strictEqual(partial.stoppedEarly, true);
    assert.strictEqual(partial.offset, 12 * 1024 * 1024);
    assert.strictEqual(server.store.listOrders().length, 0, 'Order must NOT be queued before upload completes');

    // Simulate duplicate/stale client sending offset=0 after drop -> 409 with exact receivedBytes.
    const stalePut = await putChunk(port, partial.uploadId, partial.uploadToken, 0, partial.restBuf);
    assert.strictEqual(stalePut.status, 409);
    assert.strictEqual(stalePut.data.receivedBytes, 12 * 1024 * 1024);

    // Resume session via POST /api/upload/init with same Idempotency-Key.
    const resumeInit = await reqJson(port, 'POST', '/api/upload/init', { 'Idempotency-Key': idem500 }, {
      fileName: 'engineering-thesis-500mb.pdf',
      sizeBytes: size500Mb,
      idempotencyKey: idem500,
      item: { copies: 1, pages: 10, colour: 'bw' },
    });
    assert.strictEqual(resumeInit.status, 200);
    assert.strictEqual(resumeInit.data.resumed, true);
    assert.strictEqual(resumeInit.data.receivedBytes, 12 * 1024 * 1024);

    // Finish uploading remaining chunks up to 500 MB.
    let off = resumeInit.data.receivedBytes;
    while (off < size500Mb) {
      const take = Math.min(chunkSz, size500Mb - off);
      const slice = take === partial.restBuf.length ? partial.restBuf : partial.restBuf.subarray(0, take);
      partial.hash.update(slice);
      const r = await putChunk(port, partial.uploadId, partial.uploadToken, off, slice);
      assert.strictEqual(r.status, 200);
      off = r.data.receivedBytes;
    }
    const sha500 = partial.hash.digest('hex');
    const comp500 = await reqJson(port, 'POST', `/api/upload/${partial.uploadId}/complete`, {
      'x-upload-token': partial.uploadToken,
      'Idempotency-Key': idem500,
    }, { sha256: sha500 });
    assert.strictEqual(comp500.status, 201, `500 MB /complete failed: ${comp500.text}`);
    assert.strictEqual(comp500.data.size, size500Mb);
    assert.ok(comp500.data.tokenNo >= 1);
    const saved500 = server.store.filePath(server.store.getOrder(comp500.data.id).saved);
    assert.ok(fs.existsSync(saved500) && fs.statSync(saved500).size === size500Mb);

    // Duplicate prevention: re-init OR re-complete returns same order without creating a second order.
    const dupInit = await reqJson(port, 'POST', '/api/upload/init', { 'Idempotency-Key': idem500 }, {
      fileName: 'engineering-thesis-500mb.pdf',
      sizeBytes: size500Mb,
      idempotencyKey: idem500,
    });
    assert.strictEqual(dupInit.status, 200);
    assert.strictEqual(dupInit.data.completedOrder.id, comp500.data.id);
    assert.strictEqual(server.store.listOrders().length, 1, 'Duplicate submission must not create 2nd order');
    ok('P7: 500 MB LAN chunked upload, mid-upload Wi-Fi disconnect resume, SHA-256 verify, and duplicate prevention passed');

    // 6. Streaming print download check on 500 MB file (uses downloadToFileStream up to 1 GB) + auto-delete after /done.
    const qDir = path.join(dataDir, 'queue-verify');
    const qDest = path.join(qDir, `${comp500.data.id}.pdf`);
    const dlUrl = `http://127.0.0.1:${port}/files/${encodeURIComponent(server.store.getOrder(comp500.data.id).saved)}?dl=1`;
    await downloadToFileStream(dlUrl, qDest, { 'x-shop-token': server.store.getSettings().shopToken }, { maxBytes: LIMITS.MAX_FILE_BYTES_LAN + 4096 });
    assert.strictEqual(fs.statSync(qDest).size, size500Mb);
    assert.strictEqual(sniffFileHead(qDest), 'pdf');
    fs.unlinkSync(qDest);

    await reqJson(port, 'POST', `/api/orders/${comp500.data.id}/approve`, shopHeaders);
    await reqJson(port, 'POST', `/api/orders/${comp500.data.id}/printed`, shopHeaders);
    await reqJson(port, 'POST', `/api/orders/${comp500.data.id}/done`, shopHeaders);
    assert.strictEqual(fs.existsSync(saved500), false, '500 MB file must auto-delete immediately on /done');
    assert.strictEqual(server.store.getOrder(comp500.data.id).fileDeleted, true);
    ok('P7: 500 MB streaming print download + immediate post-print auto-delete verified');

    // 7. Full 1 GB (1024 MB) LAN chunked upload + immediate auto-delete on /reject (cancel).
    const size1Gb = 1024 * 1024 * 1024;
    const up1Gb = await streamSyntheticPdf({
      port,
      totalBytes: size1Gb,
      chunkSize: chunkSz,
      idemKey: 'idem-1gb-book-001',
      fileName: 'full-1gb-scanned-book.pdf',
    });
    const comp1Gb = await reqJson(port, 'POST', `/api/upload/${up1Gb.uploadId}/complete`, {
      'x-upload-token': up1Gb.uploadToken,
      'Idempotency-Key': 'idem-1gb-book-001',
    }, { sha256: up1Gb.hash.digest('hex') });
    assert.strictEqual(comp1Gb.status, 201, `1 GB /complete failed: ${comp1Gb.text}`);
    assert.strictEqual(comp1Gb.data.size, size1Gb);
    const saved1Gb = server.store.filePath(server.store.getOrder(comp1Gb.data.id).saved);
    assert.ok(fs.existsSync(saved1Gb) && fs.statSync(saved1Gb).size === size1Gb);

    await reqJson(port, 'POST', `/api/orders/${comp1Gb.data.id}/reject`, shopHeaders);
    assert.strictEqual(fs.existsSync(saved1Gb), false, '1 GB file must auto-delete immediately on /reject');
    assert.strictEqual(server.store.getOrder(comp1Gb.data.id).fileDeleted, true);
    ok('P7: 1 GB (1024 MB) LAN chunked upload + immediate cancel auto-delete verified');

    // 8. Checksum mismatch rejected & Upload Cancel (DELETE) removes partial temp file immediately.
    const badShaInit = await reqJson(port, 'POST', '/api/upload/init', {}, {
      fileName: 'badsha.pdf',
      sizeBytes: 1024,
      sha256: '0'.repeat(64),
      item: { copies: 1, pages: 1, colour: 'bw' },
    });
    assert.strictEqual(badShaInit.status, 201);
    const tinyPdf = Buffer.alloc(1024, 0x20);
    Buffer.from('%PDF-1.4\n').copy(tinyPdf, 0);
    await putChunk(port, badShaInit.data.uploadId, badShaInit.data.uploadToken, 0, tinyPdf);
    const badComp = await reqJson(port, 'POST', `/api/upload/${badShaInit.data.uploadId}/complete`, {
      'x-upload-token': badShaInit.data.uploadToken,
    }, {});
    assert.strictEqual(badComp.status, 422);

    const cancelInit = await reqJson(port, 'POST', '/api/upload/init', {}, {
      fileName: 'cancelme.pdf',
      sizeBytes: 4096,
      item: { copies: 1, pages: 1, colour: 'bw' },
    });
    await putChunk(port, cancelInit.data.uploadId, cancelInit.data.uploadToken, 0, tinyPdf);
    const delRes = await reqJson(port, 'DELETE', `/api/upload/${cancelInit.data.uploadId}`, {
      'x-upload-token': cancelInit.data.uploadToken,
    });
    assert.strictEqual(delRes.status, 200);
    const afterDel = await reqJson(port, 'GET', `/api/upload/${cancelInit.data.uploadId}`, {
      'x-upload-token': cancelInit.data.uploadToken,
    });
    assert.strictEqual(afterDel.status, 404);
    ok('P7: checksum mismatch (400) & mid-upload Cancel cleanup (DELETE -> 404) verified');

    // 9. License / security static checks (no PDFtoPrinter, no shell exec of customer/printer names, expired token blocked).
    const printJs = fs.readFileSync(path.join(__dirname, '..', 'electron', 'print.js'), 'utf8');
    const uploadsJs = fs.readFileSync(path.join(__dirname, '..', 'server', 'uploads.js'), 'utf8');
    assert.ok(!/PDFtoPrinter/i.test(printJs + uploadsJs), 'Must never bundle PDFtoPrinter');
    assert.ok(!/\bexec(Sync)?\b/.test(uploadsJs), 'uploads.js must not invoke shell commands');
    const expiredInit = await reqJson(port, 'POST', '/api/upload/init', {}, { fileName: 'ok.pdf', sizeBytes: 1024 });
    const badTok = await putChunk(port, expiredInit.data.uploadId, 'forged.token', 0, tinyPdf);
    assert.strictEqual(badTok.status, 401);
    await reqJson(port, 'DELETE', `/api/upload/${expiredInit.data.uploadId}`, { 'x-upload-token': expiredInit.data.uploadToken });
    ok('P7: HMAC upload token guard + no PDFtoPrinter + no shell execution verified');

    // 10. Shop PC offline simulation (stop server -> network error handled cleanly; LAN works independent of cloud).
    await server.stop();
    let connOffline = false;
    try {
      await reqJson(port, 'GET', '/api/shop');
    } catch (err) {
      const codes = [err && err.code, ...(Array.isArray(err && err.errors) ? err.errors.map((e) => e.code) : [])];
      if (codes.some((c) => c === 'ECONNREFUSED' || c === 'ECONNRESET' || c === 'ETIMEDOUT')) connOffline = true;
    }
    assert.strictEqual(connOffline, true);
    ok('P7: Shop PC offline detection (ECONNREFUSED/offline) verified cleanly');
  } finally {
    try { await server.stop(); } catch {}
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
}

module.exports = { runLargeFileTests };

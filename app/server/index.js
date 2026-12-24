// PrintSmart Arena local server: customer upload page + order API + file store.
// Runs standalone (`npm start`) or embedded in the Electron main process.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QR = require('qrcode');

const { Store } = require('./store');
const { KhataStore } = require('./khata');
const { parseMultipart } = require('./multipart');
const { RateLimiter, safeResolve, safeEqual, sniffFileType, extMatchesType, isValidUpiId } = require('./security');
const { calculatePrice, splitColourPages } = require('./pricing');
const { ChunkUploadManager } = require('./uploads');
const { CounterRegistry } = require('./dispatch');
const { ORDER_STATUS, MULTI_COUNTER, LIMITS, ALLOWED_EXT, DEFAULT_PORT, PORT_RANGE, PAGES_PER_SHEET_OPTIONS, PAYMENT_MODES } = require('../shared/constants');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function lanAddress() {
  const candidates = [];
  const virtualRe = /vethernet|wsl|virtualbox|vbox|vmware|docker|hyper-v|loopback|bluetooth|tailscale|zerotier|npcap|tap|tun/i;
  const wifiRe = /wi-?fi|wlan|wireless/i;
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    const isVirtual = virtualRe.test(name);
    const isWifi = wifiRe.test(name);
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        const ipScore = net.address.startsWith('192.168.') ? 3 : net.address.startsWith('10.') ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(net.address) ? 1 : 0;
        const ifaceScore = isVirtual ? -10 : isWifi ? 5 : 2;
        candidates.push({ address: net.address, score: ifaceScore * 10 + ipScore });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || '127.0.0.1';
}

function sanitizeText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

function parseBool(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === 'off') return false;
  return fallback;
}

function parsePagesPerSheet(value, fallback = 1) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || !PAGES_PER_SHEET_OPTIONS.includes(n)) {
    throw new Error('Pages per sheet must be 1, 2, or 4');
  }
  return n;
}

function parseDetectedPages(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1 || n > LIMITS.MAX_PAGES) return fallback;
  return n;
}

function summarizeOrderItems(items) {
  const first = items[0];
  const allSameColour = items.every((it) => it.colour === first.colour);
  const totalPrice = Math.round(items.reduce((s, it) => s + it.price, 0) * 100) / 100;
  return {
    copies: items.length === 1 ? first.copies : 1,
    pages: items.length === 1 ? first.pages : items.reduce((s, it) => s + it.copies * it.pages, 0),
    selectedPages: items.length === 1 ? first.selectedPages : items.reduce((s, it) => s + it.copies * (it.selectedPages || it.pages), 0),
    billablePages: items.length === 1 ? first.billablePages : items.reduce((s, it) => s + it.copies * (it.billablePages || it.pages), 0),
    pageRange: items.length === 1 ? (first.pageRange || '') : '',
    duplex: items.length === 1 ? !!first.duplex : items.some((it) => it.duplex),
    pagesPerSheet: items.length === 1 ? (first.pagesPerSheet || 1) : 1,
    fitA4: items.length === 1 ? (first.fitA4 !== false) : items.every((it) => it.fitA4 !== false),
    colour: allSameColour ? first.colour : 'Mixed',
    rate: items.length === 1 ? first.rate : 0,
    price: totalPrice,
  };
}

const PRINT_RENDERER_HTML = `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Print Renderer</title>
  <style>
    @page { size: A4 portrait; margin: 4mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .sheet {
      width: 200mm;
      height: 286mm;
      display: grid;
      gap: 3mm;
      align-items: center;
      justify-items: center;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .sheet.pps-1 { grid-template-columns: 1fr; grid-template-rows: 1fr; }
    .sheet.pps-2 { grid-template-columns: 1fr; grid-template-rows: 1fr 1fr; }
    .sheet.pps-4 { grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; }
    .cell {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .cell canvas {
      max-width: 100%;
      max-height: 100%;
      width: auto;
      height: auto;
      display: block;
    }
    body[data-fit="0"] .sheet.pps-1 .cell canvas {
      max-width: none;
      max-height: none;
    }
  </style>
</head>
<body>
  <div id="sheets"></div>
  <script type="module" src="/__print-renderer.js"></script>
</body>
</html>`;

const PRINT_RENDERER_JS = `import * as pdfjsLib from '/vendor/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';

window.renderPdfSheets = async function renderPdfSheets({ b64, pageNumbers, pagesPerSheet = 1, fitA4 = true }) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pps = [1, 2, 4].includes(Number(pagesPerSheet)) ? Number(pagesPerSheet) : 1;
  const targets = Array.isArray(pageNumbers) && pageNumbers.length
    ? pageNumbers.filter((n) => Number.isInteger(n) && n >= 1 && n <= pdf.numPages)
    : Array.from({ length: pdf.numPages }, (_, i) => i + 1);
  if (!targets.length) throw new Error('No valid PDF pages selected');

  const container = document.getElementById('sheets');
  container.innerHTML = '';
  document.body.dataset.fit = fitA4 !== false ? '1' : '0';

  const targetW = pps === 1 ? 1650 : pps === 2 ? 1200 : 860;
  let sheetCount = 0;
  for (let i = 0; i < targets.length; i += pps) {
    const chunk = targets.slice(i, i + pps);
    const sheet = document.createElement('section');
    sheet.className = 'sheet pps-' + pps;
    for (const pageNo of chunk) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const page = await pdf.getPage(pageNo);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.max(1.2, Math.min(3.0, targetW / Math.max(1, baseVp.width)));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      cell.appendChild(canvas);
      sheet.appendChild(cell);
    }
    container.appendChild(sheet);
    sheetCount += 1;
  }
  return { ok: true, numPages: pdf.numPages, renderedPages: targets.length, sheets: sheetCount };
};
window.__PRINT_RENDERER_LOADED__ = true;
`;

class PrintServer {
  constructor({ dataDir, publicDir, preferredPort = DEFAULT_PORT, isAllowed = null, getLicenseStatus = null, onOrdersChanged = null, logger = console } = {}) {
    this.logger = logger;
    this.store = new Store(dataDir);
    this.khata = new KhataStore(dataDir);
    this.counters = new CounterRegistry({ store: this.store });
    this.chunkUploads = new ChunkUploadManager({
      uploadsDir: this.store.uploadsDir,
      secretSeed: this.store.getSettings().shopToken,
    });
    this.publicDir = publicDir;
    this.preferredPort = preferredPort;
    this.port = 0;
    this.limiter = new RateLimiter();
    this.startedAt = Date.now();
    this._orderIdempotency = new Map();
    this._isAllowed = typeof isAllowed === 'function' ? isAllowed : () => this.store.trialStatus().active;
    this._getLicenseStatus = typeof getLicenseStatus === 'function' ? getLicenseStatus : null;
    this._onOrdersChanged = typeof onOrdersChanged === 'function' ? onOrdersChanged : null;
    this._sweeper = null;
    this._peerSweeper = null;
    this.server = http.createServer((req, res) => this._handle(req, res).catch((err) => {
      if (err && err.statusCode === 413) {
        return this._reject413(req, res, err.message || 'Payload too large');
      }
      this.logger.error?.('[server] unhandled', err);
      try {
        this._json(res, 500, { error: 'Something went wrong. Please try again.' });
      } catch {
        /* response already sent */
      }
    }));
  }

  // ---------- lifecycle ----------

  async start() {
    const host = '0.0.0.0';
    for (let p = this.preferredPort; p < this.preferredPort + PORT_RANGE; p += 1) {
      try {
        await new Promise((resolve, reject) => {
          const onError = (err) => {
            this.server.removeListener('listening', onListening);
            reject(err);
          };
          const onListening = () => {
            this.server.removeListener('error', onError);
            resolve();
          };
          this.server.once('error', onError);
          this.server.once('listening', onListening);
          this.server.listen(p, host);
        });
        this.port = p;
        break;
      } catch (err) {
        if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') throw err;
      }
    }
    if (!this.port) throw new Error('No free port between ' + this.preferredPort + ' and ' + (this.preferredPort + PORT_RANGE - 1));
    this.store.sweepFiles();
    this.chunkUploads.sweepExpired();
    this._sweeper = setInterval(() => {
      this.store.sweepFiles();
      this.chunkUploads.sweepExpired();
    }, 10 * 60 * 1000);
    this._sweeper.unref?.();
    this._peerSweeper = setInterval(() => {
      this.sweepDeadPeers();
    }, MULTI_COUNTER.HEARTBEAT_INTERVAL_MS);
    this._peerSweeper.unref?.();
    this.logger.log?.(`[server] listening on http://0.0.0.0:${this.port}`);
    return this.port;
  }

  async stop() {
    if (this._sweeper) clearInterval(this._sweeper);
    if (this._peerSweeper) clearInterval(this._peerSweeper);
    const closed = new Promise((resolve) => this.server.close(() => resolve()));
    this.server.closeAllConnections?.();
    await closed;
  }

  sweepDeadPeers(now = Date.now()) {
    if (this.store.getSettings().counterRole === 'secondary') return [];
    const dead = this.counters.sweepPeerHeartbeats(now);
    const recovered = [];
    for (const peer of dead) {
      if (peer.deviceId) {
        recovered.push(...this.store.recoverDeadHolderOrders(peer.deviceId, now));
      }
      if (peer.counterId) {
        recovered.push(...this.store.recoverDeadHolderOrders(peer.counterId, now));
      }
    }
    if (recovered.length && this._onOrdersChanged) {
      try {
        this._onOrdersChanged(recovered);
      } catch {}
    }
    return recovered;
  }

  baseUrl() {
    const configured = String(this.store.getSettings().publicBaseUrl || '').trim().replace(/\/+$/, '');
    if (configured) return configured;
    return `http://${lanAddress()}:${this.port}`;
  }

  // ---------- helpers ----------

  _securityHeaders(res, isHtml) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    if (isHtml) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
      );
    }
  }

  _cors(req, res) {
    const origin = req.headers.origin;
    if (!origin) return;
    const host = req.headers.host;
    const validHost = typeof host === 'string' && /^[a-zA-Z0-9.\-:]+$/.test(host);
    const allowed = (validHost && origin === `http://${host}`) || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Shop-Token, X-Counter-Token, X-Device-Id, X-Upload-Token, Idempotency-Key');
      res.setHeader('Access-Control-Max-Age', '600');
    }
  }

  _json(res, status, obj) {
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  }

  _reject413(req, res, message = 'Payload too large') {
    if (!res.headersSent) {
      res.writeHead(413, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Connection': 'close',
      });
      res.end(JSON.stringify({ error: message }), () => req.destroy());
    } else {
      req.destroy();
    }
  }

  _readBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let done = false;
      req.on('data', (chunk) => {
        if (done) return;
        size += chunk.length;
        if (size > maxBytes) {
          done = true;
          req.pause();
          reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (!done) {
          done = true;
          resolve(Buffer.concat(chunks));
        }
      });
      req.on('error', (err) => {
        if (!done) {
          done = true;
          reject(err);
        }
      });
    });
  }

  _authed(req) {
    const token = req.headers['x-shop-token'] || '';
    return safeEqual(token, this.store.getSettings().shopToken);
  }

  _requireShop(req, res) {
    if (this._authed(req)) return true;
    this._json(res, 401, { error: 'Not allowed. Open the shop app and try again.' });
    return false;
  }

  _checkCounterAuth(req, { deviceId = '' } = {}) {
    const rawTok = req.headers['x-counter-token'];
    if (rawTok === undefined || rawTok === null || String(rawTok).trim() === '') {
      return { present: false, ok: false };
    }
    const reqDev = String(deviceId || req.headers['x-device-id'] || '').trim();
    const verified = this.counters.verifyCounterToken(String(rawTok), reqDev);
    return { present: true, ...verified };
  }

  _requireCounterOrShop(req, res, { deviceId = '' } = {}) {
    if (this._authed(req)) return { ok: true, mode: 'shop' };
    const check = this._checkCounterAuth(req, { deviceId });
    if (check.present && check.ok) {
      return { ok: true, mode: 'counter', counter: check.counter };
    }
    if (check.present && check.code === 'COUNTER_REVOKED') {
      this._json(res, 401, { error: 'Device revoked or unauthorized', code: 'COUNTER_REVOKED' });
      return null;
    }
    this._json(res, 401, { error: 'Counter authorization required', code: 'COUNTER_UNAUTHORIZED' });
    return null;
  }

  _clientIp(req) {
    return (req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
  }

  _rateLimit(req, res, key, max, windowMs) {
    const bucket = this.limiter.hit(`${key}:${this._clientIp(req)}`, max, windowMs);
    if (!bucket.allowed) {
      res.setHeader('Retry-After', String(bucket.retryAfterSec));
      this._json(res, 429, { error: 'Bahut zyada requests. Thoda ruk kar try karo.' });
      return false;
    }
    return true;
  }

  async _serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? '/index.html' : pathname;
    const file = safeResolve(this.publicDir, rel);
    if (!file) return this._json(res, 403, { error: 'Forbidden' });
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      return this._json(res, 404, { error: 'Not found' });
    }
    if (!stat.isFile()) return this._json(res, 404, { error: 'Not found' });
    const ext = path.extname(file).toLowerCase();
    const isHtml = ext === '.html';
    this._securityHeaders(res, isHtml);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': isHtml ? 'no-store' : 'public, max-age=300',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }

  // ---------- request router ----------

  async _handle(req, res) {
    this._cors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;

    if (p === '/api/health') {
      return this._json(res, 200, { ok: true, version: 1, uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000) });
    }
    if (p === '/api/shop') {
      return this._json(res, 200, {
        ...this.store.getPublicShop(),
        maxLanBytes: LIMITS.MAX_FILE_BYTES_LAN,
        maxCloudBytes: LIMITS.MAX_FILE_BYTES_CLOUD,
        chunkSize: LIMITS.CHUNK_SIZE_BYTES,
      });
    }
    if (p === '/display' && (req.method === 'GET' || req.method === 'HEAD')) {
      return this._serveStatic(req, res, '/display.html');
    }
    if (p === '/display.js' && (req.method === 'GET' || req.method === 'HEAD')) {
      return this._serveStatic(req, res, '/display.js');
    }
    if (p === '/api/display' && req.method === 'GET') {
      if (!this._rateLimit(req, res, 'display', 240, 60 * 1000)) return;
      return this._json(res, 200, await this._buildDisplayPayload());
    }
    if (p === '/api/qr') {
      if (!this._rateLimit(req, res, 'qr', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const target = `${this.baseUrl()}/?shop=${encodeURIComponent(this.store.getSettings().shopId)}`;
      const png = await QR.toBuffer(target, { width: 480, margin: 2, errorCorrectionLevel: 'H' });
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      return res.end(png);
    }
    if (p === '/api/baseurl') {
      if (!this._requireShop(req, res)) return;
      return this._json(res, 200, { baseUrl: this.baseUrl(), lan: lanAddress(), port: this.port });
    }

    if (p === '/api/settings') {
      if (!this._requireShop(req, res)) return;
      if (req.method === 'GET') {
        return this._json(res, 200, this.store.getSafeSettings());
      }
      if (req.method === 'PUT') {
        const body = await this._readBody(req, 16 * 1024);
        let patch;
        try {
          patch = JSON.parse(body.toString('utf8') || '{}');
        } catch {
          return this._json(res, 400, { error: 'Invalid settings' });
        }
        if (patch.upiId !== undefined) {
          const v = String(patch.upiId || '').trim();
          if (v && !isValidUpiId(v)) {
            return this._json(res, 400, { error: 'Invalid UPI ID (example: name@okaxis)' });
          }
        }
        this.store.updateSettings(patch);
        return this._json(res, 200, this.store.getSafeSettings());
      }
      return this._json(res, 405, { error: 'Method not allowed' });
    }

    if (p === '/api/license') {
      if (!this._requireShop(req, res)) return;
      const payload = { trial: this.store.trialStatus(), pin: this.store.pinStatus() };
      if (this._getLicenseStatus) payload.license = this._getLicenseStatus();
      return this._json(res, 200, payload);
    }

    if (p === '/api/reports' && req.method === 'GET') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._json(res, 200, this._buildReports(url.searchParams.get('range') || 'today'));
    }

    if (p === '/api/khata' && req.method === 'GET') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._json(res, 200, this.khata.list(url.searchParams.get('q') || ''));
    }

    if (p === '/api/khata' && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._khataUpsert(req, res);
    }

    const khataCharge = /^\/api\/khata\/([a-zA-Z0-9_-]{1,40})\/charge$/.exec(p);
    if (khataCharge && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._khataCharge(req, res, khataCharge[1]);
    }

    const khataSettle = /^\/api\/khata\/([a-zA-Z0-9_-]{1,40})\/settle$/.exec(p);
    if (khataSettle && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._khataSettle(req, res, khataSettle[1]);
    }

    const khataDelete = /^\/api\/khata\/([a-zA-Z0-9_-]{1,40})$/.exec(p);
    if (khataDelete && req.method === 'DELETE') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const removed = this.khata.remove(khataDelete[1]);
      if (!removed) return this._json(res, 404, { error: 'Customer not found' });
      return this._json(res, 200, { ok: true, id: khataDelete[1] });
    }

    if (p === '/api/counters' && req.method === 'GET') {
      if (!this._requireCounterOrShop(req, res)) return;
      return this._json(res, 200, { counters: this.counters.listCounters() });
    }
    if (p === '/api/counters/pair-code' && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._counterPairCode(req, res);
    }
    if (p === '/api/counters/pair' && req.method === 'POST') {
      if (!this._rateLimit(req, res, 'pair', 10, 60 * 1000)) return;
      return this._counterPair(req, res);
    }
    if (p === '/api/counters/paired' && req.method === 'GET') {
      if (!this._requireShop(req, res)) return;
      return this._json(res, 200, { paired: this.counters.listPairedDevices() });
    }
    if (p === '/api/counters/revoke' && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._counterRevoke(req, res);
    }
    if (p === '/api/counters/health' && req.method === 'GET') {
      if (!this._requireShop(req, res)) return;
      return this._counterHealth(req, res);
    }
    if (p === '/api/counters/takeover' && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._counterTakeover(req, res);
    }
    if (p === '/api/counters/unpair' && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._counterUnpair(req, res);
    }
    if (p === '/api/counters/heartbeat' && req.method === 'POST') {
      const auth = this._requireCounterOrShop(req, res);
      if (!auth) return;
      return this._counterHeartbeat(req, res, auth);
    }

    if (p === '/api/orders' && req.method === 'GET') {
      if (!this._requireCounterOrShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const orders = this.store.listOrders().map(({ token, ...o }) => o);
      return this._json(res, 200, orders);
    }

    if (p === '/api/upload/init' && req.method === 'POST') {
      if (!this._rateLimit(req, res, 'upload-min', LIMITS.RATE_UPLOAD_PER_MIN, 60 * 1000)) return;
      if (!this._rateLimit(req, res, 'upload-hour', LIMITS.RATE_UPLOAD_PER_HOUR, 60 * 60 * 1000)) return;
      return this._chunkInit(req, res);
    }

    const chunkGet = /^\/api\/upload\/([a-f0-9]{16,32})$/.exec(p);
    if (chunkGet && req.method === 'GET') {
      return this._chunkStatus(req, res, chunkGet[1]);
    }
    if (chunkGet && req.method === 'DELETE') {
      return this._chunkCancel(req, res, chunkGet[1]);
    }

    const chunkPut = /^\/api\/upload\/([a-f0-9]{16,32})\/chunk$/.exec(p);
    if (chunkPut && req.method === 'PUT') {
      return this._chunkPut(req, res, chunkPut[1], url);
    }

    const chunkDone = /^\/api\/upload\/([a-f0-9]{16,32})\/complete$/.exec(p);
    if (chunkDone && req.method === 'POST') {
      return this._chunkComplete(req, res, chunkDone[1]);
    }

    if (p === '/api/orders' && req.method === 'POST') {
      if (!this._rateLimit(req, res, 'upload-min', LIMITS.RATE_UPLOAD_PER_MIN, 60 * 1000)) return;
      if (!this._rateLimit(req, res, 'upload-hour', LIMITS.RATE_UPLOAD_PER_HOUR, 60 * 60 * 1000)) return;
      return this._createOrder(req, res);
    }

    const orderClaim = /^\/api\/orders\/([a-f0-9]{16})\/claim$/.exec(p);
    if (orderClaim && req.method === 'POST') {
      const auth = this._requireCounterOrShop(req, res);
      if (!auth) return;
      return this._claimOrder(req, res, orderClaim[1], auth);
    }

    const orderNeedsReview = /^\/api\/orders\/([a-f0-9]{16})\/needs-review$/.exec(p);
    if (orderNeedsReview && req.method === 'POST') {
      const auth = this._requireCounterOrShop(req, res);
      if (!auth) return;
      return this._markNeedsReview(req, res, orderNeedsReview[1], auth);
    }

    const orderAction = /^\/api\/orders\/([a-f0-9]{16})\/(approve|reject|done|printed|failed)$/.exec(p);
    if (orderAction && req.method === 'POST') {
      const act = orderAction[2];
      let auth = { ok: true, mode: 'shop' };
      if (act === 'printed' || act === 'failed') {
        auth = this._requireCounterOrShop(req, res);
        if (!auth) return;
      } else {
        if (!this._requireShop(req, res)) return;
      }
      return this._orderAction(req, res, orderAction[1], act, auth);
    }

    const orderAdjust = /^\/api\/orders\/([a-f0-9]{16})\/adjust$/.exec(p);
    if (orderAdjust && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._adjustOrder(req, res, orderAdjust[1]);
    }

    const orderPayment = /^\/api\/orders\/([a-f0-9]{16})\/payment$/.exec(p);
    if (orderPayment && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._setOrderPayment(req, res, orderPayment[1]);
    }

    const orderAssign = /^\/api\/orders\/([a-f0-9]{16})\/assign$/.exec(p);
    if (orderAssign && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._assignOrderCounter(req, res, orderAssign[1]);
    }

    const orderRefund = /^\/api\/orders\/([a-f0-9]{16})\/refund$/.exec(p);
    if (orderRefund && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._recordRefund(req, res, orderRefund[1]);
    }

    const orderReprint = /^\/api\/orders\/([a-f0-9]{16})\/reprint-record$/.exec(p);
    if (orderReprint && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const updated = this.store.recordReprint(orderReprint[1]);
      if (!updated) return this._json(res, 404, { error: 'Order not found' });
      const { token, ...safe } = updated;
      return this._json(res, 200, safe);
    }

    const itemPrinted = /^\/api\/orders\/([a-f0-9]{16})\/item-printed$/.exec(p);
    if (itemPrinted && req.method === 'POST') {
      const auth = this._requireCounterOrShop(req, res);
      if (!auth) return;
      return this._markItemPrinted(req, res, itemPrinted[1], auth);
    }

    const orderGet = /^\/api\/orders\/([a-f0-9]{16})$/.exec(p);
    if (orderGet && req.method === 'GET') {
      if (!this._rateLimit(req, res, 'order-get', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const isShop = this._authed(req);
      const counterAuth = !isShop ? this._checkCounterAuth(req) : null;
      if (counterAuth?.present && !counterAuth.ok) {
        const msg = counterAuth.code === 'COUNTER_REVOKED' ? 'Device revoked or unauthorized' : 'Counter authorization required';
        return this._json(res, 401, { error: msg, code: counterAuth.code });
      }
      const isCounter = !!(counterAuth?.present && counterAuth.ok);
      const token = url.searchParams.get('token') || '';
      const order = this.store.getOrder(orderGet[1]);
      const isOwner = !!(order && safeEqual(token, order.token));
      if (!order || (!isShop && !isCounter && !isOwner)) return this._json(res, 404, { error: 'Order not found' });
      return this._json(res, 200, {
        id: order.id,
        tokenNo: order.tokenNo,
        status: order.status,
        price: order.price,
        rate: order.rate,
        copies: order.copies,
        pages: order.pages,
        selectedPages: order.selectedPages || order.pages,
        billablePages: order.billablePages || order.pages,
        pageRange: order.pageRange || '',
        duplex: !!order.duplex,
        pagesPerSheet: order.pagesPerSheet || 1,
        fitA4: order.fitA4 !== false,
        colour: order.colour,
        fileCount: order.fileCount || 1,
        file: order.file,
        items: Array.isArray(order.items)
          ? order.items.map((it) => ({
              file: it.file,
              copies: it.copies,
              pages: it.pages,
              selectedPages: it.selectedPages || it.pages,
              billablePages: it.billablePages || it.pages,
              pageRange: it.pageRange || '',
              duplex: !!it.duplex,
              pagesPerSheet: it.pagesPerSheet || 1,
              fitA4: it.fitA4 !== false,
              photoEnhance: !!it.photoEnhance,
              detectedPages: it.detectedPages ?? null,
              colour: it.colour,
              rate: it.rate,
              price: it.price,
              printed: !!it.printed,
            }))
          : undefined,
        shopName: order.shopName,
        assignedCounterId: order.assignedCounterId || '',
        assignedCounterName: order.assignedCounterName || '',
        assignedPrinterLabel: order.assignedPrinterLabel || '',
        needsReviewAt: order.needsReviewAt || '',
        needsReviewReason: order.needsReviewReason || '',
        created: order.created,
        finishedAt: order.finishedAt || '',
        fileDeleted: !!order.fileDeleted,
        expiresAt: new Date((Date.parse(order.created || '') || Date.now()) + LIMITS.FILE_MAX_AGE_MS).toISOString(),
        deleteAfterPrintAt: order.finishedAt
          ? new Date((Date.parse(order.finishedAt) || Date.now()) + LIMITS.FILE_TTL_AFTER_PRINT_MS).toISOString()
          : '',
      });
    }

    if (p === '/__print-renderer.html' && req.method === 'GET') {
      const ip = this._clientIp(req);
      if (ip !== '127.0.0.1' && ip !== '::1') return this._json(res, 403, { error: 'Forbidden' });
      const tok = url.searchParams.get('token') || req.headers['x-shop-token'] || '';
      if (!safeEqual(tok, this.store.getSettings().shopToken)) return this._json(res, 401, { error: 'Not allowed' });
      this._securityHeaders(res, true);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(PRINT_RENDERER_HTML);
    }

    if (p === '/__print-renderer.js' && req.method === 'GET') {
      const ip = this._clientIp(req);
      if (ip !== '127.0.0.1' && ip !== '::1') return this._json(res, 403, { error: 'Forbidden' });
      this._securityHeaders(res, false);
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(PRINT_RENDERER_JS);
    }

    if (p.startsWith('/files/')) {
      if (!this._rateLimit(req, res, 'files', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      return this._serveFile(req, res, p.slice('/files/'.length), url);
    }

    if (req.method === 'GET' || req.method === 'HEAD') return this._serveStatic(req, res, p);
    return this._json(res, 404, { error: 'Not found' });
  }

  _serializeCreatedOrder(order, token) {
    return {
      id: order.id,
      token,
      tokenNo: order.tokenNo,
      price: order.price,
      rate: order.rate,
      copies: order.copies,
      pages: order.pages,
      selectedPages: order.selectedPages,
      billablePages: order.billablePages,
      pageRange: order.pageRange,
      duplex: order.duplex,
      pagesPerSheet: order.pagesPerSheet,
      fitA4: order.fitA4,
      colour: order.colour,
      paymentMethod: order.paymentMethod,
      fileCount: order.fileCount,
      file: order.file,
      items: (order.items || []).map((it) => ({
        file: it.file,
        copies: it.copies,
        pages: it.pages,
        selectedPages: it.selectedPages,
        billablePages: it.billablePages,
        pageRange: it.pageRange,
        duplex: it.duplex,
        pagesPerSheet: it.pagesPerSheet,
        fitA4: it.fitA4,
        photoEnhance: !!it.photoEnhance,
        detectedPages: it.detectedPages,
        colour: it.colour,
        rate: it.rate,
        price: it.price,
        assignedCounterId: it.assignedCounterId || '',
        assignedCounterName: it.assignedCounterName || '',
        assignedPrinterLabel: it.assignedPrinterLabel || '',
      })),
      status: order.status,
      shopName: order.shopName,
      assignedCounterId: order.assignedCounterId || '',
      assignedCounterName: order.assignedCounterName || '',
      assignedPrinterLabel: order.assignedPrinterLabel || '',
      expiresAt: order.expiresAt || '',
      deleteAfterPrintAt: order.deleteAfterPrintAt || '',
      fileDeleted: !!order.fileDeleted,
    };
  }

  async _createOrder(req, res) {
    if (!this._isAllowed()) {
      return this._json(res, 402, {
        error: 'Plan khatam hai. Settings -> Plan se activate karo.',
        code: 'TRIAL_EXPIRED',
      });
    }
    const idempKey = String(req.headers['idempotency-key'] || '').trim();
    if (idempKey && idempKey.length >= 8 && idempKey.length <= 120) {
      const cached = this._orderIdempotency.get(idempKey);
      if (cached && (Date.now() - cached.at) < 24 * 60 * 60 * 1000) {
        const existing = this.store.getOrder(cached.id);
        if (existing) {
          return this._json(res, 200, this._serializeCreatedOrder(existing, cached.token));
        }
      }
    }
    const ct = req.headers['content-type'] || '';
    if (!ct.toLowerCase().startsWith('multipart/form-data')) {
      return this._json(res, 415, { error: 'File upload expected' });
    }
    let buf;
    try {
      buf = await this._readBody(req, LIMITS.MAX_MULTIPART_BYTES);
    } catch (err) {
      if (err.statusCode === 413) {
        return this._reject413(req, res, 'File is too big (max 25 MB)');
      }
      return this._json(res, err.statusCode || 400, { error: 'File is too big (max 25 MB)' });
    }
    const { fields, files, error } = parseMultipart(buf, ct);
    if (error) return this._json(res, 400, { error });
    if (!files.length) return this._json(res, 400, { error: 'Please choose a file' });

    let itemConfigs = [];
    if (fields.items) {
      try {
        const parsed = JSON.parse(fields.items);
        if (Array.isArray(parsed)) itemConfigs = parsed;
      } catch {
        return this._json(res, 400, { error: 'Invalid item settings' });
      }
    }

    const validated = [];
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      if (!f || !f.data.length) return this._json(res, 400, { error: 'Please choose a file' });
      if (f.data.length > LIMITS.MAX_FILE_BYTES) return this._reject413(req, res, 'File is too big (max 25 MB per file)');
      const rawFileName = String(f.name || '').split(/[/\\]/).pop() || '';
      const ext = path.extname(rawFileName).toLowerCase();
      if (!ALLOWED_EXT.includes(ext)) {
        return this._json(res, 400, { error: 'Only PDF, PPT, PPTX, DOC, DOCX or image files are allowed' });
      }
      const sniffed = sniffFileType(f.data);
      if (!extMatchesType(ext, sniffed)) {
        return this._json(res, 400, { error: 'This file looks broken or is not a valid document/image' });
      }
      validated.push({ f, rawFileName, ext, sniffed, cfg: itemConfigs[i] || {} });
    }

    const shop = this.store.getSettings();
    const planned = [];
    for (let i = 0; i < validated.length; i += 1) {
      const entry = validated[i];
      const { cfg } = entry;
      const colourRaw = String(cfg.colour !== undefined ? cfg.colour : fields.colour || '').toLowerCase();
      const isColour = colourRaw === 'colour' || colourRaw === 'color';
      let pagesPerSheet;
      let price;
      try {
        pagesPerSheet = parsePagesPerSheet(cfg.pagesPerSheet !== undefined ? cfg.pagesPerSheet : fields.pagesPerSheet, 1);
        const duplex = parseBool(cfg.duplex !== undefined ? cfg.duplex : fields.duplex, false);
        const pageRange = cfg.pageRange !== undefined ? cfg.pageRange : (fields.pageRange || '');
        price = calculatePrice({
          copies: cfg.copies !== undefined ? cfg.copies : fields.copies,
          pages: cfg.pages !== undefined ? cfg.pages : fields.pages,
          pageRange,
          pagesPerSheet,
          duplex,
          colour: isColour,
          bwRate: shop.bwRate,
          colourRate: shop.colourRate,
          tierAfter: shop.tierAfter,
          tierBwRate: shop.tierBwRate,
          tierColourRate: shop.tierColourRate,
        });
      } catch (err) {
        return this._json(res, 400, { error: err.message || 'Invalid print options' });
      }
      let parts = null;
      const colourPagesRaw = String(cfg.colourPages !== undefined ? cfg.colourPages : (fields.colourPages || '')).trim();
      if (colourPagesRaw && entry.ext === '.pdf' && isColour === false) {
        try {
          parts = splitColourPages({
            copies: price.copies,
            pages: price.pages,
            pageRange: price.pageRange,
            colourPages: colourPagesRaw,
            pagesPerSheet: price.pagesPerSheet,
            duplex: price.duplex,
            bwRate: shop.bwRate,
            colourRate: shop.colourRate,
            tierAfter: shop.tierAfter,
            tierBwRate: shop.tierBwRate,
            tierColourRate: shop.tierColourRate,
          });
        } catch (err) {
          return this._json(res, 400, { error: err.message || 'Invalid colour pages' });
        }
      }
      const fitA4 = parseBool(cfg.fitA4 !== undefined ? cfg.fitA4 : fields.fitA4, true);
      const photoEnhance = parseBool(cfg.photoEnhance !== undefined ? cfg.photoEnhance : fields.photoEnhance, false);
      const detectedPages = parseDetectedPages(cfg.detectedPages !== undefined ? cfg.detectedPages : fields.detectedPages, null);
      planned.push({ ...entry, isColour, price, parts, fitA4, photoEnhance, detectedPages });
    }

    const id = crypto.randomBytes(8).toString('hex');
    const token = crypto.randomBytes(16).toString('hex');
    const writtenPaths = [];
    const items = [];

    try {
      for (let i = 0; i < planned.length; i += 1) {
        const { f, rawFileName, ext, sniffed, isColour, price, parts, fitA4, photoEnhance, detectedPages } = planned[i];
        const saved = planned.length === 1 ? id + ext : `${id}-${i}${ext}`;
        const dest = this.store.filePath(saved);
        if (!dest) throw new Error('Storage error');
        fs.writeFileSync(dest, f.data, { flag: 'wx', mode: 0o600 });
        writtenPaths.push(dest);
        const partList = Array.isArray(parts) && parts.length ? parts : [{ ...price, isColour }];
        for (const part of partList) {
          items.push({
            index: items.length,
            file: sanitizeText(rawFileName, 120) || saved,
            saved,
            mime: sniffed,
            size: f.data.length,
            copies: part.copies,
            pages: part.pages,
            selectedPages: part.selectedPages,
            billablePages: part.billablePages,
            pageRange: part.pageRange,
            duplex: part.duplex,
            pagesPerSheet: part.pagesPerSheet,
            fitA4,
            photoEnhance,
            detectedPages,
            colour: part.isColour ? 'Colour' : 'B/W',
            rate: part.rate,
            price: part.total,
            printed: false,
            fileDeleted: false,
            ...(Array.isArray(parts) && parts.length ? { splitPart: part.isColour ? 'colour' : 'bw' } : {}),
          });
        }
      }

      const first = items[0];
      const finishPrices = {
        binding: Number(shop.finishBinding) || 0,
        lamination: Number(shop.finishLamination) || 0,
        staple: Number(shop.finishStaple) || 0,
        photoPaper: Number(shop.finishPhotoPaper) || 0,
      };
      let finishing = [];
      if (fields.finishing) {
        let ids = [];
        try {
          const parsedFinish = JSON.parse(fields.finishing);
          if (Array.isArray(parsedFinish)) ids = parsedFinish.map((v) => String(v));
        } catch {
          return this._json(res, 400, { error: 'Invalid finishing options' });
        }
        finishing = [...new Set(ids)]
          .filter((fid) => finishPrices[fid] > 0)
          .map((fid) => ({ id: fid, price: finishPrices[fid] }));
      }
      const finishingPrice = Math.round(finishing.reduce((s, f) => s + f.price, 0) * 100) / 100;
      const uniqueFileCount = new Set(items.map((it) => it.saved)).size;
      const totalSize = [...new Map(items.map((it) => [it.saved, it.size])).values()].reduce((s, n) => s + n, 0);
      const summary = summarizeOrderItems(items);
      const rawPayMethod = String(fields.paymentMethod || '').trim().toLowerCase();
      const paymentMethod = PAYMENT_MODES.includes(rawPayMethod) ? rawPayMethod : 'counter';
      const order = {
        id,
        token,
        shop: shop.shopId,
        shopName: shop.shopName,
        customer: sanitizeText(fields.customer, 60) || 'Walk-in',
        phone: sanitizeText(fields.phone, 20),
        file: uniqueFileCount === 1 ? first.file : `${first.file} (+${uniqueFileCount - 1} more)`,
        fileCount: uniqueFileCount,
        saved: first.saved,
        mime: first.mime,
        size: totalSize,
        ...summary,
        finishing,
        finishingPrice,
        price: Math.round((summary.price + finishingPrice) * 100) / 100,
        paymentMethod,
        khataCustomerId: sanitizeText(fields.khataCustomerId, 40),
        khataCustomerName: sanitizeText(fields.khataCustomerName, 80),
        printerTarget: sanitizeText(fields.printerTarget, 200),
        items,
        status: ORDER_STATUS.PENDING,
        source: 'lan',
        created: new Date().toISOString(),
        fileDeleted: false,
      };
      this.counters.dispatchOrder(order);
      this.store.addOrder(order);
      if (idempKey && idempKey.length >= 8 && idempKey.length <= 120) {
        if (this._orderIdempotency.size >= 500) {
          const oldest = this._orderIdempotency.keys().next().value;
          if (oldest) this._orderIdempotency.delete(oldest);
        }
        this._orderIdempotency.set(idempKey, { id: order.id, token, at: Date.now() });
      }
      this.logger.log?.(`[order] new #${order.tokenNo} ${id} (${items.length} file${items.length > 1 ? 's' : ''}) ₹${order.price}`);
      return this._json(res, 201, this._serializeCreatedOrder(order, token));
    } catch (err) {
      for (const p of writtenPaths) {
        try {
          fs.unlinkSync(p);
        } catch {}
      }
      throw err;
    }
  }

  _requireUploadToken(req, res, uploadId) {
    const tok = String(req.headers['x-upload-token'] || '');
    if (!this.chunkUploads.verifyToken(tok, uploadId)) {
      this._json(res, 401, { error: 'Invalid or expired upload token' });
      return false;
    }
    return true;
  }

  async _chunkInit(req, res) {
    if (!this._isAllowed()) {
      return this._json(res, 402, { error: 'Plan khatam hai. Settings -> Plan se activate karo.', code: 'TRIAL_EXPIRED' });
    }
    let body;
    try {
      const buf = await this._readBody(req, 16 * 1024);
      body = JSON.parse(buf.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid upload request' });
    }
    const shop = this.store.getSettings();
    const cfg = body.item && typeof body.item === 'object' ? body.item : body;
    const colourRaw = String(cfg.colour || '').toLowerCase();
    const isColour = colourRaw === 'colour' || colourRaw === 'color';
    try {
      parsePagesPerSheet(cfg.pagesPerSheet, 1);
      calculatePrice({
        copies: cfg.copies,
        pages: cfg.pages || 1,
        pageRange: cfg.pageRange || '',
        pagesPerSheet: parsePagesPerSheet(cfg.pagesPerSheet, 1),
        duplex: parseBool(cfg.duplex, false),
        colour: isColour,
        bwRate: shop.bwRate,
        colourRate: shop.colourRate,
        tierAfter: shop.tierAfter,
        tierBwRate: shop.tierBwRate,
        tierColourRate: shop.tierColourRate,
      });
    } catch (err) {
      return this._json(res, 400, { error: err.message || 'Invalid print options' });
    }
    const idemp = req.headers['idempotency-key'] || body.idempotencyKey || '';
    const r = this.chunkUploads.initSession({
      fileName: body.fileName || body.name,
      sizeBytes: body.sizeBytes ?? body.size,
      sha256: body.sha256 || '',
      idempotencyKey: idemp,
      customer: body.customer,
      phone: body.phone,
      itemMeta: {
        copies: cfg.copies,
        pages: cfg.pages || 1,
        pageRange: cfg.pageRange || '',
        pagesPerSheet: parsePagesPerSheet(cfg.pagesPerSheet, 1),
        duplex: parseBool(cfg.duplex, false),
        fitA4: parseBool(cfg.fitA4, true),
        photoEnhance: parseBool(cfg.photoEnhance, false),
        detectedPages: parseDetectedPages(cfg.detectedPages, null),
        colour: isColour ? 'colour' : 'bw',
        printerTarget: sanitizeText(body.printerTarget, 200),
      },
    });
    if (!r.ok) return this._json(res, r.status || 400, { error: r.error, code: r.code, maxBytes: LIMITS.MAX_FILE_BYTES_LAN });
    return this._json(res, r.resumed || r.completedOrder ? 200 : 201, r);
  }

  async _chunkStatus(req, res, uploadId) {
    if (!this._requireUploadToken(req, res, uploadId)) return;
    const s = this.chunkUploads.getStatus(uploadId);
    if (!s) return this._json(res, 404, { error: 'Upload session not found' });
    return this._json(res, 200, s);
  }

  async _chunkCancel(req, res, uploadId) {
    if (!this._requireUploadToken(req, res, uploadId)) return;
    const ok = this.chunkUploads.cancel(uploadId);
    return this._json(res, 200, { ok });
  }

  async _chunkPut(req, res, uploadId, url) {
    if (!this._requireUploadToken(req, res, uploadId)) return;
    const offset = parseInt(url.searchParams.get('offset') || '0', 10);
    const r = await this.chunkUploads.writeChunkStream(uploadId, req, offset, LIMITS.MAX_CHUNK_BYTES);
    if (!r.ok) return this._json(res, r.status || 400, { error: r.error, receivedBytes: r.receivedBytes ?? 0 });
    return this._json(res, 200, r);
  }

  async _chunkComplete(req, res, uploadId) {
    if (!this._requireUploadToken(req, res, uploadId)) return;
    if (!this._isAllowed()) {
      return this._json(res, 402, { error: 'Plan khatam hai. Settings -> Plan se activate karo.', code: 'TRIAL_EXPIRED' });
    }
    let body = {};
    try {
      const buf = await this._readBody(req, 8 * 1024);
      if (buf.length) body = JSON.parse(buf.toString('utf8'));
    } catch {
      return this._json(res, 400, { error: 'Invalid completion payload' });
    }

    const id = crypto.randomBytes(8).toString('hex');
    const fin = await this.chunkUploads.finalize(uploadId, id, body.sha256 || '');
    if (!fin.ok) return this._json(res, fin.status || 400, { error: fin.error, receivedBytes: fin.receivedBytes, sizeBytes: fin.sizeBytes });
    if (fin.duplicate && fin.completedOrder) return this._json(res, 200, fin.completedOrder);

    const { meta, saved, sniffed } = fin;
    const shop = this.store.getSettings();
    const cfg = meta.itemMeta || {};
    const isColour = cfg.colour === 'colour';
    const price = calculatePrice({
      copies: cfg.copies,
      pages: cfg.pages,
      pageRange: cfg.pageRange,
      pagesPerSheet: parsePagesPerSheet(cfg.pagesPerSheet, 1),
      duplex: !!cfg.duplex,
      colour: isColour,
      bwRate: shop.bwRate,
      colourRate: shop.colourRate,
      tierAfter: shop.tierAfter,
      tierBwRate: shop.tierBwRate,
      tierColourRate: shop.tierColourRate,
    });

    const token = crypto.randomBytes(16).toString('hex');
    const item = {
      index: 0,
      file: sanitizeText(meta.fileName, 120) || saved,
      saved,
      mime: sniffed,
      size: meta.sizeBytes,
      sha256: fin.actualSha || meta.sha256 || '',
      copies: price.copies,
      pages: price.pages,
      selectedPages: price.selectedPages,
      billablePages: price.billablePages,
      pageRange: price.pageRange,
      duplex: price.duplex,
      pagesPerSheet: price.pagesPerSheet,
      fitA4: cfg.fitA4 !== false,
      photoEnhance: !!cfg.photoEnhance,
      detectedPages: cfg.detectedPages ?? null,
      colour: isColour ? 'Colour' : 'B/W',
      rate: price.rate,
      price: price.total,
      printed: false,
      fileDeleted: false,
    };
    const order = {
      id,
      token,
      shop: shop.shopId,
      shopName: shop.shopName,
      customer: meta.customer || 'Walk-in',
      phone: meta.phone || '',
      file: item.file,
      fileCount: 1,
      saved: item.saved,
      mime: item.mime,
      size: item.size,
      ...summarizeOrderItems([item]),
      paymentMethod: 'counter',
      khataCustomerId: '',
      khataCustomerName: '',
      printerTarget: cfg.printerTarget || '',
      items: [item],
      status: ORDER_STATUS.PENDING,
      source: 'lan',
      created: new Date().toISOString(),
      fileDeleted: false,
    };
    this.counters.dispatchOrder(order);
    this.store.addOrder(order);
    const respPayload = {
      id,
      token,
      tokenNo: order.tokenNo,
      price: order.price,
      rate: order.rate,
      copies: order.copies,
      pages: order.pages,
      selectedPages: order.selectedPages,
      billablePages: order.billablePages,
      pageRange: order.pageRange,
      duplex: order.duplex,
      pagesPerSheet: order.pagesPerSheet,
      fitA4: order.fitA4,
      colour: order.colour,
      paymentMethod: order.paymentMethod,
      fileCount: 1,
      file: order.file,
      size: order.size,
      items: [
        {
          file: item.file,
          copies: item.copies,
          pages: item.pages,
          selectedPages: item.selectedPages,
          billablePages: item.billablePages,
          pageRange: item.pageRange,
          duplex: item.duplex,
          pagesPerSheet: item.pagesPerSheet,
          fitA4: item.fitA4,
          photoEnhance: item.photoEnhance,
          detectedPages: item.detectedPages,
          colour: item.colour,
          rate: item.rate,
          price: item.price,
          assignedCounterId: order.items[0]?.assignedCounterId || '',
          assignedCounterName: order.items[0]?.assignedCounterName || '',
          assignedPrinterLabel: order.items[0]?.assignedPrinterLabel || '',
        },
      ],
      status: order.status,
      shopName: order.shopName,
      assignedCounterId: order.assignedCounterId || '',
      assignedCounterName: order.assignedCounterName || '',
      assignedPrinterLabel: order.assignedPrinterLabel || '',
    };
    this.chunkUploads.markCompleted(uploadId, respPayload);
    this.logger.log?.(`[order-chunked] new #${order.tokenNo} ${id} (${(meta.sizeBytes / 1048576).toFixed(1)} MB) ₹${order.price}`);
    return this._json(res, 201, respPayload);
  }

  async _adjustOrder(req, res, id) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    if (![ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.NEEDS_REVIEW].includes(order.status)) {
      return this._json(res, 409, { error: `Cannot edit an order that is ${order.status}` });
    }
    const body = await this._readBody(req, 4 * 1024);
    let patch;
    try {
      patch = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid order update' });
    }
    const shop = this.store.getSettings();
    const items = Array.isArray(order.items) && order.items.length ? order.items.map((it) => ({ ...it })) : null;
    if (items) {
      const idx = Math.max(0, Math.min(items.length - 1, parseInt(patch.itemIndex, 10) || 0));
      const target = items[idx];
      const colourStr = patch.colour !== undefined ? String(patch.colour).toLowerCase() : target.colour.toLowerCase();
      const isColour = colourStr === 'colour' || colourStr === 'color';
      let nextPrice;
      try {
        const pps = parsePagesPerSheet(patch.pagesPerSheet, target.pagesPerSheet || 1);
        const duplex = patch.duplex !== undefined ? parseBool(patch.duplex, !!target.duplex) : !!target.duplex;
        const pageRange = patch.pageRange !== undefined ? patch.pageRange : (target.pageRange || '');
        nextPrice = calculatePrice({
          copies: patch.copies !== undefined ? patch.copies : target.copies,
          pages: patch.pages !== undefined ? patch.pages : target.pages,
          pageRange,
          pagesPerSheet: pps,
          duplex,
          colour: isColour,
          bwRate: shop.bwRate,
          colourRate: shop.colourRate,
          tierAfter: shop.tierAfter,
          tierBwRate: shop.tierBwRate,
          tierColourRate: shop.tierColourRate,
        });
      } catch (err) {
        return this._json(res, 400, { error: err.message || 'Invalid print options' });
      }
      const fitA4 = patch.fitA4 !== undefined ? parseBool(patch.fitA4, target.fitA4 !== false) : (target.fitA4 !== false);
      const photoEnhance = patch.photoEnhance !== undefined ? parseBool(patch.photoEnhance, !!target.photoEnhance) : !!target.photoEnhance;
      target.copies = nextPrice.copies;
      target.pages = nextPrice.pages;
      target.selectedPages = nextPrice.selectedPages;
      target.billablePages = nextPrice.billablePages;
      target.pageRange = nextPrice.pageRange;
      target.duplex = nextPrice.duplex;
      target.pagesPerSheet = nextPrice.pagesPerSheet;
      target.fitA4 = fitA4;
      target.photoEnhance = photoEnhance;
      target.colour = isColour ? 'Colour' : 'B/W';
      target.rate = nextPrice.rate;
      target.price = nextPrice.total;

      const orderPatch = {
        items,
        ...summarizeOrderItems(items),
      };
      if (patch.printerTarget !== undefined) orderPatch.printerTarget = sanitizeText(patch.printerTarget, 200);
      if (patch.paymentMethod !== undefined) {
        const pm = String(patch.paymentMethod || '').trim().toLowerCase();
        if (PAYMENT_MODES.includes(pm)) orderPatch.paymentMethod = pm;
      }
      if (patch.khataCustomerId !== undefined) orderPatch.khataCustomerId = sanitizeText(patch.khataCustomerId, 40);
      if (patch.khataCustomerName !== undefined) orderPatch.khataCustomerName = sanitizeText(patch.khataCustomerName, 80);

      const updated = this.store.updateOrder(id, orderPatch);
      const { token, ...safe } = updated;
      return this._json(res, 200, safe);
    }

    const colourStr = patch.colour !== undefined ? String(patch.colour).toLowerCase() : order.colour.toLowerCase();
    const isColour = colourStr === 'colour' || colourStr === 'color';
    let nextPrice;
    try {
      const pps = parsePagesPerSheet(patch.pagesPerSheet, order.pagesPerSheet || 1);
      const duplex = patch.duplex !== undefined ? parseBool(patch.duplex, !!order.duplex) : !!order.duplex;
      const pageRange = patch.pageRange !== undefined ? patch.pageRange : (order.pageRange || '');
      nextPrice = calculatePrice({
        copies: patch.copies !== undefined ? patch.copies : order.copies,
        pages: patch.pages !== undefined ? patch.pages : order.pages,
        pageRange,
        pagesPerSheet: pps,
        duplex,
        colour: isColour,
        bwRate: shop.bwRate,
        colourRate: shop.colourRate,
        tierAfter: shop.tierAfter,
        tierBwRate: shop.tierBwRate,
        tierColourRate: shop.tierColourRate,
      });
    } catch (err) {
      return this._json(res, 400, { error: err.message || 'Invalid print options' });
    }
    const fitA4 = patch.fitA4 !== undefined ? parseBool(patch.fitA4, order.fitA4 !== false) : (order.fitA4 !== false);
    const photoEnhance = patch.photoEnhance !== undefined ? parseBool(patch.photoEnhance, !!order.photoEnhance) : !!order.photoEnhance;
    const singlePatch = {
      copies: nextPrice.copies,
      pages: nextPrice.pages,
      selectedPages: nextPrice.selectedPages,
      billablePages: nextPrice.billablePages,
      pageRange: nextPrice.pageRange,
      duplex: nextPrice.duplex,
      pagesPerSheet: nextPrice.pagesPerSheet,
      fitA4,
      photoEnhance,
      colour: isColour ? 'Colour' : 'B/W',
      rate: nextPrice.rate,
      price: nextPrice.total,
    };
    if (patch.printerTarget !== undefined) singlePatch.printerTarget = sanitizeText(patch.printerTarget, 200);
    if (patch.paymentMethod !== undefined) {
      const pm = String(patch.paymentMethod || '').trim().toLowerCase();
      if (PAYMENT_MODES.includes(pm)) singlePatch.paymentMethod = pm;
    }
    if (patch.khataCustomerId !== undefined) singlePatch.khataCustomerId = sanitizeText(patch.khataCustomerId, 40);
    if (patch.khataCustomerName !== undefined) singlePatch.khataCustomerName = sanitizeText(patch.khataCustomerName, 80);
    const updated = this.store.updateOrder(id, singlePatch);
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  async _markItemPrinted(req, res, id, auth = { mode: 'shop' }) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    const body = await this._readBody(req, 1024);
    let idx = 0;
    try {
      idx = parseInt(JSON.parse(body.toString('utf8') || '{}').itemIndex, 10) || 0;
    } catch {}
    if (Array.isArray(order.items) && order.items[idx]) {
      const items = order.items.map((it, i) => (i === idx ? { ...it, printed: true } : { ...it }));
      const updated = this.store.updateOrder(id, { items });
      if (auth?.mode === 'counter' && this._onOrdersChanged) {
        try {
          this._onOrdersChanged([updated]);
        } catch {}
      }
      const { token, ...safe } = updated;
      return this._json(res, 200, safe);
    }
    const { token, ...safe } = order;
    return this._json(res, 200, safe);
  }

  _orderAction(req, res, id, action, auth = { mode: 'shop' }) {
    if (action === 'approve' && !this._isAllowed()) {
      return this._json(res, 402, {
        error: 'Plan khatam hai. Settings -> Plan se activate karo.',
        code: 'TRIAL_EXPIRED',
      });
    }
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    const allowed = {
      approve: [ORDER_STATUS.PENDING],
      reject: [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.NEEDS_REVIEW],
      printed: [ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.PRINTED, ORDER_STATUS.NEEDS_REVIEW],
      failed: [ORDER_STATUS.APPROVED, ORDER_STATUS.PRINTED, ORDER_STATUS.NEEDS_REVIEW],
      done: [ORDER_STATUS.PRINTED, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.NEEDS_REVIEW],
    };
    if (!allowed[action].includes(order.status)) {
      return this._json(res, 409, { error: `Cannot ${action} an order that is ${order.status}` });
    }
    const patch = {};
    if (action === 'approve') patch.status = ORDER_STATUS.APPROVED;
    if (action === 'reject') {
      patch.status = ORDER_STATUS.REJECTED;
      patch.finishedAt = new Date().toISOString();
      patch.printStartedAt = '';
      this.store.deleteOrderFile(order);
      patch.fileDeleted = true;
    }
    if (action === 'printed') {
      patch.status = ORDER_STATUS.PRINTED;
      patch.finishedAt = new Date().toISOString();
      patch.printedAt = patch.finishedAt;
      patch.printStartedAt = '';
    }
    if (action === 'failed') {
      patch.status = ORDER_STATUS.PRINT_FAILED;
      patch.printFailedAt = new Date().toISOString();
      patch.printStartedAt = '';
    }
    if (action === 'done') {
      patch.status = ORDER_STATUS.DONE;
      patch.finishedAt = order.finishedAt || new Date().toISOString();
      patch.printStartedAt = '';
      if (Number(order.size || order.sizeBytes || 0) > LIMITS.MAX_FILE_BYTES) {
        this.store.deleteOrderFile(order);
        patch.fileDeleted = true;
      }
    }
    const updated = this.store.updateOrder(id, patch);
    if (auth?.mode === 'counter' && this._onOrdersChanged) {
      try {
        this._onOrdersChanged([updated]);
      } catch {}
    }
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  async _recordRefund(req, res, id) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    const body = await this._readBody(req, 4 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    let updated;
    try {
      updated = this.store.recordRefund(id, payload.amount);
    } catch (e) {
      return this._json(res, 400, { error: e.message || 'Invalid refund amount' });
    }
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  async _setOrderPayment(req, res, id) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    const body = await this._readBody(req, 4 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const pm = String(payload.paymentMethod || '').trim().toLowerCase();
    if (!PAYMENT_MODES.includes(pm)) {
      return this._json(res, 400, { error: 'paymentMethod must be counter, upi, or khata' });
    }
    const patch = { paymentMethod: pm };
    if (payload.printerTarget !== undefined) {
      patch.printerTarget = sanitizeText(payload.printerTarget, 200);
    }
    const khataId = sanitizeText(payload.khataCustomerId, 40);
    if (pm === 'khata' && khataId) {
      const cust = this.khata.get(khataId);
      if (!cust) return this._json(res, 404, { error: 'Khata customer not found' });
      patch.khataCustomerId = cust.id;
      patch.khataCustomerName = cust.name;
      if (!order.khataCharged && !this.khata.hasOrderCharge(order.id) && Number(order.price) > 0) {
        this.khata.recordCharge(cust.id, {
          amount: Number(order.price),
          orderId: order.id,
          tokenNo: order.tokenNo || 0,
          note: sanitizeText(order.file, 120) || `Order #${order.tokenNo || order.id.slice(0, 6)}`,
        });
        patch.khataCharged = true;
      }
    } else {
      if (payload.khataCustomerId !== undefined) patch.khataCustomerId = khataId;
      if (payload.khataCustomerName !== undefined) patch.khataCustomerName = sanitizeText(payload.khataCustomerName, 80);
    }
    const updated = this.store.updateOrder(id, patch);
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  async _khataUpsert(req, res) {
    const body = await this._readBody(req, 8 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const existed = payload.id ? !!this.khata.get(payload.id) : false;
    try {
      const customer = this.khata.upsert(payload);
      return this._json(res, existed ? 200 : 201, customer);
    } catch (err) {
      return this._json(res, 400, { error: err.message || 'Invalid customer data' });
    }
  }

  async _khataCharge(req, res, id) {
    const body = await this._readBody(req, 8 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    try {
      const customer = this.khata.recordCharge(id, payload);
      return this._json(res, 200, customer);
    } catch (err) {
      const status = err.message === 'Customer not found' ? 404 : 400;
      return this._json(res, status, { error: err.message });
    }
  }

  async _khataSettle(req, res, id) {
    const body = await this._readBody(req, 8 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    try {
      const customer = this.khata.recordPayment(id, payload);
      return this._json(res, 200, customer);
    } catch (err) {
      const status = err.message === 'Customer not found' ? 404 : 400;
      return this._json(res, status, { error: err.message });
    }
  }

  _buildReports(rawRange) {
    const r = ['today', 'week', 'month', 'all'].includes(String(rawRange || '').toLowerCase())
      ? String(rawRange).toLowerCase()
      : 'today';
    const now = new Date();
    let cutoff = 0;
    if (r === 'today') {
      cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    } else if (r === 'week') {
      cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    } else if (r === 'month') {
      cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    }

    const allOrders = this.store.listOrders();
    const inRange = cutoff ? allOrders.filter((o) => (Date.parse(o.created || '') || 0) >= cutoff) : allOrders;
    const validOrders = inRange.filter((o) => o.status !== ORDER_STATUS.REJECTED);

    let printedOrders = 0;
    let bwPages = 0;
    let colourPages = 0;
    let revenue = 0;
    // Drawer reconciliation: only finished orders count as money collected.
    let cashIn = 0;
    let upiIn = 0;
    let khataAdded = 0;
    const byMethod = { counter: 0, upi: 0, khata: 0 };
    const custMap = new Map();
    // Peak-hours analytics: one bucket per clock hour (local time), zero-filled.
    const peakHours = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, income: 0 }));

    for (const o of validOrders) {
      if (o.status === ORDER_STATUS.PRINTED || o.status === ORDER_STATUS.DONE) {
        printedOrders += 1;
      }
      const price = Number(o.price) || 0;
      revenue += price;
      const pm = PAYMENT_MODES.includes(o.paymentMethod) ? o.paymentMethod : 'counter';
      byMethod[pm] += price;
      if (o.status === ORDER_STATUS.PRINTED || o.status === ORDER_STATUS.DONE) {
        if (pm === 'upi') upiIn += price;
        else if (pm === 'khata') khataAdded += price;
        else cashIn += price;
      }

      const createdMs = Date.parse(o.created || '');
      if (Number.isFinite(createdMs)) {
        const bucket = peakHours[new Date(createdMs).getHours()];
        bucket.orders += 1;
        bucket.income += price;
      }

      let ordPages = 0;
      if (Array.isArray(o.items) && o.items.length) {
        for (const it of o.items) {
          const p = (Number(it.copies) || 1) * (Number(it.billablePages || it.selectedPages || it.pages) || 0);
          ordPages += p;
          if (it.colour === 'Colour') colourPages += p;
          else bwPages += p;
        }
      } else {
        ordPages = (Number(o.copies) || 1) * (Number(o.billablePages || o.selectedPages || o.pages) || 0);
        if (o.colour === 'Colour') colourPages += ordPages;
        else bwPages += ordPages;
      }

      const custName = String(o.khataCustomerName || o.customer || 'Walk-in').trim() || 'Walk-in';
      const custKey = custName.toLowerCase();
      const prev = custMap.get(custKey) || { name: custName, orders: 0, pages: 0, revenue: 0 };
      prev.orders += 1;
      prev.pages += ordPages;
      prev.revenue = Math.round((prev.revenue + price) * 100) / 100;
      custMap.set(custKey, prev);
    }

    const topCustomers = [...custMap.values()]
      .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders)
      .slice(0, 10);

    const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    for (const bucket of peakHours) bucket.income = round2(bucket.income);
    const busiest = peakHours.reduce(
      (best, cur) => (cur.orders > best.orders || (cur.orders === best.orders && cur.income > best.income) ? cur : best),
      peakHours[0]
    );

    // Drawer tally. Cash/UPI/Khata-added come from finished (Printed/Done) orders only;
    // Khata-collected sums settlement payments in the same range. Orders do not record
    // reprint/refund totals yet, so `refunds` is 0 unless an order carries
    // refundAmount/reprintTotal. `net` = money actually received (cash + UPI + Khata
    // collected - refunds); Khata-added is a receivable, not cash.
    const khataCollected = this.khata.paymentsSince(cutoff);
    const refunds = round2(
      validOrders.reduce((acc, o) => acc + (Number(o.refundAmount) || 0) + (Number(o.reprintTotal) || 0), 0)
    );
    return {
      range: r,
      orders: validOrders.length,
      printedOrders,
      pages: bwPages + colourPages,
      bwPages,
      colourPages,
      revenue: round2(revenue),
      byMethod: {
        counter: round2(byMethod.counter),
        upi: round2(byMethod.upi),
        khata: round2(byMethod.khata),
      },
      payments: {
        cash: round2(cashIn),
        upi: round2(upiIn),
        khataAdded: round2(khataAdded),
        khataCollected,
        refunds,
        net: round2(cashIn + upiIn + khataCollected - refunds),
      },
      topCustomers,
      peakHours,
      busiestHour: busiest.orders > 0 ? busiest.hour : null,
    };
  }

  async _buildDisplayPayload() {
    const s = this.store.getSettings();
    const orders = this.store.listOrders();
    const orderPages = (o) => {
      if (Array.isArray(o.items) && o.items.length) {
        return o.items.reduce((acc, it) => acc + (Number(it.copies) || 1) * (Number(it.billablePages || it.selectedPages || it.pages) || 1), 0);
      }
      return (Number(o.copies) || 1) * (Number(o.billablePages || o.selectedPages || o.pages) || 1);
    };
    const byTokenAsc = (a, b) => (Number(a.tokenNo) || 0) - (Number(b.tokenNo) || 0) || (Date.parse(a.created || '') || 0) - (Date.parse(b.created || '') || 0);

    const nowPrinting = orders
      .filter((o) => o.status === ORDER_STATUS.APPROVED)
      .sort(byTokenAsc)
      .map((o) => ({
        tokenNo: o.tokenNo || 0,
        customerName: o.customer || 'Walk-in',
        totalPages: orderPages(o),
      }));

    const ready = orders
      .filter((o) => o.status === ORDER_STATUS.PRINTED)
      .slice(0, 12)
      .map((o) => ({
        tokenNo: o.tokenNo || 0,
        customerName: o.customer || 'Walk-in',
        status: o.status,
      }));

    const waiting = orders
      .filter((o) => o.status === ORDER_STATUS.PENDING)
      .sort(byTokenAsc)
      .slice(0, 20)
      .map((o) => ({
        tokenNo: o.tokenNo || 0,
        customerName: o.customer || 'Walk-in',
        totalPages: orderPages(o),
      }));

    return {
      shopName: s.shopName,
      theme: s.theme || 'violet',
      darkMode: s.darkMode !== false,
      qrUrl: `${this.baseUrl()}/?shop=${encodeURIComponent(s.shopId)}`,
      // Token TV options (Settings -> Appearance & Lock). Zero-leak rules still
      // apply: no filenames, phones or tokens here — only shop-chosen display text.
      banner: s.displayBanner || '',
      chime: s.displayChime !== false,
      fontScale: s.displayFontScale === 'large' ? 'large' : 'normal',
      showUpi: !!s.displayShowUpi,
      upiId: s.displayShowUpi ? (s.upiId || '') : '',
      upiQrDataUrl:
        s.displayShowUpi && s.upiId && isValidUpiId(s.upiId)
          ? await QR.toDataURL(
              `upi://pay?pa=${encodeURIComponent(s.upiId)}&pn=${encodeURIComponent(s.shopName || 'Print Shop')}&cu=INR`,
              { width: 360, margin: 2, errorCorrectionLevel: 'M' }
            ).catch(() => '')
          : '',
      counterLabel: s.displayCounterLabel || 'Main Counter',
      nowPrinting,
      ready,
      waiting,
      updatedAt: new Date().toISOString(),
    };
  }

  async _counterPairCode(req, res) {
    const issued = this.counters.generatePairCode();
    const s = this.store.getSettings();
    return this._json(res, 200, {
      ok: true,
      code: issued.code,
      expiresAt: issued.expiresAt,
      primaryUrl: this.baseUrl(),
      primaryCounterName: s.counterName || s.displayCounterLabel || 'Counter 1',
    });
  }

  async _counterPair(req, res) {
    let payload = {};
    try {
      const body = await this._readBody(req, 8 * 1024);
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const result = this.counters.pairDevice({
      code: payload.code,
      deviceId: payload.deviceId,
      counterName: payload.counterName,
      bwPrinterName: payload.bwPrinterName,
      colourPrinterName: payload.colourPrinterName,
    });
    if (!result.ok) {
      return this._json(res, result.status || 403, { error: result.error });
    }
    const s = this.store.getSettings();
    return this._json(res, 201, {
      ok: true,
      deviceId: result.deviceId,
      counterId: result.counterId,
      counterName: result.counterName,
      counterToken: result.counterToken,
      shopName: s.shopName,
      primaryCounterName: s.counterName || s.displayCounterLabel || 'Counter 1',
    });
  }

  async _counterRevoke(req, res) {
    let payload = {};
    try {
      const body = await this._readBody(req, 4 * 1024);
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const result = this.counters.revokeDevice(payload.deviceId);
    if (!result.ok) {
      return this._json(res, result.status || 404, { error: result.error });
    }
    return this._json(res, 200, {
      ok: true,
      deviceId: result.deviceId,
      revoked: true,
    });
  }

  _counterHealth(req, res) {
    const s = this.store.getSafeSettings();
    const h = this.counters.getPrimaryHealth();
    return this._json(res, 200, {
      counterRole: s.counterRole || 'primary',
      primaryUrl: s.primaryUrl || '',
      primaryOnline: h.primaryOnline,
      primaryOffline: h.primaryOffline,
      missedHeartbeats: h.missedHeartbeats,
      threshold: h.threshold,
      manualTakeover: !!(h.manualTakeover || s.manualTakeover),
      lastPrimarySeenAt: h.lastPrimarySeenAt,
      revoked: h.revoked,
      deviceId: s.deviceId || '',
      pairedCounterId: s.pairedCounterId || '',
      pairedCounters: this.counters.listPairedDevices(),
    });
  }

  _counterTakeover(req, res) {
    const s = this.store.getSettings();
    if (s.counterRole !== 'secondary' || !this.counters.primaryOffline) {
      return this._json(res, 409, { error: 'Takeover is only available when primary counter is offline' });
    }
    const result = this.counters.takeoverPrimary();
    if (!result.ok) {
      return this._json(res, 409, { error: result.error });
    }
    return this._json(res, 200, {
      ok: true,
      counterRole: 'secondary',
      manualTakeover: true,
    });
  }

  _counterUnpair(req, res) {
    this.store.clearSecondaryPairing();
    this.counters.recordPrimaryHeartbeatSuccess();
    return this._json(res, 200, { ok: true, counterRole: 'primary' });
  }

  async _counterHeartbeat(req, res, auth = { mode: 'shop' }) {
    const body = await this._readBody(req, 8 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const hbPayload =
      auth.mode === 'counter' && auth.counter
        ? {
            ...payload,
            isSelf: false,
            counterId: auth.counter.counterId,
            deviceId: auth.counter.deviceId,
            counterName: payload.counterName || auth.counter.counterName,
          }
        : payload;
    const counter = this.counters.heartbeat(hbPayload);
    const touchTarget = hbPayload.deviceId || hbPayload.counterId;
    if (touchTarget) {
      this.store.touchPairedCounter(touchTarget, { counterName: hbPayload.counterName });
    }
    const s = this.store.getSettings();
    return this._json(res, 200, {
      ok: true,
      counter,
      counters: this.counters.listCounters(),
      primary: {
        counterId: 'counter-1',
        counterName: s.counterName || s.displayCounterLabel || 'Counter 1',
        online: true,
        ts: Date.now(),
      },
    });
  }

  async _claimOrder(req, res, id, auth = { mode: 'shop' }) {
    let payload = {};
    try {
      const body = await this._readBody(req, 4 * 1024);
      if (body.length) payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const deviceId =
      auth.mode === 'counter' && auth.counter
        ? auth.counter.deviceId
        : String(payload.deviceId || this.store.getSettings().deviceId || 'shop').trim();
    const counterId =
      auth.mode === 'counter' && auth.counter
        ? String(payload.counterId || auth.counter.counterId)
        : String(payload.counterId || 'counter-1');
    const resClaim = this.store.claimOrder(id, {
      deviceId,
      counterId,
      leaseMs: payload.leaseMs,
      startPrint: payload.startPrint !== false,
      approve: !!payload.approve,
      allowNeedsReview: !!payload.allowNeedsReview,
    });
    if (!resClaim.ok) {
      return this._json(res, resClaim.status || 409, {
        ok: false,
        conflict: !!resClaim.conflict,
        error: resClaim.error,
        lockedBy: resClaim.lockedBy || '',
      });
    }
    if (auth?.mode === 'counter' && this._onOrdersChanged) {
      try {
        this._onOrdersChanged([resClaim.order]);
      } catch {}
    }
    const { token, ...safe } = resClaim.order;
    return this._json(res, 200, {
      ok: true,
      lockedBy: resClaim.lockedBy,
      order: safe,
    });
  }

  async _markNeedsReview(req, res, id, auth = { mode: 'shop' }) {
    let payload = {};
    try {
      const body = await this._readBody(req, 4 * 1024);
      if (body.length) payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const result = this.store.markOrderNeedsReview(id, { reason: payload.reason });
    if (!result.ok) {
      return this._json(res, result.status || 409, { error: result.error });
    }
    if (auth?.mode === 'counter' && this._onOrdersChanged) {
      try {
        this._onOrdersChanged([result.order]);
      } catch {}
    }
    const { token, ...safe } = result.order;
    return this._json(res, 200, safe);
  }

  async _assignOrderCounter(req, res, id) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    if ([ORDER_STATUS.PRINTED, ORDER_STATUS.DONE, ORDER_STATUS.REJECTED].includes(order.status)) {
      return this._json(res, 409, { error: `Cannot reassign an order that is ${order.status}` });
    }
    const body = await this._readBody(req, 4 * 1024);
    let payload;
    try {
      payload = JSON.parse(body.toString('utf8') || '{}');
    } catch {
      return this._json(res, 400, { error: 'Invalid JSON' });
    }
    const counterId = String(payload.counterId || '').trim();
    const itemIndex = payload.itemIndex !== undefined && payload.itemIndex !== null ? parseInt(payload.itemIndex, 10) : null;
    const cloned = JSON.parse(JSON.stringify(order));
    const reassigned = this.counters.reassignOrder(cloned, counterId, Number.isInteger(itemIndex) ? itemIndex : null);
    if (!reassigned) return this._json(res, 404, { error: 'Counter not found or offline' });
    const updated = this.store.updateOrder(id, {
      items: reassigned.items,
      assignedCounterId: reassigned.assignedCounterId,
      assignedCounterName: reassigned.assignedCounterName,
      assignedPrinterLabel: reassigned.assignedPrinterLabel,
      dispatchedAt: reassigned.dispatchedAt,
    });
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  _serveFile(req, res, rawName, url) {
    const name = path.basename(rawName);
    const order = this.store.orders.find(
      (o) => o.saved === name || (Array.isArray(o.items) && o.items.some((it) => it.saved === name))
    );
    if (!order) return this._json(res, 404, { error: 'File not found' });
    const token = url.searchParams.get('token') || req.headers['x-shop-token'] || '';
    const isShop = safeEqual(token, this.store.getSettings().shopToken);
    const isOwner = safeEqual(token, order.token);
    const counterAuth = !isShop && !isOwner ? this._checkCounterAuth(req) : null;
    if (counterAuth?.present && !counterAuth.ok) {
      const msg = counterAuth.code === 'COUNTER_REVOKED' ? 'Device revoked or unauthorized' : 'Counter authorization required';
      return this._json(res, 401, { error: msg, code: counterAuth.code });
    }
    const isCounter = !!(counterAuth?.present && counterAuth.ok);
    if (!isShop && !isOwner && !isCounter) return this._json(res, 403, { error: 'Not allowed' });
    const file = this.store.filePath(name);
    if (!file || !fs.existsSync(file)) return this._json(res, 404, { error: 'File expired or removed' });
    const stat = fs.statSync(file);
    const ext = path.extname(file).toLowerCase();
    const isDownload = !!url.searchParams.get('dl');
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `${isDownload ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    };
    if (!isDownload) {
      headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }
}

module.exports = { PrintServer, lanAddress };

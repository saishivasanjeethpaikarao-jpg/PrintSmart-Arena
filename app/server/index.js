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
const { parseMultipart } = require('./multipart');
const { RateLimiter, safeResolve, safeEqual, sniffFileType, extMatchesType } = require('./security');
const { calculatePrice, clamp } = require('./pricing');
const { ORDER_STATUS, LIMITS, ALLOWED_EXT, DEFAULT_PORT, PORT_RANGE } = require('../shared/constants');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function lanAddress() {
  const candidates = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) candidates.push(net.address);
    }
  }
  const score = (ip) =>
    ip.startsWith('192.168.') ? 3 : ip.startsWith('10.') ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 1 : 0;
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0] || '127.0.0.1';
}

function sanitizeText(value, max) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

class PrintServer {
  constructor({ dataDir, publicDir, preferredPort = DEFAULT_PORT, logger = console } = {}) {
    this.logger = logger;
    this.store = new Store(dataDir);
    this.publicDir = publicDir;
    this.preferredPort = preferredPort;
    this.port = 0;
    this.limiter = new RateLimiter();
    this.startedAt = Date.now();
    this._sweeper = null;
    this.server = http.createServer((req, res) => this._handle(req, res).catch((err) => {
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
    this._sweeper = setInterval(() => this.store.sweepFiles(), 10 * 60 * 1000);
    this._sweeper.unref?.();
    this.logger.log?.(`[server] listening on http://0.0.0.0:${this.port}`);
    return this.port;
  }

  async stop() {
    if (this._sweeper) clearInterval(this._sweeper);
    await new Promise((resolve) => this.server.close(() => resolve()));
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
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
      );
    }
  }

  _cors(req, res) {
    const origin = req.headers.origin;
    if (!origin) return;
    const allowed = origin === 'null' || origin === `http://${req.headers.host}` || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Shop-Token');
      res.setHeader('Access-Control-Max-Age', '600');
    }
  }

  _json(res, status, obj) {
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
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
      return this._json(res, 200, this.store.getPublicShop());
    }
    if (p === '/api/qr') {
      const target = `${this.baseUrl()}/?shop=${encodeURIComponent(this.store.getSettings().shopId)}`;
      const png = await QR.toBuffer(target, { width: 480, margin: 2, errorCorrectionLevel: 'M' });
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
        this.store.updateSettings(patch);
        return this._json(res, 200, this.store.getSafeSettings());
      }
      return this._json(res, 405, { error: 'Method not allowed' });
    }

    if (p === '/api/license') {
      if (!this._requireShop(req, res)) return;
      return this._json(res, 200, { trial: this.store.trialStatus(), pin: this.store.pinStatus() });
    }

    if (p === '/api/orders' && req.method === 'GET') {
      if (!this._requireShop(req, res)) return;
      if (!this._rateLimit(req, res, 'admin', LIMITS.RATE_ADMIN_PER_MIN, 60 * 1000)) return;
      const orders = this.store.listOrders().map(({ token, ...o }) => o);
      return this._json(res, 200, orders);
    }

    if (p === '/api/orders' && req.method === 'POST') {
      if (!this._rateLimit(req, res, 'upload-min', LIMITS.RATE_UPLOAD_PER_MIN, 60 * 1000)) return;
      if (!this._rateLimit(req, res, 'upload-hour', LIMITS.RATE_UPLOAD_PER_HOUR, 60 * 60 * 1000)) return;
      return this._createOrder(req, res);
    }

    const orderAction = /^\/api\/orders\/([a-f0-9]{16})\/(approve|reject|done|printed|failed)$/.exec(p);
    if (orderAction && req.method === 'POST') {
      if (!this._requireShop(req, res)) return;
      return this._orderAction(req, res, orderAction[1], orderAction[2]);
    }

    const orderGet = /^\/api\/orders\/([a-f0-9]{16})$/.exec(p);
    if (orderGet && req.method === 'GET') {
      const token = url.searchParams.get('token') || '';
      const order = this.store.getOrder(orderGet[1]);
      if (!order || !safeEqual(token, order.token)) return this._json(res, 404, { error: 'Order not found' });
      return this._json(res, 200, {
        id: order.id,
        tokenNo: order.tokenNo,
        status: order.status,
        price: order.price,
        rate: order.rate,
        copies: order.copies,
        pages: order.pages,
        colour: order.colour,
        shopName: order.shopName,
        created: order.created,
      });
    }

    if (p.startsWith('/files/')) {
      return this._serveFile(req, res, p.slice('/files/'.length), url);
    }

    if (req.method === 'GET' || req.method === 'HEAD') return this._serveStatic(req, res, p);
    return this._json(res, 404, { error: 'Not found' });
  }

  async _createOrder(req, res) {
    if (!this.store.trialStatus().active) {
      return this._json(res, 402, { error: 'Shop ka plan khatam hai. Counter par contact karo.' });
    }
    const ct = req.headers['content-type'] || '';
    if (!ct.toLowerCase().startsWith('multipart/form-data')) {
      return this._json(res, 415, { error: 'File upload expected' });
    }
    let buf;
    try {
      buf = await this._readBody(req, LIMITS.MAX_MULTIPART_BYTES);
    } catch (err) {
      req.resume();
      return this._json(res, err.statusCode || 400, { error: 'File is too big (max 25 MB)' });
    }
    const { fields, file, error } = parseMultipart(buf, ct);
    if (error) return this._json(res, 400, { error });
    if (!file || !file.data.length) return this._json(res, 400, { error: 'Please choose a file' });
    if (file.data.length > LIMITS.MAX_FILE_BYTES) return this._json(res, 413, { error: 'File is too big (max 25 MB)' });

    const ext = path.extname(file.name || '').toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) return this._json(res, 400, { error: 'Only PDF, PNG or JPG files are allowed' });
    const sniffed = sniffFileType(file.data);
    if (!extMatchesType(ext, sniffed)) {
      return this._json(res, 400, { error: 'This file looks broken or is not a real PDF/JPG/PNG' });
    }

    const shop = this.store.getSettings();
    const colour = fields.colour === 'colour';
    const price = calculatePrice({ copies: fields.copies, pages: fields.pages, colour, bwRate: shop.bwRate, colourRate: shop.colourRate });

    const id = crypto.randomBytes(8).toString('hex');
    const token = crypto.randomBytes(16).toString('hex');
    const saved = id + ext;
    const dest = this.store.filePath(saved);
    if (!dest) return this._json(res, 500, { error: 'Storage error' });
    fs.writeFileSync(dest, file.data, { flag: 'wx', mode: 0o600 });

    const order = {
      id,
      token,
      shop: shop.shopId,
      shopName: shop.shopName,
      customer: sanitizeText(fields.customer, 60) || 'Walk-in',
      phone: sanitizeText(fields.phone, 20),
      file: sanitizeText(path.basename(file.name), 120) || saved,
      saved,
      mime: sniffed,
      size: file.data.length,
      copies: price.copies,
      pages: price.pages,
      colour: colour ? 'Colour' : 'B/W',
      rate: price.rate,
      price: price.total,
      status: ORDER_STATUS.PENDING,
      created: new Date().toISOString(),
      fileDeleted: false,
    };
    this.store.addOrder(order);
    this.logger.log?.(`[order] new #${order.tokenNo} ${id} ₹${order.price} ${order.colour} ${order.copies}x${order.pages}`);
    return this._json(res, 201, {
      id,
      token: token,
      tokenNo: order.tokenNo,
      price: order.price,
      rate: order.rate,
      copies: order.copies,
      pages: order.pages,
      colour: order.colour,
      status: order.status,
      shopName: order.shopName,
    });
  }

  _orderAction(req, res, id, action) {
    const order = this.store.getOrder(id);
    if (!order) return this._json(res, 404, { error: 'Order not found' });
    const allowed = {
      approve: [ORDER_STATUS.PENDING],
      reject: [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED],
      printed: [ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED],
      failed: [ORDER_STATUS.APPROVED],
      done: [ORDER_STATUS.PRINTED, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED],
    };
    if (!allowed[action].includes(order.status)) {
      return this._json(res, 409, { error: `Cannot ${action} an order that is ${order.status}` });
    }
    const patch = {};
    if (action === 'approve') patch.status = ORDER_STATUS.APPROVED;
    if (action === 'reject') {
      patch.status = ORDER_STATUS.REJECTED;
      patch.finishedAt = new Date().toISOString();
    }
    if (action === 'printed') {
      patch.status = ORDER_STATUS.PRINTED;
      patch.finishedAt = new Date().toISOString();
      patch.printedAt = patch.finishedAt;
    }
    if (action === 'failed') {
      patch.status = ORDER_STATUS.PRINT_FAILED;
      patch.printFailedAt = new Date().toISOString();
    }
    if (action === 'done') {
      patch.status = ORDER_STATUS.DONE;
      patch.finishedAt = order.finishedAt || new Date().toISOString();
    }
    const updated = this.store.updateOrder(id, patch);
    const { token, ...safe } = updated;
    return this._json(res, 200, safe);
  }

  _serveFile(req, res, rawName, url) {
    const name = path.basename(rawName);
    const order = this.store.orders.find((o) => o.saved === name);
    if (!order) return this._json(res, 404, { error: 'File not found' });
    const token = url.searchParams.get('token') || req.headers['x-shop-token'] || '';
    const isShop = safeEqual(token, this.store.getSettings().shopToken);
    const isOwner = safeEqual(token, order.token);
    if (!isShop && !isOwner) return this._json(res, 403, { error: 'Not allowed' });
    const file = this.store.filePath(name);
    if (!file || !fs.existsSync(file)) return this._json(res, 404, { error: 'File expired or removed' });
    const stat = fs.statSync(file);
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `${url.searchParams.get('dl') ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }
}

module.exports = { PrintServer, lanAddress };

// Persistent local store: shop settings, orders, uploaded files.
// Atomic JSON writes (tmp + rename + .bak), no data loss on power cut.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ORDER_STATUS, FINISHED_STATUSES, LIMITS, TRIAL_DAYS } = require('../shared/constants');

const DEFAULTS = {
  shopId: 'shop',
  shopName: 'My Print Shop',
  bwRate: 2,
  colourRate: 10,
  upiId: '',
  publicBaseUrl: '',
  theme: 'violet',
  darkMode: true,
  language: 'en',
  pinType: 'pin',
  pinHash: '',
  pinSalt: '',
  trialStartedAt: '',
  licenseKey: '',
  posterLang: 'hi',
  posterShowRates: true,
  posterShowUpi: true,
  posterSize: 'A4',
};

function atomicWriteJson(file, value) {
  const tmp = file + '.tmp';
  const bak = file + '.bak';
  const json = JSON.stringify(value, null, 2);
  fs.writeFileSync(tmp, json, 'utf8');
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, bak);
  } catch {
    /* backup is best effort */
  }
  fs.renameSync(tmp, file);
}

function readJsonSafe(file, fallback) {
  for (const candidate of [file, file + '.bak']) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      return parsed;
    } catch {
      continue;
    }
  }
  return fallback;
}

class Store {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.uploadsDir = path.join(dataDir, 'uploads');
    this.settingsFile = path.join(dataDir, 'settings.json');
    this.ordersFile = path.join(dataDir, 'orders.json');
    fs.mkdirSync(this.uploadsDir, { recursive: true });

    this.settings = { ...DEFAULTS, ...readJsonSafe(this.settingsFile, {}) };
    if (!this.settings.shopToken) this.settings.shopToken = crypto.randomBytes(24).toString('hex');
    if (!this.settings.trialStartedAt) this.settings.trialStartedAt = new Date().toISOString();
    this.orders = readJsonSafe(this.ordersFile, []);
    if (!Array.isArray(this.orders)) this.orders = [];
    this._flushSettings();
    this._flushOrders();
  }

  _flushSettings() {
    atomicWriteJson(this.settingsFile, this.settings);
  }

  _flushOrders() {
    atomicWriteJson(this.ordersFile, this.orders);
  }

  getSettings() {
    return { ...this.settings };
  }

  /** Settings that are safe to send to a UI/API (never hashes or tokens). */
  getSafeSettings() {
    const { shopToken, pinHash, pinSalt, licenseKey, ...safe } = this.settings;
    return safe;
  }

  // ---- app lock (PIN or password chosen by the shop) ----
  pinStatus() {
    return { enabled: !!this.settings.pinHash, type: this.settings.pinType || 'pin' };
  }

  setPin(type, secret) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(secret), salt, 32).toString('hex');
    this.settings.pinType = type === 'password' ? 'password' : 'pin';
    this.settings.pinSalt = salt;
    this.settings.pinHash = hash;
    this._flushSettings();
  }

  verifyPin(secret) {
    if (!this.settings.pinHash || !this.settings.pinSalt) return false;
    const hash = crypto.scryptSync(String(secret), this.settings.pinSalt, 32);
    const known = Buffer.from(this.settings.pinHash, 'hex');
    return hash.length === known.length && crypto.timingSafeEqual(hash, known);
  }

  clearPin() {
    this.settings.pinHash = '';
    this.settings.pinSalt = '';
    this.settings.pinType = 'pin';
    this._flushSettings();
  }

  // ---- trial / licence ----
  trialStatus() {
    const start = Date.parse(this.settings.trialStartedAt) || Date.now();
    const end = start + TRIAL_DAYS * 24 * 60 * 60 * 1000;
    const msLeft = end - Date.now();
    const daysLeft = Math.max(0, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
    return { active: msLeft > 0, daysLeft, expired: msLeft <= 0, startedAt: this.settings.trialStartedAt, trialDays: TRIAL_DAYS };
  }

  /** Public shop info for the customer page (never includes the shop token). */
  getPublicShop() {
    const s = this.settings;
    return { id: s.shopId, name: s.shopName, bw: s.bwRate, colour: s.colourRate, upiId: s.upiId || '', theme: s.theme, dark: s.darkMode };
  }

  updateSettings(patch = {}) {
    const allowed = ['shopName', 'bwRate', 'colourRate', 'upiId', 'publicBaseUrl', 'theme', 'darkMode', 'language', 'posterLang', 'posterShowRates', 'posterShowUpi', 'posterSize'];
    for (const key of allowed) {
      if (patch[key] === undefined) continue;
      if (key === 'bwRate' || key === 'colourRate') {
        const n = Number(patch[key]);
        if (Number.isFinite(n) && n >= 0 && n <= 1000) this.settings[key] = n;
      } else if (key === 'darkMode' || key === 'posterShowRates' || key === 'posterShowUpi') {
        this.settings[key] = !!patch[key];
      } else if (key === 'upiId') {
        const v = String(patch[key] || '').trim();
        if (!v || /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(v)) this.settings.upiId = v;
      } else if (typeof patch[key] === 'string') {
        this.settings[key] = patch[key].slice(0, 300);
      }
    }
    this._flushSettings();
    return this.getSettings();
  }

  addOrder(order) {
    // Daily token number so paper and customer can be matched at the counter.
    const today = new Date().toISOString().slice(0, 10);
    if (this.settings.tokenDate !== today) {
      this.settings.tokenDate = today;
      this.settings.tokenSeq = 0;
      this._flushSettings();
    }
    this.settings.tokenSeq = (this.settings.tokenSeq || 0) + 1;
    this._flushSettings();
    order.tokenNo = this.settings.tokenSeq;
    this.orders.push(order);
    // Keep the file bounded; oldest finished orders fall off first.
    if (this.orders.length > 5000) {
      const finished = this.orders.filter((o) => FINISHED_STATUSES.includes(o.status));
      const drop = new Set(finished.slice(0, this.orders.length - 5000).map((o) => o.id));
      this.orders = this.orders.filter((o) => !drop.has(o.id));
    }
    this._flushOrders();
    return order;
  }

  getOrder(id) {
    return this.orders.find((o) => o.id === id) || null;
  }

  updateOrder(id, patch) {
    const o = this.getOrder(id);
    if (!o) return null;
    Object.assign(o, patch, { updatedAt: new Date().toISOString() });
    this._flushOrders();
    return o;
  }

  listOrders() {
    return this.orders.slice().reverse();
  }

  filePath(saved) {
    const base = path.basename(String(saved || ''));
    if (!base || base !== saved) return null;
    const full = path.join(this.uploadsDir, base);
    return full.startsWith(path.resolve(this.uploadsDir) + path.sep) ? full : null;
  }

  deleteOrderFile(order) {
    if (!order || !order.saved) return false;
    const p = this.filePath(order.saved);
    try {
      if (p && fs.existsSync(p)) {
        fs.unlinkSync(p);
        return true;
      }
    } catch {
      /* retried on next sweep */
    }
    return false;
  }

  /** Remove old files and prune ancient order records. Returns count removed. */
  sweepFiles() {
    const now = Date.now();
    let removed = 0;
    for (const o of this.orders) {
      if (!o.saved || o.fileDeleted) continue;
      const finished = FINISHED_STATUSES.includes(o.status);
      const finishedAt = o.finishedAt ? Date.parse(o.finishedAt) : 0;
      const created = Date.parse(o.created || '') || 0;
      const expired = finished && finishedAt && now - finishedAt > LIMITS.FILE_TTL_AFTER_PRINT_MS;
      const stale = !finished && created && now - created > LIMITS.FILE_MAX_AGE_MS;
      if (expired || stale) {
        if (this.deleteOrderFile(o)) {
          o.fileDeleted = true;
          removed += 1;
        }
        if (stale && o.status === ORDER_STATUS.PENDING) {
          o.status = ORDER_STATUS.REJECTED;
          o.rejectedReason = 'expired';
        }
      }
    }
    // Orphan files (crash between file write and order save).
    try {
      for (const name of fs.readdirSync(this.uploadsDir)) {
        const full = path.join(this.uploadsDir, name);
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > LIMITS.FILE_MAX_AGE_MS && !this.orders.some((o) => o.saved === name && !o.fileDeleted)) {
          fs.unlinkSync(full);
          removed += 1;
        }
      }
    } catch {
      /* ignore */
    }
    const cutoff = now - LIMITS.ORDER_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const before = this.orders.length;
    this.orders = this.orders.filter((o) => (Date.parse(o.created || '') || now) > cutoff || !FINISHED_STATUSES.includes(o.status));
    if (removed || this.orders.length !== before) this._flushOrders();
    return removed;
  }
}

module.exports = { Store, DEFAULTS };

// Persistent local store: shop settings, orders, uploaded files.
// Atomic JSON writes (tmp + rename + .bak), no data loss on power cut.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ORDER_STATUS, FINISHED_STATUSES, LIMITS, TRIAL_DAYS, PAYMENT_MODES, LANGUAGES } = require('../shared/constants');
const { isValidUpiId } = require('./security');

const POSTER_TEMPLATES = Object.freeze(['neon', 'brutal', 'campus', 'hologram', 'standee', 'inksaver', 'bold', 'split', 'minimal']);
const POSTER_LANGS = Object.freeze(['hi', 'en', 'bilingual', 'te']);
const QR_STYLES = Object.freeze(['square', 'dots', 'rounded', 'diamond']);
const QR_EYES = Object.freeze(['sharp', 'rounded', 'leaf']);
const DEFAULT_STAFF_PERMISSIONS = Object.freeze({ khata: false, reports: false, settings: false, refunds: false });
const DISPLAY_FONT_SCALES = Object.freeze(['normal', 'large']);

function normalizeStaffPermissions(raw) {
  const p = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    khata: !!p.khata,
    reports: !!p.reports,
    settings: !!p.settings,
    refunds: !!p.refunds,
  };
}

const ALLOWED_SETTINGS_KEYS = Object.freeze([
  'shopName', 'bwRate', 'colourRate', 'idRate', 'photoRate',
  'finishBinding', 'finishLamination', 'finishStaple', 'finishPhotoPaper',
  'tierAfter', 'tierBwRate', 'tierColourRate', 'upiId', 'publicBaseUrl',
  'theme', 'darkMode', 'language',
  'posterLang', 'posterTemplate', 'posterColor', 'posterTitle', 'posterSubtitle',
  'posterShowRates', 'posterShowUpi', 'posterShowBrand', 'posterSize',
  'qrStyle', 'qrEye', 'qrBadge', 'qrMode',
  'staffPermissions', 'shopWhatsapp',
  'displayBanner', 'displayChime', 'displayFontScale', 'displayShowUpi', 'displayCounterLabel',
]);

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DEFAULTS = {
  shopId: 'shop',
  shopName: 'My Print Shop',
  bwRate: 2,
  colourRate: 10,
  idRate: 0,
  photoRate: 0,
  finishBinding: 0,
  finishLamination: 0,
  finishStaple: 0,
  finishPhotoPaper: 0,
  tierAfter: 0,
  tierBwRate: 0,
  tierColourRate: 0,
  upiId: '',
  shopWhatsapp: '',
  publicBaseUrl: '',
  theme: 'violet',
  darkMode: true,
  language: 'en',
  pinType: 'pin',
  pinHash: '',
  pinSalt: '',
  staffPinHash: '',
  staffPinSalt: '',
  staffPermissions: { ...DEFAULT_STAFF_PERMISSIONS },
  trialStartedAt: '',
  licenseKey: '',
  displayBanner: '',
  displayChime: true,
  displayFontScale: 'normal',
  displayShowUpi: false,
  displayCounterLabel: 'Main Counter',
  posterLang: 'hi',
  posterTemplate: 'standee',
  posterColor: '#4F46E5',
  posterTitle: '',
  posterSubtitle: '',
  posterShowRates: true,
  posterShowUpi: true,
  posterShowBrand: true,
  posterSize: 'A4',
  qrStyle: 'rounded',
  qrEye: 'rounded',
  qrBadge: '',
  qrMode: '',
};

function atomicWriteJson(file, value) {
  const tmp = file + '.tmp';
  const bak = file + '.bak';
  const buf = Buffer.from(JSON.stringify(value, null, 2), 'utf8');
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    let offset = 0;
    while (offset < buf.length) {
      offset += fs.writeSync(fd, buf, offset, buf.length - offset);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    if (fs.existsSync(file)) fs.copyFileSync(file, bak);
  } catch {
    /* backup is best effort */
  }
  fs.renameSync(tmp, file);
}

function readJsonSafe(file, fallback, validate) {
  let sawFile = false;
  for (const candidate of [file, file + '.bak']) {
    try {
      if (!fs.existsSync(candidate)) continue;
      sawFile = true;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (validate && !validate(parsed)) continue;
      return parsed;
    } catch {
      continue;
    }
  }
  if (sawFile) {
    const ts = Date.now();
    for (const candidate of [file, file + '.bak']) {
      try {
        if (fs.existsSync(candidate)) fs.renameSync(candidate, `${candidate}.corrupt-${ts}`);
      } catch {
        /* best effort to preserve corrupt evidence */
      }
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

    this.settings = {
      ...DEFAULTS,
      ...readJsonSafe(this.settingsFile, {}, (v) => v && typeof v === 'object' && !Array.isArray(v)),
    };
    this.settings.staffPermissions = normalizeStaffPermissions(this.settings.staffPermissions);
    if (!this.settings.shopToken) this.settings.shopToken = crypto.randomBytes(24).toString('hex');
    if (!this.settings.trialStartedAt) this.settings.trialStartedAt = new Date().toISOString();
    this.orders = readJsonSafe(this.ordersFile, [], (v) => Array.isArray(v));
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
    return {
      ...this.settings,
      staffPermissions: normalizeStaffPermissions(this.settings.staffPermissions),
      staffLockEnabled: !!this.settings.staffPinHash,
    };
  }

  /** Settings that are safe to send to a UI/API (never hashes or tokens). */
  getSafeSettings() {
    const { shopToken, pinHash, pinSalt, staffPinHash, staffPinSalt, licenseKey, ...safe } = this.settings;
    return {
      ...safe,
      staffPermissions: normalizeStaffPermissions(safe.staffPermissions),
      staffLockEnabled: !!staffPinHash,
    };
  }

  // ---- app lock (PIN or password chosen by the shop) ----
  pinStatus() {
    return {
      enabled: !!this.settings.pinHash,
      type: this.settings.pinType || 'pin',
      staffEnabled: !!this.settings.staffPinHash,
    };
  }

  setPin(type, secret) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(secret), salt, 32).toString('hex');
    this.settings.pinType = type === 'password' ? 'password' : 'pin';
    this.settings.pinSalt = salt;
    this.settings.pinHash = hash;
    this._flushSettings();
  }

  setStaffPin(secret) {
    const s = String(secret ?? '');
    if (!s) throw new Error('Staff PIN must not be empty');
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(s, salt, 32).toString('hex');
    this.settings.staffPinSalt = salt;
    this.settings.staffPinHash = hash;
    this._flushSettings();
  }

  clearStaffPin() {
    this.settings.staffPinHash = '';
    this.settings.staffPinSalt = '';
    this._flushSettings();
  }

  _verifyScrypt(secret, hashHex, saltHex) {
    if (!hashHex || !saltHex) return false;
    const hash = crypto.scryptSync(String(secret), saltHex, 32);
    const known = Buffer.from(hashHex, 'hex');
    return hash.length === known.length && crypto.timingSafeEqual(hash, known);
  }

  verifyPin(secret) {
    return this._verifyScrypt(secret, this.settings.pinHash, this.settings.pinSalt);
  }

  verifyRolePin(secret) {
    if (this._verifyScrypt(secret, this.settings.pinHash, this.settings.pinSalt)) {
      return { ok: true, role: 'owner' };
    }
    if (this._verifyScrypt(secret, this.settings.staffPinHash, this.settings.staffPinSalt)) {
      return {
        ok: true,
        role: 'staff',
        permissions: normalizeStaffPermissions(this.settings.staffPermissions),
      };
    }
    return { ok: false, role: null };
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
    return {
      id: s.shopId,
      name: s.shopName,
      bw: s.bwRate,
      colour: s.colourRate,
      upiId: s.upiId || '',
      whatsapp: s.shopWhatsapp || '',
      theme: s.theme,
      dark: s.darkMode,
      finishing: {
        binding: s.finishBinding || 0,
        lamination: s.finishLamination || 0,
        staple: s.finishStaple || 0,
        photoPaper: s.finishPhotoPaper || 0,
      },
      tiers: {
        after: s.tierAfter || 0,
        bw: s.tierBwRate || 0,
        colour: s.tierColourRate || 0,
      },
      displayBanner: s.displayBanner || '',
      displayChime: s.displayChime !== false,
      displayFontScale: s.displayFontScale === 'large' ? 'large' : 'normal',
      displayShowUpi: !!s.displayShowUpi,
      displayCounterLabel: s.displayCounterLabel ?? 'Main Counter',
    };
  }

  updateSettings(patch = {}) {
    for (const key of ALLOWED_SETTINGS_KEYS) {
      if (patch[key] === undefined) continue;
      if (key === 'qrMode') {
        const mode = String(patch[key] || '').trim().toLowerCase();
        if (mode === '' || mode === 'cloud' || mode === 'lan' || mode === 'both') this.settings.qrMode = mode;
      } else if (key === 'qrStyle') {
        const s = String(patch[key] || '').trim().toLowerCase();
        if (QR_STYLES.includes(s)) this.settings.qrStyle = s;
      } else if (key === 'qrEye') {
        const e = String(patch[key] || '').trim().toLowerCase();
        if (QR_EYES.includes(e)) this.settings.qrEye = e;
      } else if (key === 'qrBadge') {
        this.settings.qrBadge = String(patch[key] || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().toUpperCase().slice(0, 6);
      } else if (key === 'posterLang') {
        const l = String(patch[key] || '').trim().toLowerCase();
        if (POSTER_LANGS.includes(l)) this.settings.posterLang = l;
      } else if (key === 'posterTemplate') {
        const t = String(patch[key] || '').trim().toLowerCase();
        if (POSTER_TEMPLATES.includes(t)) this.settings.posterTemplate = t;
      } else if (key === 'language') {
        const l = String(patch[key] || '').trim().toLowerCase();
        if (LANGUAGES.includes(l)) this.settings.language = l;
      } else if (key === 'bwRate' || key === 'colourRate') {
        const n = Number(patch[key]);
        if (Number.isFinite(n) && n >= 0 && n <= 1000) this.settings[key] = n;
      } else if (key === 'tierAfter') {
        const n = Number(patch[key]);
        if (Number.isFinite(n) && n >= 0 && n <= 10000) this.settings.tierAfter = Math.round(n);
      } else if (key === 'idRate' || key === 'photoRate' || key === 'tierBwRate' || key === 'tierColourRate' || key.startsWith('finish')) {
        const n = Number(patch[key]);
        if (Number.isFinite(n) && n >= 0 && n <= 100000) this.settings[key] = Math.round(n * 100) / 100;
      } else if (key === 'darkMode' || key === 'posterShowRates' || key === 'posterShowUpi' || key === 'posterShowBrand' || key === 'displayChime' || key === 'displayShowUpi') {
        this.settings[key] = !!patch[key];
      } else if (key === 'displayFontScale') {
        const fs = String(patch[key] || '').trim().toLowerCase();
        if (DISPLAY_FONT_SCALES.includes(fs)) this.settings.displayFontScale = fs;
      } else if (key === 'displayBanner') {
        this.settings.displayBanner = String(patch[key] ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 140);
      } else if (key === 'displayCounterLabel') {
        const lbl = String(patch[key] ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40);
        this.settings.displayCounterLabel = lbl || 'Main Counter';
      } else if (key === 'staffPermissions') {
        if (patch[key] && typeof patch[key] === 'object' && !Array.isArray(patch[key])) {
          this.settings.staffPermissions = normalizeStaffPermissions(patch[key]);
        }
      } else if (key === 'posterColor') {
        const c = String(patch[key] || '').trim();
        if (/^#[0-9a-fA-F]{6}$/.test(c)) this.settings.posterColor = c.toUpperCase();
      } else if (key === 'shopWhatsapp') {
        this.settings.shopWhatsapp = String(patch[key] || '').replace(/\D+/g, '').slice(0, 15);
      } else if (key === 'upiId') {
        const v = String(patch[key] || '').trim();
        if (!v || isValidUpiId(v)) this.settings.upiId = v;
      } else if (typeof patch[key] === 'string') {
        this.settings[key] = patch[key].slice(0, 300);
      }
    }
    this._flushSettings();
    return this.getSettings();
  }

  addOrder(order) {
    // Daily token number (local shop date) so paper and customer can be matched at the counter.
    const today = localDateKey();
    if (this.settings.tokenDate !== today) {
      this.settings.tokenDate = today;
      this.settings.tokenSeq = 0;
    }
    this.settings.tokenSeq = (this.settings.tokenSeq || 0) + 1;
    this._flushSettings();
    order.tokenNo = this.settings.tokenSeq;
    this.orders.push(order);
    this._enforceOrderCap();
    this._flushOrders();
    return order;
  }

  _enforceOrderCap() {
    // Keep the file bounded; oldest finished orders fall off first.
    if (this.orders.length > 5000) {
      const finished = this.orders.filter((o) => FINISHED_STATUSES.includes(o.status));
      const drop = new Set(finished.slice(0, this.orders.length - 5000).map((o) => o.id));
      this.orders = this.orders.filter((o) => !drop.has(o.id));
    }
  }

  /** Insert or update a cloud-originated order without mutating local LAN tokenSeq. */
  upsertCloudOrder(order) {
    const existing = this.orders.find(
      (o) => o.id === order.id || (order.cloudOrderId && o.cloudOrderId === order.cloudOrderId)
    );
    const nowIso = new Date().toISOString();
    const normalizedItems = Array.isArray(order.items)
      ? order.items.map((it) => ({ ...it, photoEnhance: !!it.photoEnhance }))
      : order.items;
    if (existing) {
      const preserved = {
        id: existing.id,
        token: existing.token,
        created: existing.created || order.created,
        tokenNo: order.tokenNo || existing.tokenNo,
        source: 'cloud',
        cloudOrderId: order.cloudOrderId || existing.cloudOrderId,
        paymentMethod: existing.paymentMethod || (PAYMENT_MODES.includes(order.paymentMethod) ? order.paymentMethod : 'counter'),
        khataCustomerId: existing.khataCustomerId || order.khataCustomerId || '',
        khataCustomerName: existing.khataCustomerName || order.khataCustomerName || '',
        printerTarget: existing.printerTarget || order.printerTarget || '',
        refundAmount: order.refundAmount !== undefined ? (Number(order.refundAmount) || 0) : (existing.refundAmount || 0),
        reprintTotal: order.reprintTotal !== undefined ? (Number(order.reprintTotal) || 0) : (existing.reprintTotal || 0),
        reprintCount: order.reprintCount !== undefined ? (Number(order.reprintCount) || 0) : (existing.reprintCount || 0),
        refundNote: order.refundNote !== undefined ? order.refundNote : (existing.refundNote || ''),
        refundedAt: order.refundedAt || existing.refundedAt || '',
      };
      Object.assign(existing, order, { items: normalizedItems }, preserved, { updatedAt: nowIso });
      this._flushOrders();
      return { order: existing, inserted: false };
    }
    const next = {
      ...order,
      items: normalizedItems,
      source: 'cloud',
      tokenNo: order.tokenNo || 0,
      paymentMethod: PAYMENT_MODES.includes(order.paymentMethod) ? order.paymentMethod : 'counter',
      khataCustomerId: order.khataCustomerId || '',
      khataCustomerName: order.khataCustomerName || '',
      printerTarget: order.printerTarget || '',
      updatedAt: order.updatedAt || nowIso,
    };
    this.orders.push(next);
    this._enforceOrderCap();
    this._flushOrders();
    return { order: next, inserted: true };
  }

  /** Move any orders left in Approved after an unclean shutdown to PrintFailed so shop can retry. */
  recoverInterruptedOrders() {
    const nowIso = new Date().toISOString();
    const recovered = [];
    for (const o of this.orders) {
      if (o.status === ORDER_STATUS.APPROVED) {
        o.status = ORDER_STATUS.PRINT_FAILED;
        o.crashRecoveredAt = nowIso;
        o.printFailedAt = nowIso;
        o.updatedAt = nowIso;
        recovered.push(o);
      }
    }
    if (recovered.length) this._flushOrders();
    return recovered;
  }

  getQrMode(branchId) {
    if (!branchId) return 'lan';
    if (this.settings.qrMode === 'both') return 'both';
    return this.settings.qrMode === 'lan' ? 'lan' : 'cloud';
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

  // Money-back recorded at the counter. Adds to refundAmount (drawer tally reads it).
  recordRefund(id, amount) {
    const o = this.getOrder(id);
    if (!o) return null;
    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    if (!(amt > 0)) throw new Error('Refund amount sahi nahi hai');
    o.refundAmount = Math.round(((Number(o.refundAmount) || 0) + amt) * 100) / 100;
    o.refundedAt = new Date().toISOString();
    o.updatedAt = o.refundedAt;
    this._flushOrders();
    return o;
  }

  // A successful reprint adds the order price to reprintTotal + bumps the count.
  recordReprint(id) {
    const o = this.getOrder(id);
    if (!o) return null;
    o.reprintTotal = Math.round(((Number(o.reprintTotal) || 0) + (Number(o.price) || 0)) * 100) / 100;
    o.reprintCount = (Number(o.reprintCount) || 0) + 1;
    o.updatedAt = new Date().toISOString();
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
    if (!order) return 0;
    const names = new Set();
    if (order.saved) names.add(order.saved);
    if (Array.isArray(order.items)) {
      for (const it of order.items) {
        if (it && it.saved) names.add(it.saved);
      }
    }
    let count = 0;
    for (const saved of names) {
      const p = this.filePath(saved);
      try {
        if (p && fs.existsSync(p)) {
          fs.unlinkSync(p);
          count += 1;
        }
        // Edited images keep a .bak next to the file; delete it with the order.
        if (p && fs.existsSync(p + '.bak')) fs.unlinkSync(p + '.bak');
      } catch {
        /* retried on next sweep */
      }
    }
    if (Array.isArray(order.items)) {
      for (const it of order.items) {
        const p = it?.saved ? this.filePath(it.saved) : null;
        if (!p || !fs.existsSync(p)) it.fileDeleted = true;
      }
    }
    return count;
  }

  /** Remove old files and prune ancient order records. Returns count removed. */
  sweepFiles() {
    const now = Date.now();
    let removed = 0;
    for (const o of this.orders) {
      if (o.fileDeleted) continue;
      if (!o.saved && !(Array.isArray(o.items) && o.items.length)) continue;
      const finished = FINISHED_STATUSES.includes(o.status);
      const finishedAt = o.finishedAt ? Date.parse(o.finishedAt) : 0;
      const created = Date.parse(o.created || '') || 0;
      const expired = finished && finishedAt && now - finishedAt > LIMITS.FILE_TTL_AFTER_PRINT_MS;
      const stale = o.status === ORDER_STATUS.PENDING && created && now - created > LIMITS.FILE_MAX_AGE_MS;
      if (expired || stale) {
        const count = this.deleteOrderFile(o);
        if (count > 0) removed += count;
        const anyLeft = (o.saved && fs.existsSync(this.filePath(o.saved) || '')) ||
          (Array.isArray(o.items) && o.items.some((it) => it?.saved && fs.existsSync(this.filePath(it.saved) || '')));
        if (!anyLeft) o.fileDeleted = true;
        if (stale && o.status === ORDER_STATUS.PENDING) {
          o.status = ORDER_STATUS.REJECTED;
          o.rejectedReason = 'expired';
        }
      }
    }
    // Orphan files (crash between file write and order save).
    const activeNames = new Set();
    for (const o of this.orders) {
      if (o.fileDeleted) continue;
      if (o.saved) activeNames.add(o.saved);
      if (Array.isArray(o.items)) for (const it of o.items) if (it?.saved) activeNames.add(it.saved);
    }
    try {
      for (const name of fs.readdirSync(this.uploadsDir)) {
        const full = path.join(this.uploadsDir, name);
        const stat = fs.statSync(full);
        if (now - stat.mtimeMs > LIMITS.FILE_MAX_AGE_MS && !activeNames.has(name)) {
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

module.exports = { Store, DEFAULTS, ALLOWED_SETTINGS_KEYS, atomicWriteJson, readJsonSafe };

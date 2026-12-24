// Persistent local store: shop settings, orders, uploaded files.
// Atomic JSON writes (tmp + rename + .bak), no data loss on power cut.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ORDER_STATUS, FINISHED_STATUSES, MULTI_COUNTER, LIMITS, TRIAL_DAYS, PAYMENT_MODES, LANGUAGES } = require('../shared/constants');
const { isValidUpiId } = require('./security');

const POSTER_TEMPLATES = Object.freeze(['neon', 'brutal', 'campus', 'hologram', 'standee', 'inksaver', 'bold', 'split', 'minimal']);
const POSTER_LANGS = Object.freeze(['hi', 'en', 'bilingual', 'te']);
const QR_STYLES = Object.freeze(['square', 'dots', 'rounded', 'diamond']);
const QR_EYES = Object.freeze(['sharp', 'rounded', 'leaf']);
const DEFAULT_STAFF_PERMISSIONS = Object.freeze({ khata: false, reports: false, settings: false, refunds: false });
const DISPLAY_FONT_SCALES = Object.freeze(['normal', 'large']);

function sanitizePairedCounters(list) {
  if (!Array.isArray(list)) return [];
  return list.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry;
    const { tokenHash, ...rest } = entry;
    return { ...rest };
  });
}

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
  'counterName', 'bwPrinterLabel', 'colourPrinterLabel',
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
  counterName: 'Counter 1',
  bwPrinterLabel: '',
  colourPrinterLabel: '',
  counterRole: 'primary',
  primaryUrl: '',
  deviceId: '',
  pairedCounterId: '',
  pairedCounterToken: '',
  pairedCounters: [],
  manualTakeover: false,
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
    this.settings.counterRole = this.settings.counterRole === 'secondary' ? 'secondary' : 'primary';
    if (!this.settings.deviceId) this.settings.deviceId = 'dev-' + crypto.randomBytes(8).toString('hex');
    this.settings.pairedCounters = Array.isArray(this.settings.pairedCounters)
      ? this.settings.pairedCounters.map((e) => (e && typeof e === 'object' ? { ...e } : e))
      : [];
    this.settings.manualTakeover = !!this.settings.manualTakeover;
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
      pairedCounters: Array.isArray(this.settings.pairedCounters)
        ? this.settings.pairedCounters.map((e) => (e && typeof e === 'object' ? { ...e } : e))
        : [],
      staffPermissions: normalizeStaffPermissions(this.settings.staffPermissions),
      staffLockEnabled: !!this.settings.staffPinHash,
    };
  }

  /** Settings that are safe to send to a UI/API (never hashes or tokens). */
  getSafeSettings() {
    const {
      shopToken,
      pinHash,
      pinSalt,
      staffPinHash,
      staffPinSalt,
      licenseKey,
      pairedCounterToken,
      pairedCounters,
      ...safe
    } = this.settings;
    return {
      ...safe,
      hasPairedToken: !!pairedCounterToken,
      pairedCounters: sanitizePairedCounters(pairedCounters),
      staffPermissions: normalizeStaffPermissions(safe.staffPermissions),
      staffLockEnabled: !!staffPinHash,
    };
  }

  // ---- multi-counter pairing & takeover persistence ----
  upsertPairedCounter({ deviceId, counterId = '', counterName = '', tokenHash, pairedAt, lastSeenAt } = {}) {
    this.settings.pairedCounters = Array.isArray(this.settings.pairedCounters)
      ? this.settings.pairedCounters.map((e) => (e && typeof e === 'object' ? { ...e } : e))
      : [];
    const cleanDev = String(deviceId || '').trim();
    if (!cleanDev) throw new Error('deviceId is required');
    const nowIso = new Date().toISOString();
    let entry = this.settings.pairedCounters.find((e) => e && e.deviceId === cleanDev);
    if (entry) {
      if (counterId) entry.counterId = counterId;
      entry.counterName = String(counterName || '').trim() || entry.counterName || entry.counterId;
      if (tokenHash) entry.tokenHash = tokenHash;
      entry.pairedAt = pairedAt || nowIso;
      entry.lastSeenAt = lastSeenAt || nowIso;
      entry.revoked = false;
      entry.revokedAt = '';
    } else {
      let assignedId = String(counterId || '').trim();
      if (!assignedId) {
        const usedIds = new Set(this.settings.pairedCounters.map((e) => e && e.counterId).filter(Boolean));
        let idx = 2;
        while (usedIds.has(`counter-${idx}`)) idx += 1;
        assignedId = `counter-${idx}`;
      }
      entry = {
        deviceId: cleanDev,
        counterId: assignedId,
        counterName: String(counterName || '').trim() || assignedId,
        tokenHash: String(tokenHash || ''),
        pairedAt: pairedAt || nowIso,
        lastSeenAt: lastSeenAt || nowIso,
        revoked: false,
        revokedAt: '',
      };
      this.settings.pairedCounters.push(entry);
    }
    this._flushSettings();
    return { ...entry };
  }

  revokePairedCounter(deviceId, now = Date.now()) {
    if (!Array.isArray(this.settings.pairedCounters)) return null;
    const cleanDev = String(deviceId || '').trim();
    if (!cleanDev) return null;
    const entry = this.settings.pairedCounters.find((e) => e && e.deviceId === cleanDev);
    if (!entry) return null;
    entry.revoked = true;
    entry.revokedAt = new Date(now).toISOString();
    this._flushSettings();
    return { ...entry };
  }

  touchPairedCounter(deviceOrCounterId, patch = {}, now = Date.now()) {
    if (!Array.isArray(this.settings.pairedCounters)) return null;
    const target = String(deviceOrCounterId || '').trim();
    if (!target) return null;
    const entry = this.settings.pairedCounters.find(
      (e) => e && !e.revoked && (e.deviceId === target || e.counterId === target)
    );
    if (!entry) return null;
    entry.lastSeenAt = new Date(now).toISOString();
    const nextName = String(patch.counterName || '').replace(/[\x00-\x1f\x7f<>]/g, ' ').trim().slice(0, 40);
    if (nextName) entry.counterName = nextName;
    this._flushSettings();
    return { ...entry };
  }

  setSecondaryPairing({ primaryUrl, pairedCounterId, pairedCounterToken, counterName, manualTakeover = false } = {}) {
    this.settings.counterRole = 'secondary';
    this.settings.primaryUrl = String(primaryUrl || '').trim().replace(/\/+$/, '');
    this.settings.pairedCounterId = String(pairedCounterId || '').trim();
    this.settings.pairedCounterToken = String(pairedCounterToken || '').trim();
    this.settings.manualTakeover = !!manualTakeover;
    if (counterName) {
      const cleanName = String(counterName).replace(/[\x00-\x1f\x7f<>]/g, ' ').trim().slice(0, 40);
      if (cleanName) this.settings.counterName = cleanName;
    }
    this._flushSettings();
    return this.getSafeSettings();
  }

  clearSecondaryPairing() {
    this.settings.counterRole = 'primary';
    this.settings.primaryUrl = '';
    this.settings.pairedCounterId = '';
    this.settings.pairedCounterToken = '';
    this.settings.manualTakeover = false;
    this._flushSettings();
    return this.getSafeSettings();
  }

  setManualTakeover(val) {
    this.settings.manualTakeover = !!val;
    this._flushSettings();
    return this.getSafeSettings();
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
      } else if (key === 'counterName') {
        const lbl = String(patch[key] ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40);
        this.settings.counterName = lbl || 'Counter 1';
      } else if (key === 'bwPrinterLabel' || key === 'colourPrinterLabel') {
        this.settings[key] = String(patch[key] ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60);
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

  /** Insert or update a LAN-synced order from Primary into Secondary without mutating local tokenSeq. */
  upsertLanOrder(remoteOrder) {
    if (!remoteOrder || typeof remoteOrder !== 'object' || !remoteOrder.id) {
      throw new Error('Valid remoteOrder with id is required');
    }
    const existing = this.orders.find((o) => o.id === remoteOrder.id);
    const nowIso = new Date().toISOString();
    const normalizedItems = Array.isArray(remoteOrder.items)
      ? remoteOrder.items.map((it) => ({ ...it, photoEnhance: !!it.photoEnhance }))
      : remoteOrder.items;
    if (existing) {
      const preserved = {
        id: existing.id,
        token: existing.token || '',
        created: existing.created || remoteOrder.created || nowIso,
        tokenNo: remoteOrder.tokenNo !== undefined ? remoteOrder.tokenNo : existing.tokenNo,
        source: 'lan',
        assignedCounterId: remoteOrder.assignedCounterId !== undefined ? remoteOrder.assignedCounterId : (existing.assignedCounterId || ''),
        assignedCounterName: remoteOrder.assignedCounterName !== undefined ? remoteOrder.assignedCounterName : (existing.assignedCounterName || ''),
        assignedPrinterLabel: remoteOrder.assignedPrinterLabel !== undefined ? remoteOrder.assignedPrinterLabel : (existing.assignedPrinterLabel || ''),
      };
      Object.assign(existing, remoteOrder, { items: normalizedItems }, preserved, {
        updatedAt: remoteOrder.updatedAt || nowIso,
      });
      this._flushOrders();
      return { order: existing, inserted: false };
    }
    const next = {
      ...remoteOrder,
      items: normalizedItems,
      token: '',
      source: 'lan',
      tokenNo: remoteOrder.tokenNo || 0,
      paymentMethod: PAYMENT_MODES.includes(remoteOrder.paymentMethod) ? remoteOrder.paymentMethod : 'counter',
      khataCustomerId: remoteOrder.khataCustomerId || '',
      khataCustomerName: remoteOrder.khataCustomerName || '',
      printerTarget: remoteOrder.printerTarget || '',
      assignedCounterId: remoteOrder.assignedCounterId || '',
      assignedCounterName: remoteOrder.assignedCounterName || '',
      assignedPrinterLabel: remoteOrder.assignedPrinterLabel || '',
      updatedAt: remoteOrder.updatedAt || nowIso,
    };
    this.orders.push(next);
    this._enforceOrderCap();
    this._flushOrders();
    return { order: next, inserted: true };
  }

  /** Atomic single-winner claim lock for an order. */
  claimOrder(
    id,
    {
      deviceId,
      counterId = '',
      leaseMs = MULTI_COUNTER.CLAIM_LEASE_MS,
      startPrint = true,
      approve = false,
      allowNeedsReview = false,
      now = Date.now(),
    } = {}
  ) {
    const order = this.getOrder(id);
    if (!order) return { ok: false, status: 404, error: 'Order not found' };
    const claimable = [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED];
    if (allowNeedsReview) claimable.push(ORDER_STATUS.NEEDS_REVIEW);
    if (!claimable.includes(order.status)) {
      return {
        ok: false,
        status: 409,
        conflict: true,
        error: `Cannot claim an order that is ${order.status}`,
      };
    }
    const claimant = String(deviceId || '').trim();
    if (!claimant) {
      return { ok: false, status: 400, error: 'deviceId is required' };
    }
    const ttl = Math.max(1000, Number(leaseMs) || MULTI_COUNTER.CLAIM_LEASE_MS);
    const holder = String(order.lockedByDevice || '').trim();
    const lockedAtMs = order.lockedAt ? Date.parse(order.lockedAt) : 0;
    const activeLease = holder && Number.isFinite(lockedAtMs) && lockedAtMs > 0 && (now - lockedAtMs) < ttl;
    if (order.status !== ORDER_STATUS.NEEDS_REVIEW && activeLease && holder !== claimant) {
      return {
        ok: false,
        status: 409,
        conflict: true,
        error: 'Already claimed by another device',
        lockedBy: holder,
      };
    }
    const nowIso = new Date(now).toISOString();
    if (allowNeedsReview && order.status === ORDER_STATUS.NEEDS_REVIEW) {
      order.status = ORDER_STATUS.APPROVED;
      order.needsReviewAt = '';
      order.needsReviewReason = '';
    } else if (approve && order.status === ORDER_STATUS.PENDING) {
      order.status = ORDER_STATUS.APPROVED;
    }
    order.lockedByDevice = claimant;
    order.lockedAt = nowIso;
    if (counterId) order.claimedByCounterId = String(counterId).trim();
    if (startPrint !== false) order.printStartedAt = nowIso;
    order.updatedAt = nowIso;
    this._flushOrders();
    return { ok: true, status: 200, lockedBy: claimant, order };
  }

  /** Transition an Approved (or already needs_review) order to needs_review without deleting files. */
  markOrderNeedsReview(id, { reason = 'mid_print_interrupted', now = Date.now() } = {}) {
    const order = this.getOrder(id);
    if (!order) return { ok: false, status: 404, error: 'Order not found' };
    if (order.status !== ORDER_STATUS.APPROVED && order.status !== ORDER_STATUS.NEEDS_REVIEW) {
      return { ok: false, status: 409, error: `Cannot mark needs_review for an order that is ${order.status}` };
    }
    const nowIso = new Date(now).toISOString();
    order.status = ORDER_STATUS.NEEDS_REVIEW;
    order.needsReviewAt = order.needsReviewAt || nowIso;
    order.needsReviewReason = String(reason || '').trim() || 'mid_print_interrupted';
    order.printStartedAt = '';
    order.updatedAt = nowIso;
    this._flushOrders();
    return { ok: true, status: 200, order };
  }

  /** Move Approved jobs held by a dead/offline peer counter to needs_review (never auto-reprint). */
  recoverDeadHolderOrders(deadDeviceOrCounterId, now = Date.now()) {
    const target = String(deadDeviceOrCounterId || '').trim();
    if (!target) return [];
    const nowIso = new Date(now).toISOString();
    const recovered = [];
    for (const o of this.orders) {
      if (o.status !== ORDER_STATUS.APPROVED) continue;
      if (!o.printStartedAt && !o.lockedByDevice) continue;
      const matchesHolder =
        o.lockedByDevice === target ||
        o.claimedByCounterId === target ||
        (!o.lockedByDevice && o.assignedCounterId === target);
      if (!matchesHolder) continue;
      o.status = ORDER_STATUS.NEEDS_REVIEW;
      o.needsReviewAt = nowIso;
      o.needsReviewReason = 'holder_offline_mid_print';
      o.printStartedAt = '';
      o.updatedAt = nowIso;
      recovered.push(o);
    }
    if (recovered.length) this._flushOrders();
    return recovered;
  }

  /** Move any orders left in Approved after an unclean shutdown: mid-print claims -> needs_review, unstarted -> PrintFailed. */
  recoverInterruptedOrders() {
    const nowIso = new Date().toISOString();
    const recovered = [];
    for (const o of this.orders) {
      if (o.status === ORDER_STATUS.APPROVED) {
        if (o.printStartedAt || o.lockedByDevice) {
          o.status = ORDER_STATUS.NEEDS_REVIEW;
          o.needsReviewAt = nowIso;
          o.needsReviewReason = 'mid_print_interrupted';
          o.printStartedAt = '';
          o.updatedAt = nowIso;
          recovered.push(o);
        } else {
          o.status = ORDER_STATUS.PRINT_FAILED;
          o.crashRecoveredAt = nowIso;
          o.printFailedAt = nowIso;
          o.updatedAt = nowIso;
          recovered.push(o);
        }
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
      if (o.status === ORDER_STATUS.NEEDS_REVIEW) continue;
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

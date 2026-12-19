// Persistent Khata (regular customer credit book) store.
// Atomic JSON writes (tmp + rename + .bak + .corrupt-<ts> quarantine) matching store.js reliability.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { atomicWriteJson, readJsonSafe } = require('./store');

const MAX_ENTRIES_PER_CUSTOMER = 200;

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function cleanStr(value, max = 120) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, max);
}

function cleanPhone(value) {
  return String(value ?? '')
    .replace(/[^\d+\-\s()]/g, '')
    .trim()
    .slice(0, 24);
}

function normalizeEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const type = e.type === 'payment' ? 'payment' : 'charge';
  const amount = round2(e.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return {
    id: cleanStr(e.id, 32) || crypto.randomBytes(6).toString('hex'),
    type,
    amount,
    orderId: cleanStr(e.orderId, 32),
    tokenNo: Number(e.tokenNo) || 0,
    method: cleanStr(e.method, 24),
    note: cleanStr(e.note, 200),
    at: cleanStr(e.at, 40) || new Date().toISOString(),
  };
}

function normalizeCustomer(c) {
  if (!c || typeof c !== 'object') return null;
  const id = cleanStr(c.id, 40);
  const name = cleanStr(c.name, 80);
  if (!id || !name) return null;
  const entries = Array.isArray(c.entries)
    ? c.entries.map(normalizeEntry).filter(Boolean).slice(-MAX_ENTRIES_PER_CUSTOMER)
    : [];
  const totalBilled = round2(c.totalBilled);
  const totalPaid = round2(c.totalPaid);
  const balance = Number.isFinite(Number(c.balance)) ? round2(c.balance) : round2(totalBilled - totalPaid);
  return {
    id,
    name,
    phone: cleanPhone(c.phone),
    note: cleanStr(c.note, 200),
    balance,
    totalBilled,
    totalPaid,
    entries,
    updatedAt: cleanStr(c.updatedAt, 40) || new Date().toISOString(),
  };
}

class KhataStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.file = path.join(dataDir, 'khata.json');
    fs.mkdirSync(dataDir, { recursive: true });
    const raw = readJsonSafe(this.file, [], (v) => Array.isArray(v));
    this.customers = Array.isArray(raw) ? raw.map(normalizeCustomer).filter(Boolean) : [];
    this._flush();
  }

  _flush() {
    atomicWriteJson(this.file, this.customers);
  }

  _clone(c) {
    return {
      ...c,
      entries: c.entries.map((e) => ({ ...e })),
    };
  }

  list(q = '') {
    const needle = cleanStr(q, 80).toLowerCase();
    const filtered = needle
      ? this.customers.filter(
          (c) =>
            c.name.toLowerCase().includes(needle) ||
            c.phone.toLowerCase().includes(needle) ||
            c.note.toLowerCase().includes(needle) ||
            c.id.toLowerCase().includes(needle)
        )
      : this.customers;
    return filtered
      .slice()
      .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''))
      .map((c) => this._clone(c));
  }

  get(id) {
    const key = cleanStr(id, 40);
    const found = this.customers.find((c) => c.id === key);
    return found ? this._clone(found) : null;
  }

  hasOrderCharge(orderId) {
    const oid = cleanStr(orderId, 32);
    if (!oid) return false;
    return this.customers.some((c) => c.entries.some((e) => e.type === 'charge' && e.orderId === oid));
  }

  upsert({ id, name, phone, note } = {}) {
    const cleanId = cleanStr(id, 40).replace(/[^a-zA-Z0-9_-]/g, '');
    const cleanName = cleanStr(name, 80);
    const hasPhone = phone !== undefined;
    const hasNote = note !== undefined;
    const nowIso = new Date().toISOString();

    if (cleanId) {
      const existing = this.customers.find((c) => c.id === cleanId);
      if (existing) {
        if (cleanName) existing.name = cleanName;
        if (hasPhone) existing.phone = cleanPhone(phone);
        if (hasNote) existing.note = cleanStr(note, 200);
        existing.updatedAt = nowIso;
        this._flush();
        return this._clone(existing);
      }
    }

    if (!cleanName) {
      throw new Error('Customer name is required');
    }
    const next = {
      id: cleanId || crypto.randomBytes(8).toString('hex'),
      name: cleanName,
      phone: hasPhone ? cleanPhone(phone) : '',
      note: hasNote ? cleanStr(note, 200) : '',
      balance: 0,
      totalBilled: 0,
      totalPaid: 0,
      entries: [],
      updatedAt: nowIso,
    };
    this.customers.push(next);
    this._flush();
    return this._clone(next);
  }

  recordCharge(id, { amount, orderId = '', tokenNo = 0, note = '' } = {}) {
    const key = cleanStr(id, 40);
    const cust = this.customers.find((c) => c.id === key);
    if (!cust) throw new Error('Customer not found');
    const amt = round2(amount);
    if (!Number.isFinite(amt) || amt <= 0) throw new Error('Charge amount must be greater than 0');

    const cleanOrderId = cleanStr(orderId, 32);
    if (cleanOrderId && cust.entries.some((e) => e.type === 'charge' && e.orderId === cleanOrderId)) {
      return this._clone(cust);
    }

    const nowIso = new Date().toISOString();
    cust.totalBilled = round2(cust.totalBilled + amt);
    cust.balance = round2(cust.balance + amt);
    cust.entries.push({
      id: crypto.randomBytes(6).toString('hex'),
      type: 'charge',
      amount: amt,
      orderId: cleanOrderId,
      tokenNo: Number(tokenNo) || 0,
      method: 'khata',
      note: cleanStr(note, 200),
      at: nowIso,
    });
    if (cust.entries.length > MAX_ENTRIES_PER_CUSTOMER) {
      cust.entries = cust.entries.slice(-MAX_ENTRIES_PER_CUSTOMER);
    }
    cust.updatedAt = nowIso;
    this._flush();
    return this._clone(cust);
  }

  recordPayment(id, { amount, method = 'counter', note = '' } = {}) {
    const key = cleanStr(id, 40);
    const cust = this.customers.find((c) => c.id === key);
    if (!cust) throw new Error('Customer not found');
    const amt = round2(amount);
    if (!Number.isFinite(amt) || amt <= 0) throw new Error('Payment amount must be greater than 0');

    const cleanMethod = ['counter', 'upi', 'cash'].includes(String(method || '').toLowerCase())
      ? String(method).toLowerCase()
      : 'counter';
    const nowIso = new Date().toISOString();
    cust.totalPaid = round2(cust.totalPaid + amt);
    cust.balance = round2(cust.balance - amt);
    cust.entries.push({
      id: crypto.randomBytes(6).toString('hex'),
      type: 'payment',
      amount: amt,
      orderId: '',
      tokenNo: 0,
      method: cleanMethod,
      note: cleanStr(note, 200),
      at: nowIso,
    });
    if (cust.entries.length > MAX_ENTRIES_PER_CUSTOMER) {
      cust.entries = cust.entries.slice(-MAX_ENTRIES_PER_CUSTOMER);
    }
    cust.updatedAt = nowIso;
    this._flush();
    return this._clone(cust);
  }

  /** Total of settlement payments (`type: 'payment'`) recorded at/after cutoffMs (0 = all time). */
  paymentsSince(cutoffMs = 0) {
    const cutoff = Number(cutoffMs) || 0;
    let total = 0;
    for (const c of this.customers) {
      for (const e of c.entries) {
        if (e.type !== 'payment') continue;
        const at = Date.parse(e.at || '');
        if (!Number.isFinite(at) || at < cutoff) continue;
        total += Number(e.amount) || 0;
      }
    }
    return round2(total);
  }

  remove(id) {
    const key = cleanStr(id, 40);
    const before = this.customers.length;
    this.customers = this.customers.filter((c) => c.id !== key);
    if (this.customers.length !== before) {
      this._flush();
      return true;
    }
    return false;
  }
}

module.exports = { KhataStore };

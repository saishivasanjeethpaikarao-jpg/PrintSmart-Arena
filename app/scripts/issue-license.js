#!/usr/bin/env node
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX64_RE = /^[0-9a-f]{64}$/i;
const MACHINE_PREFIX_RE = /^[0-9a-f]{12,64}$/i;

// Public verification key only — NEVER put any private key in this repository.
const PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MCowBQYDK2VwAyEA4FKJeqq2Gm06VOMuSa0d1OBqjd3K8zPaF7J/dfHVLyI=',
  '-----END PUBLIC KEY-----',
].join('\n');

const PLANS = {
  '1m': { id: '1m', label: '1 Month', days: 30, mrp: 149, price: 149, save: 0 },
  '3m': { id: '3m', label: '3 Months', days: 90, mrp: 447, price: 399, save: 48 },
  '6m': { id: '6m', label: '6 Months', days: 180, mrp: 894, price: 699, save: 195 },
  '1y': { id: '1y', label: '1 Year', days: 365, mrp: 1788, price: 1199, save: 589 },
  'lifetime_offline': {
    id: 'lifetime_offline',
    label: 'Lifetime Offline',
    days: null,
    mrp: null,
    price: null,
    save: 0,
    offlineOnly: true,
  },
  'custom': { id: 'custom', label: 'Custom Plan', days: null, mrp: null, price: null, save: 0 },
};

const PLAN_ALIASES = {
  '1m': '1m',
  '1mo': '1m',
  '1month': '1m',
  'month': '1m',
  'monthly': '1m',
  '3m': '3m',
  '3mo': '3m',
  '3months': '3m',
  'quarter': '3m',
  'quarterly': '3m',
  '6m': '6m',
  '6mo': '6m',
  '6months': '6m',
  'halfyear': '6m',
  'half-year': '6m',
  '1y': '1y',
  '1yr': '1y',
  '1year': '1y',
  'year': '1y',
  'yearly': '1y',
  'annual': '1y',
  'lifetime': 'lifetime_offline',
  'lifetime_offline': 'lifetime_offline',
  'lifetime-offline': 'lifetime_offline',
  'offline': 'lifetime_offline',
  'custom': 'custom',
};

function normalizePlan(input) {
  const key = String(input || '').trim().toLowerCase();
  const resolved = PLAN_ALIASES[key];
  if (!resolved || !PLANS[resolved]) {
    throw new Error(
      `Invalid plan "${input}". Expected one of: ${Object.keys(PLANS).join(', ')}`,
    );
  }
  return resolved;
}

function defaultPrivKeyPath() {
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'PrintSmartArena', 'keys', 'ed25519-private.pkcs8.pem');
  }
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(base, 'printsmart-arena', 'keys', 'ed25519-private.pkcs8.pem');
}

function toPrivateKeyObject(privateKeyInput) {
  if (!privateKeyInput) {
    throw new Error('Missing Ed25519 private key');
  }
  if (privateKeyInput instanceof crypto.KeyObject) {
    return privateKeyInput;
  }
  const raw = String(privateKeyInput).replace(/\\n/g, '\n').trim();
  if (raw.includes('BEGIN PRIVATE KEY') || raw.includes('BEGIN EC PRIVATE KEY')) {
    return crypto.createPrivateKey(raw);
  }
  const der = Buffer.from(raw.replace(/\s+/g, ''), 'base64');
  return crypto.createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

function toPublicKeyObject(publicKeyInput) {
  if (!publicKeyInput) {
    return crypto.createPublicKey(PUBLIC_KEY_PEM);
  }
  if (publicKeyInput instanceof crypto.KeyObject) {
    return publicKeyInput;
  }
  const raw = String(publicKeyInput).replace(/\\n/g, '\n').trim();
  if (raw.includes('BEGIN PUBLIC KEY')) {
    return crypto.createPublicKey(raw);
  }
  const der = Buffer.from(raw.replace(/\s+/g, ''), 'base64');
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
}

function normalizeTargetMachine(machine) {
  const raw = String(machine || '').trim();
  if (!raw) {
    throw new Error('Machine hash/code or "*" is required for offline license keys');
  }
  if (raw === '*') return '*';
  const clean = raw.toLowerCase();
  if (!MACHINE_PREFIX_RE.test(clean)) {
    throw new Error(
      'Invalid --machine value: expected 64-hex hash, 12+ hex machine code, or "*"',
    );
  }
  return clean;
}

function signPayload(payload, privateKeyInput) {
  const body =
    typeof payload === 'string'
      ? Buffer.from(payload, 'utf8')
      : Buffer.isBuffer(payload)
        ? payload
        : Buffer.from(JSON.stringify(payload), 'utf8');
  const keyObj = toPrivateKeyObject(privateKeyInput);
  const sig = crypto.sign(null, body, keyObj);
  return {
    body,
    payload: body.toString('base64'),
    sig: sig.toString('base64'),
    payloadB64Url: body.toString('base64url'),
    sigB64Url: sig.toString('base64url'),
  };
}

function buildLicensePayload(opts = {}) {
  const plan = normalizePlan(opts.plan);
  const tier = PLANS[plan];
  const nowMs = Number.isFinite(Number(opts.nowMs)) ? Number(opts.nowMs) : Date.now();
  const issuedAt = new Date(nowMs).toISOString();

  const targetMachine = normalizeTargetMachine(opts.machine || opts.m);

  let shopId = null;
  if (opts.shopId || opts.shop) {
    const sid = String(opts.shopId || opts.shop).trim();
    if (!UUID_RE.test(sid)) {
      throw new Error(`Invalid --shop UUID: ${sid}`);
    }
    shopId = sid.toLowerCase();
  }

  let days = tier.days;
  if (plan === 'custom') {
    const customDays = Number(opts.days);
    if (!Number.isFinite(customDays) || customDays <= 0) {
      throw new Error('--days <N> (> 0) is required for --plan custom');
    }
    days = customDays;
  } else if (opts.days !== undefined && opts.days !== null && plan !== 'lifetime_offline') {
    const overrideDays = Number(opts.days);
    if (!Number.isFinite(overrideDays) || overrideDays <= 0) {
      throw new Error('--days must be a positive number');
    }
    days = overrideDays;
  }

  const paidUntil =
    plan === 'lifetime_offline'
      ? null
      : new Date(nowMs + days * DAY_MS).toISOString();

  let cloudUntil = paidUntil;
  if (opts.cloudDays !== undefined && opts.cloudDays !== null && opts.cloudDays !== '') {
    const cloudDays = Number(opts.cloudDays);
    if (!Number.isFinite(cloudDays) || cloudDays < 0) {
      throw new Error('--cloud-days must be >= 0');
    }
    cloudUntil = cloudDays === 0 ? null : new Date(nowMs + cloudDays * DAY_MS).toISOString();
  } else if (plan === 'lifetime_offline') {
    cloudUntil = null;
  }

  return {
    v: 1,
    m: targetMachine,
    shopId,
    plan,
    paid: true,
    paidUntil,
    cloudUntil,
    issuedAt,
  };
}

function createOfflineKey(opts, privateKeyInput) {
  const payload = buildLicensePayload(opts);
  const signed = signPayload(payload, privateKeyInput || opts.privateKey);
  return `PSA1.${signed.payloadB64Url}.${signed.sigB64Url}`;
}

function verifyOfflineKey(key, publicKeyInput) {
  try {
    const raw = String(key || '').trim();
    const parts = raw.split('.');
    if (parts.length !== 3 || parts[0] !== 'PSA1' || !parts[1] || !parts[2]) {
      return { valid: false, error: 'Malformed PSA1 key format' };
    }
    const body = Buffer.from(parts[1], 'base64url');
    const sig = Buffer.from(parts[2], 'base64url');
    if (body.length === 0 || sig.length !== 64) {
      return { valid: false, error: 'Invalid key payload or signature length' };
    }
    const pubObj = toPublicKeyObject(publicKeyInput);
    const ok = crypto.verify(null, body, pubObj, sig);
    if (!ok) {
      return { valid: false, error: 'Invalid Ed25519 signature' };
    }
    const payload = JSON.parse(body.toString('utf8'));
    if (!payload || typeof payload !== 'object' || payload.v !== 1) {
      return { valid: false, error: 'Unsupported license version' };
    }
    normalizePlan(payload.plan);
    return { valid: true, payload };
  } catch (err) {
    return { valid: false, error: err && err.message ? err.message : 'Verification failed' };
  }
}

function loadPrivateKeyFromArgsOrEnv(args) {
  if (process.env.PSA_ED25519_PRIVATE_PKCS8) {
    return process.env.PSA_ED25519_PRIVATE_PKCS8;
  }
  const filePath = args.privFile ? path.resolve(args.privFile) : defaultPrivKeyPath();
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Ed25519 private key not found.\n` +
        `Set PSA_ED25519_PRIVATE_PKCS8 or pass --priv-file <path> (default scratch path: ${filePath})`,
    );
  }
  return fs.readFileSync(filePath, 'utf8');
}

function getSupabaseEnv() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY environment variables are required');
  }
  return { url, serviceKey };
}

async function supabaseRest(method, url, serviceKey, pathWithQuery, body) {
  const res = await fetch(`${url}/rest/v1/${pathWithQuery}`, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  if (!res.ok) {
    throw new Error(`Supabase REST ${method} ${pathWithQuery} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return json;
}

function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  const cols = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row || {}).forEach((k) => set.add(k));
      return set;
    }, new Set()),
  );
  const lines = [cols.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(cols.map((c) => csvEscape(row[c])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

async function exportBackupCsv(outDirArg) {
  const { url, serviceKey } = getSupabaseEnv();
  const stamp = new Date().toISOString().slice(0, 10);
  const outDir = path.resolve(outDirArg || path.join(process.cwd(), 'backups', stamp));
  fs.mkdirSync(outDir, { recursive: true });

  const tables = ['shops', 'branches', 'subscriptions', 'trial_machines', 'orders'];
  const summary = [];
  for (const table of tables) {
    const rows = await supabaseRest(
      'GET',
      url,
      serviceKey,
      `${table}?select=*&limit=10000`,
    );
    const csv = toCsv(rows || []);
    const target = path.join(outDir, `${table}.csv`);
    fs.writeFileSync(target, csv, 'utf8');
    summary.push({ table, rows: Array.isArray(rows) ? rows.length : 0, file: target });
  }
  return { outDir, summary };
}

async function applySubscriptionToDb({ shopId, machine, payload }) {
  if (!shopId) {
    throw new Error('--shop <uuid> is required with --apply');
  }
  const { url, serviceKey } = getSupabaseEnv();
  const patch = {
    plan: payload.plan,
    status: 'active',
    paid_until: payload.paidUntil,
    cloud_until: payload.cloudUntil,
    current_period_end: payload.paidUntil || payload.cloudUntil || null,
    revoked: false,
  };
  if (machine && HEX64_RE.test(machine)) {
    patch.last_machine_hash = machine.toLowerCase();
  }
  const updated = await supabaseRest(
    'PATCH',
    url,
    serviceKey,
    `subscriptions?shop_id=eq.${encodeURIComponent(shopId)}`,
    patch,
  );
  if (!Array.isArray(updated) || updated.length === 0) {
    throw new Error(`No subscription row found for shop_id=${shopId}`);
  }
  return updated[0];
}

function parseArgs(argv) {
  const out = {
    shop: null,
    machine: null,
    plan: null,
    days: undefined,
    cloudDays: undefined,
    privFile: null,
    apply: false,
    exportCsv: false,
    outDir: null,
    verify: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--apply') out.apply = true;
    else if (arg === '--export-csv') out.exportCsv = true;
    else if (arg === '--shop') out.shop = argv[++i];
    else if (arg === '--machine') out.machine = argv[++i];
    else if (arg === '--plan') out.plan = argv[++i];
    else if (arg === '--days') out.days = argv[++i];
    else if (arg === '--cloud-days') out.cloudDays = argv[++i];
    else if (arg === '--priv-file') out.privFile = argv[++i];
    else if (arg === '--out') out.outDir = argv[++i];
    else if (arg === '--verify') out.verify = argv[++i];
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return out;
}

function printHelp() {
  console.log(`PrintSmart Arena — Owner License CLI (P5)

Usage:
  node scripts/issue-license.js --machine <hash|code|*> --plan 1m|3m|6m|1y|lifetime_offline|custom [options]
  node scripts/issue-license.js --shop <uuid> --plan <plan> [--machine <hash>] --apply
  node scripts/issue-license.js --verify PSA1.<payload>.<sig>
  node scripts/issue-license.js --export-csv [--out ./backups/2026-12-15]

Options:
  --shop <uuid>         Shop UUID (required for --apply, optional metadata in offline key)
  --machine <hash>      64-hex machineHash, 12+ hex machineCode, or "*" (for offline key)
  --plan <tier>         1m (₹149/30d) | 3m (₹399/90d) | 6m (₹699/180d) | 1y (₹1199/365d) | lifetime_offline | custom
  --days <N>            Days for custom plan (or override duration)
  --cloud-days <N>      Optional Cloud QR days (e.g. 365 for lifetime_offline + yearly Cloud QR add-on)
  --priv-file <path>    Ed25519 PKCS8 private key path (or set PSA_ED25519_PRIVATE_PKCS8 env var)
  --apply               Update public.subscriptions in Supabase (needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
  --export-csv          Backup Supabase tables to CSV (needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
  --verify <PSA1...>    Verify an existing PSA1 offline key against embedded public key
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (args.verify) {
    const res = verifyOfflineKey(args.verify);
    console.log(JSON.stringify(res, null, 2));
    process.exitCode = res.valid ? 0 : 1;
    return;
  }

  if (args.exportCsv) {
    const res = await exportBackupCsv(args.outDir);
    console.log('Backup exported to:', res.outDir);
    for (const item of res.summary) {
      console.log(`  - ${item.table}: ${item.rows} rows -> ${item.file}`);
    }
    return;
  }

  if (!args.plan) {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const plan = normalizePlan(args.plan);

  if (args.apply && !args.machine) {
    // DB-only activation (fetches/uses shop subscription directly without issuing a machine-bound key unless --machine provided)
    const previewPayload = buildLicensePayload({
      plan,
      machine: '*',
      shop: args.shop,
      days: args.days,
      cloudDays: args.cloudDays,
    });
    const updated = await applySubscriptionToDb({
      shopId: args.shop,
      machine: null,
      payload: previewPayload,
    });
    console.log('Supabase subscription activated:');
    console.log(JSON.stringify(updated, null, 2));
    return;
  }

  const privateKey = loadPrivateKeyFromArgsOrEnv(args);
  const payload = buildLicensePayload({
    plan,
    machine: args.machine,
    shop: args.shop,
    days: args.days,
    cloudDays: args.cloudDays,
  });
  const key = createOfflineKey(
    {
      plan,
      machine: args.machine,
      shop: args.shop,
      days: args.days,
      cloudDays: args.cloudDays,
    },
    privateKey,
  );

  if (args.apply) {
    const updated = await applySubscriptionToDb({
      shopId: args.shop,
      machine: args.machine,
      payload,
    });
    console.log('Supabase subscription updated:', updated.id);
  }

  console.log('\nPayload:');
  console.log(JSON.stringify(payload, null, 2));
  console.log('\nOffline Activation Key (send on WhatsApp):');
  console.log(key);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Error:', err && err.message ? err.message : err);
    process.exitCode = 1;
  });
}

module.exports = {
  PLANS,
  PUBLIC_KEY_PEM,
  normalizePlan,
  signPayload,
  buildLicensePayload,
  createOfflineKey,
  verifyOfflineKey,
  parseArgs,
  defaultPrivKeyPath,
};

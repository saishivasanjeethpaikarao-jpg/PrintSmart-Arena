// Shared constants for PrintSmart Arena (desktop + server + web).
'use strict';

const ORDER_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  PRINT_FAILED: 'PrintFailed',
  PRINTED: 'Printed',
  REJECTED: 'Rejected',
  DONE: 'Done',
  NEEDS_REVIEW: 'needs_review',
});

// Orders in these states no longer need their uploaded file.
const FINISHED_STATUSES = [ORDER_STATUS.PRINTED, ORDER_STATUS.REJECTED, ORDER_STATUS.DONE];

const MULTI_COUNTER = Object.freeze({
  HEARTBEAT_INTERVAL_MS: 2000,
  MISSED_HEARTBEAT_THRESHOLD: 3,
  PAIR_CODE_TTL_MS: 10 * 60 * 1000,
  CLAIM_LEASE_MS: 90 * 1000,
});

const LIMITS = Object.freeze({
  MAX_FILE_BYTES: 25 * 1024 * 1024, // 25 MB legacy single-shot multipart limit
  MAX_FILE_BYTES_LAN: 1024 * 1024 * 1024, // 1 GB per file via chunked LAN Wi-Fi route
  MAX_FILE_BYTES_CLOUD: 100 * 1024 * 1024, // 100 MB per file via Cloud / 4G route
  CHUNK_SIZE_BYTES: 4 * 1024 * 1024, // 4 MB chunks for resumable LAN uploads
  MAX_CHUNK_BYTES: 8 * 1024 * 1024, // 8 MB hard cap per single chunk PUT
  UPLOAD_SESSION_TTL_MS: 2 * 60 * 60 * 1000, // 2h signed chunk upload session TTL
  MAX_FILES_PER_ORDER: 20, // max files in one QR upload order
  MAX_MULTIPART_BYTES: 60 * 1024 * 1024, // multi-file upload + fields + boundary overhead
  MAX_FIELD_BYTES: 16 * 1024,
  MAX_COPIES: 500,
  MAX_PAGES: 2000,
  RATE_UPLOAD_PER_MIN: 10,
  RATE_UPLOAD_PER_HOUR: 60,
  RATE_ADMIN_PER_MIN: 120,
  ORDER_RETENTION_DAYS: 7,
  FILE_TTL_AFTER_PRINT_MS: 60 * 60 * 1000, // delete 1h after print/reject
  FILE_MAX_AGE_MS: 24 * 60 * 60 * 1000, // stale pending files expire after 24h
});

const ALLOWED_EXT = Object.freeze([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.bmp',
  '.gif',
  '.ppt',
  '.pptx',
  '.doc',
  '.docx',
]);
const DEFAULT_PORT = 4180;
const PORT_RANGE = 20; // 4180..4199
const TRIAL_DAYS = 30;
const PAGES_PER_SHEET_OPTIONS = Object.freeze([1, 2, 4]);

const SHOP_THEMES = Object.freeze({
  violet: { name: 'Violet', accent: '#BD62FD', primary: '#7E03FC', deep: '#5314E7' },
  blue: { name: 'Blue', accent: '#60A5FA', primary: '#2563EB', deep: '#1E40AF' },
  green: { name: 'Green', accent: '#4ADE80', primary: '#16A34A', deep: '#166534' },
  orange: { name: 'Orange', accent: '#FB923C', primary: '#EA580C', deep: '#9A3412' },
  pink: { name: 'Pink', accent: '#F472B6', primary: '#DB2777', deep: '#9D174D' },
});

const PAYMENT_MODES = Object.freeze(['counter', 'upi', 'khata']);
const LANGUAGES = Object.freeze(['en', 'hi', 'te']);

const OWNER_WHATSAPP = '+917842076378';

const PLAN_CATALOG = Object.freeze({
  '1m': Object.freeze({ id: '1m', label: '1 Month', days: 30, mrp: 149, price: 149, save: 0 }),
  '3m': Object.freeze({ id: '3m', label: '3 Months', days: 90, mrp: 447, price: 399, save: 48 }),
  '6m': Object.freeze({ id: '6m', label: '6 Months', days: 180, mrp: 894, price: 699, save: 195 }),
  '1y': Object.freeze({ id: '1y', label: '1 Year', days: 365, mrp: 1788, price: 1199, save: 589 }),
  lifetime_offline: Object.freeze({
    id: 'lifetime_offline',
    label: 'Lifetime Offline',
    days: null,
    mrp: null,
    price: null,
    save: 0,
    offlineOnly: true,
  }),
  custom: Object.freeze({ id: 'custom', label: 'Custom Plan', days: null, mrp: null, price: null, save: 0 }),
});

module.exports = {
  ORDER_STATUS,
  FINISHED_STATUSES,
  MULTI_COUNTER,
  LIMITS,
  ALLOWED_EXT,
  DEFAULT_PORT,
  PORT_RANGE,
  TRIAL_DAYS,
  PAGES_PER_SHEET_OPTIONS,
  SHOP_THEMES,
  PAYMENT_MODES,
  LANGUAGES,
  OWNER_WHATSAPP,
  PLAN_CATALOG,
};

// Shared constants for PrintSmart Arena (desktop + server + web).
'use strict';

const ORDER_STATUS = Object.freeze({
  PENDING: 'Pending',
  APPROVED: 'Approved',
  PRINT_FAILED: 'PrintFailed',
  PRINTED: 'Printed',
  REJECTED: 'Rejected',
  DONE: 'Done',
});

// Orders in these states no longer need their uploaded file.
const FINISHED_STATUSES = [ORDER_STATUS.PRINTED, ORDER_STATUS.REJECTED, ORDER_STATUS.DONE];

const LIMITS = Object.freeze({
  MAX_FILE_BYTES: 25 * 1024 * 1024, // 25 MB per customer file
  MAX_MULTIPART_BYTES: 26 * 1024 * 1024, // file + fields + boundary overhead
  MAX_FIELD_BYTES: 4 * 1024,
  MAX_COPIES: 500,
  MAX_PAGES: 2000,
  RATE_UPLOAD_PER_MIN: 10,
  RATE_UPLOAD_PER_HOUR: 60,
  RATE_ADMIN_PER_MIN: 120,
  ORDER_RETENTION_DAYS: 7,
  FILE_TTL_AFTER_PRINT_MS: 60 * 60 * 1000, // delete 1h after print/reject
  FILE_MAX_AGE_MS: 24 * 60 * 60 * 1000, // stale pending files expire after 24h
});

const ALLOWED_EXT = Object.freeze(['.pdf', '.png', '.jpg', '.jpeg']);
const DEFAULT_PORT = 4180;
const PORT_RANGE = 20; // 4180..4199
const TRIAL_DAYS = 30;

const SHOP_THEMES = Object.freeze({
  violet: { name: 'Violet', accent: '#BD62FD', primary: '#7E03FC', deep: '#5314E7' },
  blue: { name: 'Blue', accent: '#60A5FA', primary: '#2563EB', deep: '#1E40AF' },
  green: { name: 'Green', accent: '#4ADE80', primary: '#16A34A', deep: '#166534' },
  orange: { name: 'Orange', accent: '#FB923C', primary: '#EA580C', deep: '#9A3412' },
  pink: { name: 'Pink', accent: '#F472B6', primary: '#DB2777', deep: '#9D174D' },
});

module.exports = {
  ORDER_STATUS,
  FINISHED_STATUSES,
  LIMITS,
  ALLOWED_EXT,
  DEFAULT_PORT,
  PORT_RANGE,
  TRIAL_DAYS,
  SHOP_THEMES,
};

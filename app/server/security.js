// Security helpers: rate limiting, path safety, token compare, file sniffing.
'use strict';

const crypto = require('crypto');
const path = require('path');

class RateLimiter {
  constructor() {
    this.buckets = new Map();
    this.lastSweep = Date.now();
  }

  hit(key, max, windowMs) {
    const now = Date.now();
    if (now - this.lastSweep > 10 * 60 * 1000) {
      for (const [k, b] of this.buckets) if (now - b.start > 60 * 60 * 1000) this.buckets.delete(k);
      this.lastSweep = now;
    }
    let bucket = this.buckets.get(key);
    if (!bucket || now - bucket.start >= windowMs) {
      bucket = { start: now, count: 0 };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    const allowed = bucket.count <= max;
    return { allowed, retryAfterSec: allowed ? 0 : Math.ceil((bucket.start + windowMs - now) / 1000) };
  }
}

/** Resolve a URL path under root; returns null if it would escape. */
function safeResolve(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const normalised = path.normalize(decoded).replace(/^([/\\])+/, '');
  const full = path.join(root, normalised);
  const rootResolved = path.resolve(root) + path.sep;
  if (!path.resolve(full).startsWith(rootResolved)) return null;
  return full;
}

/** Constant-time token comparison that also tolerates unequal lengths. */
function safeEqual(a, b) {
  const ba = Buffer.from(String(a ?? ''), 'utf8');
  const bb = Buffer.from(String(b ?? ''), 'utf8');
  if (ba.length !== bb.length) {
    crypto.timingSafeEqual(ba, ba); // keep timing flat-ish
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

function randomToken(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

/** Magic-byte check so a renamed .exe or archive cannot pass as a printable document/image. */
function sniffFileType(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'bmp';
  if (buf.subarray(0, 6).toString('latin1') === 'GIF87a' || buf.subarray(0, 6).toString('latin1') === 'GIF89a') return 'gif';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    if (buf.includes('[Content_Types].xml')) {
      if (buf.includes('ppt/')) return 'pptx';
      if (buf.includes('word/')) return 'docx';
    }
    return null;
  }
  if (
    buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0 &&
    buf[4] === 0xa1 && buf[5] === 0xb1 && buf[6] === 0x1a && buf[7] === 0xe1
  ) {
    return 'ole2';
  }
  return null;
}

function extMatchesType(ext, type) {
  if (!ext || !type) return false;
  const e = ext.toLowerCase();
  if (type === 'pdf') return e === '.pdf';
  if (type === 'png') return e === '.png';
  if (type === 'jpg') return e === '.jpg' || e === '.jpeg';
  if (type === 'webp') return e === '.webp';
  if (type === 'bmp') return e === '.bmp';
  if (type === 'gif') return e === '.gif';
  if (type === 'pptx') return e === '.pptx';
  if (type === 'docx') return e === '.docx';
  if (type === 'ole2') return e === '.ppt' || e === '.doc';
  return false;
}

function isValidUpiId(value) {
  const v = String(value ?? '').trim();
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9]{2,64}$/.test(v);
}

module.exports = { RateLimiter, safeResolve, safeEqual, randomToken, sniffFileType, extMatchesType, isValidUpiId };

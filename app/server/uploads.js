// Streaming chunked resumable LAN upload manager (up to 1 GB/file, zero full-file RAM buffering).
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LIMITS, ALLOWED_EXT } = require('../shared/constants');
const { sniffFileType, extMatchesType, safeEqual } = require('./security');

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('end', () => resolve(hash.digest('hex')));
    rs.on('error', reject);
  });
}

function readHeaderBytes(filePath, maxLen = 8192) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(maxLen);
    const n = fs.readSync(fd, buf, 0, maxLen, 0);
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

class ChunkUploadManager {
  constructor({ uploadsDir, secretSeed }) {
    this.uploadsDir = uploadsDir;
    this.chunksDir = path.join(uploadsDir, 'chunks');
    fs.mkdirSync(this.chunksDir, { recursive: true });
    this._hmacKey = crypto
      .createHash('sha256')
      .update(`psa-chunk-v1:${secretSeed || crypto.randomBytes(32).toString('hex')}`)
      .digest();
    this._idempMap = new Map();
    this._reloadIdemp();
  }

  _sessionDir(uploadId) {
    if (!/^[a-f0-9]{16,32}$/.test(String(uploadId || ''))) return null;
    return path.join(this.chunksDir, uploadId);
  }

  _metaPath(uploadId) {
    const dir = this._sessionDir(uploadId);
    return dir ? path.join(dir, 'meta.json') : null;
  }

  _partPath(uploadId) {
    const dir = this._sessionDir(uploadId);
    return dir ? path.join(dir, 'part.bin') : null;
  }

  _readMeta(uploadId) {
    const mp = this._metaPath(uploadId);
    if (!mp || !fs.existsSync(mp)) return null;
    try {
      return JSON.parse(fs.readFileSync(mp, 'utf8'));
    } catch {
      return null;
    }
  }

  _writeMeta(uploadId, meta) {
    const mp = this._metaPath(uploadId);
    if (!mp) return;
    const tmp = `${mp}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(meta, null, 2), 'utf8');
    fs.renameSync(tmp, mp);
  }

  _reloadIdemp() {
    try {
      for (const name of fs.readdirSync(this.chunksDir)) {
        const m = this._readMeta(name);
        if (m && m.idempotencyKey) this._idempMap.set(m.idempotencyKey, name);
      }
    } catch {}
  }

  signToken({ uploadId, exp }) {
    const payload = Buffer.from(JSON.stringify({ u: uploadId, e: exp })).toString('base64url');
    const sig = crypto.createHmac('sha256', this._hmacKey).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  verifyToken(token, uploadId) {
    if (typeof token !== 'string' || !token.includes('.')) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = crypto.createHmac('sha256', this._hmacKey).update(payload).digest('base64url');
    if (!safeEqual(sig, expected)) return false;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (parsed.u !== uploadId) return false;
      if (!Number.isFinite(parsed.e) || Date.now() > parsed.e) return false;
      return true;
    } catch {
      return false;
    }
  }

  initSession({ fileName, sizeBytes, sha256 = '', idempotencyKey = '', itemMeta = {}, customer = 'Walk-in', phone = '' }) {
    const cleanName = String(fileName || '').split(/[/\\]/).pop().trim().slice(0, 140);
    const ext = path.extname(cleanName).toLowerCase();
    if (!cleanName || !ALLOWED_EXT.includes(ext)) {
      return { ok: false, status: 400, error: 'Only PDF, PPT, PPTX, DOC, DOCX or image files are allowed' };
    }
    const size = Number(sizeBytes);
    if (!Number.isInteger(size) || size <= 0) {
      return { ok: false, status: 400, error: 'Please choose a non-empty file' };
    }
    if (size > LIMITS.MAX_FILE_BYTES_LAN) {
      return { ok: false, status: 413, code: 'FILE_TOO_LARGE_LAN', error: 'File exceeds 1 GB Shop Wi-Fi limit' };
    }
    const cleanSha = String(sha256 || '').trim().toLowerCase();
    if (cleanSha && !/^[a-f0-9]{64}$/.test(cleanSha)) {
      return { ok: false, status: 400, error: 'Invalid sha256 checksum' };
    }
    const cleanIdemp = String(idempotencyKey || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);

    if (cleanIdemp && this._idempMap.has(cleanIdemp)) {
      const existingId = this._idempMap.get(cleanIdemp);
      const existing = this._readMeta(existingId);
      if (existing && existing.sizeBytes === size && existing.ext === ext && Date.now() < existing.expiresAt) {
        const partPath = this._partPath(existingId);
        const receivedBytes = partPath && fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
        const uploadToken = this.signToken({ uploadId: existingId, exp: existing.expiresAt });
        return {
          ok: true,
          resumed: true,
          uploadId: existingId,
          uploadToken,
          chunkSize: LIMITS.CHUNK_SIZE_BYTES,
          maxBytes: LIMITS.MAX_FILE_BYTES_LAN,
          receivedBytes: existing.completedOrder ? existing.sizeBytes : receivedBytes,
          expiresAt: existing.expiresAt,
          completedOrder: existing.completedOrder || null,
        };
      }
    }

    const uploadId = crypto.randomBytes(12).toString('hex');
    const dir = this._sessionDir(uploadId);
    fs.mkdirSync(dir, { recursive: true });
    const now = Date.now();
    const expiresAt = now + LIMITS.UPLOAD_SESSION_TTL_MS;
    const meta = {
      uploadId,
      fileName: cleanName,
      ext,
      sizeBytes: size,
      sha256: cleanSha,
      idempotencyKey: cleanIdemp,
      customer: String(customer || 'Walk-in').trim().slice(0, 80) || 'Walk-in',
      phone: String(phone || '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 20),
      itemMeta: itemMeta && typeof itemMeta === 'object' ? itemMeta : {},
      createdAt: now,
      expiresAt,
      completedOrder: null,
    };
    this._writeMeta(uploadId, meta);
    fs.closeSync(fs.openSync(this._partPath(uploadId), 'w'));
    if (cleanIdemp) this._idempMap.set(cleanIdemp, uploadId);
    return {
      ok: true,
      resumed: false,
      uploadId,
      uploadToken: this.signToken({ uploadId, exp: expiresAt }),
      chunkSize: LIMITS.CHUNK_SIZE_BYTES,
      maxBytes: LIMITS.MAX_FILE_BYTES_LAN,
      receivedBytes: 0,
      expiresAt,
      completedOrder: null,
    };
  }

  getStatus(uploadId) {
    const meta = this._readMeta(uploadId);
    if (!meta) return null;
    if (Date.now() > meta.expiresAt && !meta.completedOrder) return null;
    const partPath = this._partPath(uploadId);
    const receivedBytes = meta.completedOrder
      ? meta.sizeBytes
      : (partPath && fs.existsSync(partPath) ? fs.statSync(partPath).size : 0);
    return {
      uploadId,
      receivedBytes,
      sizeBytes: meta.sizeBytes,
      expiresAt: meta.expiresAt,
      completedOrder: meta.completedOrder || null,
    };
  }

  writeChunkStream(uploadId, req, offset, maxChunkBytes = LIMITS.MAX_CHUNK_BYTES) {
    return new Promise((resolve) => {
      const meta = this._readMeta(uploadId);
      if (!meta || Date.now() > meta.expiresAt) {
        req.resume();
        return resolve({ ok: false, status: 404, error: 'Upload session expired or not found' });
      }
      if (meta.completedOrder) {
        req.resume();
        return resolve({ ok: true, receivedBytes: meta.sizeBytes, completedOrder: meta.completedOrder });
      }
      const partPath = this._partPath(uploadId);
      const currentSize = fs.existsSync(partPath) ? fs.statSync(partPath).size : 0;
      const off = Number(offset);
      if (!Number.isInteger(off) || off < 0 || off !== currentSize) {
        req.resume();
        return resolve({ ok: false, status: 409, error: 'Offset mismatch', receivedBytes: currentSize });
      }
      if (off >= meta.sizeBytes) {
        req.resume();
        return resolve({ ok: true, receivedBytes: currentSize });
      }

      let written = 0;
      let settled = false;
      let fd = null;
      const closeFd = () => {
        if (fd !== null) {
          try { fs.closeSync(fd); } catch {}
          fd = null;
        }
      };
      const done = (res) => {
        if (settled) return;
        settled = true;
        closeFd();
        resolve(res);
      };

      try {
        fd = fs.openSync(partPath, 'r+');
      } catch (err) {
        req.resume();
        return done({ ok: false, status: 500, error: err.message });
      }

      req.on('data', (chunk) => {
        if (settled) return;
        if (written + chunk.length > maxChunkBytes) {
          req.destroy();
          return done({ ok: false, status: 413, error: 'Chunk too large' });
        }
        if (off + written + chunk.length > meta.sizeBytes) {
          req.destroy();
          return done({ ok: false, status: 413, error: 'Uploaded data exceeds declared file size' });
        }
        try {
          let pos = 0;
          while (pos < chunk.length) {
            const n = fs.writeSync(fd, chunk, pos, chunk.length - pos, off + written + pos);
            pos += n;
          }
          written += chunk.length;
        } catch (err) {
          req.destroy();
          return done({ ok: false, status: 500, error: err.message });
        }
      });

      req.on('aborted', () => done({ ok: false, status: 499, error: 'Upload aborted', receivedBytes: off + written }));
      req.on('error', (err) => done({ ok: false, status: 400, error: err.message, receivedBytes: off + written }));
      req.on('end', () => done({ ok: true, receivedBytes: off + written, complete: off + written === meta.sizeBytes }));
    });
  }

  async finalize(uploadId, orderId, shaOverride = '') {
    const meta = this._readMeta(uploadId);
    if (!meta) return { ok: false, status: 404, error: 'Upload session not found' };
    if (meta.completedOrder) return { ok: true, duplicate: true, meta, completedOrder: meta.completedOrder };
    if (Date.now() > meta.expiresAt) return { ok: false, status: 404, error: 'Upload session expired' };

    const partPath = this._partPath(uploadId);
    if (!partPath || !fs.existsSync(partPath)) return { ok: false, status: 404, error: 'Upload file missing' };
    const stat = fs.statSync(partPath);
    if (stat.size !== meta.sizeBytes) {
      return { ok: false, status: 409, error: 'Incomplete upload', receivedBytes: stat.size, sizeBytes: meta.sizeBytes };
    }

    const expectedSha = String(shaOverride || meta.sha256 || '').trim().toLowerCase();
    let actualSha = '';
    if (expectedSha) {
      if (!/^[a-f0-9]{64}$/.test(expectedSha)) {
        return { ok: false, status: 400, error: 'Invalid sha256 checksum' };
      }
      actualSha = await sha256File(partPath);
      if (!safeEqual(actualSha, expectedSha)) {
        return { ok: false, status: 422, error: 'Checksum mismatch — file corrupted during transfer' };
      }
    }

    const header = readHeaderBytes(partPath, 8192);
    const sniffed = sniffFileType(header);
    if (!extMatchesType(meta.ext, sniffed)) {
      this.cancel(uploadId);
      return { ok: false, status: 400, error: 'This file looks broken or is not a valid document/image' };
    }

    const saved = `${orderId}${meta.ext}`;
    const dest = path.join(this.uploadsDir, saved);
    fs.renameSync(partPath, dest);
    return { ok: true, meta, saved, sniffed, actualSha, dest };
  }

  markCompleted(uploadId, orderSummary) {
    const meta = this._readMeta(uploadId);
    if (!meta) return;
    meta.completedOrder = orderSummary;
    this._writeMeta(uploadId, meta);
  }

  cancel(uploadId) {
    const dir = this._sessionDir(uploadId);
    if (!dir) return false;
    const meta = this._readMeta(uploadId);
    if (meta && meta.idempotencyKey) this._idempMap.delete(meta.idempotencyKey);
    try {
      fs.rmSync(dir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }

  sweepExpired(now = Date.now()) {
    let removed = 0;
    try {
      for (const name of fs.readdirSync(this.chunksDir)) {
        const meta = this._readMeta(name);
        if (!meta || now > meta.expiresAt || (meta.completedOrder && now - (meta.createdAt || 0) > 60 * 60 * 1000)) {
          if (this.cancel(name)) removed += 1;
        }
      }
    } catch {}
    return removed;
  }
}

module.exports = { ChunkUploadManager, sha256File, readHeaderBytes };

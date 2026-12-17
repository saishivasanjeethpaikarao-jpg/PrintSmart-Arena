// Encrypted Supabase session storage adapter using Electron safeStorage (with safe fallback).
'use strict';

const fs = require('fs');
const path = require('path');

const MAGIC_ENC = Buffer.from('PSAENC1\0', 'utf8');
const MAGIC_PLAIN = Buffer.from('PSAPLN1\0', 'utf8');

function writeAtomicBuffer(file, buf) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.tmp';
  const bak = file + '.bak';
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

function createSessionStorage({ filePath, safeStorage = null, logger = console } = {}) {
  const canEncrypt = () => {
    try {
      return !!(safeStorage && typeof safeStorage.isEncryptionAvailable === 'function' && safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  };

  function loadMap() {
    for (const candidate of [filePath, filePath + '.bak']) {
      try {
        if (!fs.existsSync(candidate)) continue;
        const raw = fs.readFileSync(candidate);
        if (!raw || raw.length === 0) continue;
        let jsonStr = '';
        if (raw.subarray(0, MAGIC_ENC.length).equals(MAGIC_ENC)) {
          if (!safeStorage || typeof safeStorage.decryptString !== 'function') continue;
          jsonStr = safeStorage.decryptString(raw.subarray(MAGIC_ENC.length));
        } else if (raw.subarray(0, MAGIC_PLAIN.length).equals(MAGIC_PLAIN)) {
          jsonStr = raw.subarray(MAGIC_PLAIN.length).toString('utf8');
        } else {
          jsonStr = raw.toString('utf8');
        }
        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch (err) {
        logger.error?.('[cloud-storage] failed reading session file:', err.message);
      }
    }
    return {};
  }

  let cache = loadMap();

  function persist() {
    const json = JSON.stringify(cache);
    if (canEncrypt()) {
      const enc = safeStorage.encryptString(json);
      writeAtomicBuffer(filePath, Buffer.concat([MAGIC_ENC, enc]));
      return;
    }
    writeAtomicBuffer(filePath, Buffer.concat([MAGIC_PLAIN, Buffer.from(json, 'utf8')]));
  }

  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(cache, key) ? cache[key] : null;
    },
    setItem(key, value) {
      cache[String(key)] = String(value);
      persist();
    },
    removeItem(key) {
      if (Object.prototype.hasOwnProperty.call(cache, key)) {
        delete cache[key];
        persist();
      }
    },
    clear() {
      cache = {};
      for (const f of [filePath, filePath + '.bak', filePath + '.tmp']) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {}
      }
    },
    isEncrypted() {
      return canEncrypt();
    },
  };
}

module.exports = { createSessionStorage };

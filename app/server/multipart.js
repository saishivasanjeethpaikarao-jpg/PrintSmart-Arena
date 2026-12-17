// Defensive multipart/form-data parser (multi-file + text fields).
// Buffer-level parsing (binary safe), strict size & count limits, no path trust.
'use strict';

const { LIMITS } = require('../shared/constants');

function boundaryFrom(contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType || '');
  return m ? m[1] || m[2] : null;
}

function splitBuffer(buf, delim) {
  const parts = [];
  let start = 0;
  let idx;
  while ((idx = buf.indexOf(delim, start)) !== -1) {
    parts.push(buf.subarray(start, idx));
    start = idx + delim.length;
  }
  parts.push(buf.subarray(start));
  return parts;
}

function parseContentDisposition(line) {
  const colon = line.indexOf(':');
  const body = colon === -1 ? line : line.slice(colon + 1);
  const params = Object.create(null);
  let i = 0;
  const len = body.length;
  while (i < len) {
    while (i < len && (body[i] === ';' || body[i] === ' ' || body[i] === '\t')) i += 1;
    if (i >= len) break;
    const eq = body.indexOf('=', i);
    const semi = body.indexOf(';', i);
    if (eq === -1 || (semi !== -1 && semi < eq)) {
      i = semi === -1 ? len : semi + 1;
      continue;
    }
    const key = body.slice(i, eq).trim().toLowerCase();
    i = eq + 1;
    while (i < len && (body[i] === ' ' || body[i] === '\t')) i += 1;
    let val = '';
    if (i < len && body[i] === '"') {
      i += 1;
      while (i < len) {
        const ch = body[i];
        if (ch === '\\' && i + 1 < len) {
          val += body[i + 1];
          i += 2;
        } else if (ch === '"') {
          i += 1;
          break;
        } else {
          val += ch;
          i += 1;
        }
      }
      while (i < len && body[i] !== ';') i += 1;
    } else {
      const end = body.indexOf(';', i);
      val = (end === -1 ? body.slice(i) : body.slice(i, end)).trim();
      i = end === -1 ? len : end;
    }
    params[key] = val;
  }
  return params;
}

function decodeRfc5987(extVal) {
  const m = /^([^']*)'([^']*)'(.*)$/.exec(String(extVal || '').trim());
  if (!m) return null;
  try {
    return decodeURIComponent(m[3]);
  } catch {
    return m[3];
  }
}

/**
 * @returns {{fields: Object<string,string>, files: Array<{name:string, data:Buffer}>, file: {name:string, data:Buffer}|null, error?: string}}
 */
function parseMultipart(buf, contentType) {
  const boundary = boundaryFrom(contentType);
  if (!boundary) return { fields: Object.create(null), files: [], file: null, error: 'Missing upload boundary' };
  if (buf.length > LIMITS.MAX_MULTIPART_BYTES) {
    return { fields: Object.create(null), files: [], file: null, error: 'Upload is too big (max 60 MB total, 25 MB per file)' };
  }

  const delim = Buffer.from('--' + boundary);
  const parts = splitBuffer(buf, delim);
  const fields = Object.create(null);
  const files = [];

  for (let part of parts) {
    // Skip preamble/empty and the closing "--" part.
    if (!part.length) continue;
    if (part[0] === 0x2d && part[1] === 0x2d) continue; // "--"
    if (part[0] === 0x0d && part[1] === 0x0a) part = part.subarray(2); // leading CRLF
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd === -1) continue;
    const headerText = part.subarray(0, headerEnd).toString('utf8');
    let data = part.subarray(headerEnd + 4);
    // Trailing CRLF belongs to the boundary, not the payload.
    if (data.length >= 2 && data[data.length - 2] === 0x0d && data[data.length - 1] === 0x0a) {
      data = data.subarray(0, data.length - 2);
    }

    const disp = /content-disposition:[^\r\n]*/i.exec(headerText);
    if (!disp) continue;
    const params = parseContentDisposition(disp[0]);
    const name = params.name || null;
    if (!name) continue;

    const hasFile = ('filename*' in params) || ('filename' in params);
    if (hasFile) {
      if (files.length >= LIMITS.MAX_FILES_PER_ORDER) {
        return { fields, files: [], file: null, error: `Maximum ${LIMITS.MAX_FILES_PER_ORDER} files per order` };
      }
      const extName = 'filename*' in params ? decodeRfc5987(params['filename*']) : null;
      const fileName = extName || params.filename || 'file';
      files.push({ name: fileName, data });
    } else {
      if (data.length > LIMITS.MAX_FIELD_BYTES) return { fields, files: [], file: null, error: 'Field too long' };
      fields[name] = data.toString('utf8').trim();
    }
  }
  return { fields, files, file: files[0] || null };
}

module.exports = { parseMultipart, boundaryFrom };

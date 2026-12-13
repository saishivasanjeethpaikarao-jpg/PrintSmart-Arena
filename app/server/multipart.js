// Minimal, defensive multipart/form-data parser (single file + text fields).
// Buffer-level parsing (binary safe), strict size limits, no path trust.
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

/**
 * @returns {{fields: Object<string,string>, file: {name:string, data:Buffer}|null, error?: string}}
 */
function parseMultipart(buf, contentType) {
  const boundary = boundaryFrom(contentType);
  if (!boundary) return { fields: {}, file: null, error: 'Missing upload boundary' };
  if (buf.length > LIMITS.MAX_MULTIPART_BYTES) return { fields: {}, file: null, error: 'File is too big (max 25 MB)' };

  const delim = Buffer.from('--' + boundary);
  const parts = splitBuffer(buf, delim);
  const fields = {};
  let file = null;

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
    const nameMatch = /name="([^"]*)"/i.exec(disp[0]);
    const fileMatch = /filename="([^"]*)"/i.exec(disp[0]);
    const name = nameMatch ? nameMatch[1] : null;
    if (!name) continue;

    if (fileMatch) {
      if (file) return { fields, file: null, error: 'Only one file per order' };
      file = { name: fileMatch[1] || 'file', data: Buffer.from(data) };
    } else {
      if (data.length > LIMITS.MAX_FIELD_BYTES) return { fields, file: null, error: 'Field too long' };
      fields[name] = data.toString('utf8').trim();
    }
  }
  return { fields, file };
}

module.exports = { parseMultipart, boundaryFrom };

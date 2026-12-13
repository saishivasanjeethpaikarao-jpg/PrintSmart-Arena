// Print pipeline: verified download -> hidden window render -> silent print -> never lose the job.
'use strict';

const { BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { pathToFileURL } = require('url');

const DOWNLOAD_TIMEOUT_MS = 60000;
const PRINT_TIMEOUT_MS = 120000;
const MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;

function sniff(buf) {
  if (!buf || buf.length < 8) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  return null;
}

/** GET a URL into memory with redirects, timeout, size cap and auth header. */
function httpGetBuffer(url, headers = {}, { timeout = DOWNLOAD_TIMEOUT_MS, maxBytes = MAX_DOWNLOAD_BYTES } = {}, redirects = 5) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(value);
    };
    let lib;
    try {
      const u = new URL(url);
      lib = u.protocol === 'https:' ? https : http;
    } catch {
      return finish(new Error('Bad file address'));
    }
    const req = lib.get(url, { headers, timeout }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        return httpGetBuffer(new URL(res.headers.location, url).href, headers, { timeout, maxBytes }, redirects - 1).then(
          (v) => finish(null, v),
          (e) => finish(e)
        );
      }
      if (res.statusCode !== 200) {
        res.resume();
        return finish(new Error('File download failed (' + res.statusCode + ')'));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > maxBytes) {
          req.destroy();
          return finish(new Error('File too large'));
        }
        chunks.push(c);
      });
      res.on('end', () => finish(null, Buffer.concat(chunks)));
      res.on('error', (e) => finish(e));
    });
    req.on('timeout', () => {
      req.destroy();
      finish(new Error('Download timed out'));
    });
    req.on('error', (e) => finish(e));
  });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function imagePageHtml(filePath) {
  const src = pathToFileURL(filePath).href;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 8mm; }
    html,body { margin:0; padding:0; }
    img { display:block; max-width:100%; max-height:281mm; margin:0 auto; object-fit:contain; }
  </style></head><body><img src="${escapeHtml(src)}"></body></html>`;
}

async function printHtmlToWindow({ html, filePath, printerName, copies = 1, colour, pageSize = 'A4' }) {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, plugins: true },
  });
  let target = filePath;
  let tempHtml = null;
  try {
    if (html) {
      tempHtml = path.join(path.dirname(filePath || require('os').tmpdir()), `print-${Date.now()}-${Math.random().toString(16).slice(2)}.html`);
      fs.writeFileSync(tempHtml, html, 'utf8');
      target = tempHtml;
    }
    await win.loadURL(pathToFileURL(target).href);
    await new Promise((r) => setTimeout(r, 400)); // let layout/images settle

    const options = {
      silent: true,
      printBackground: true,
      copies: Math.max(1, Math.min(500, parseInt(copies, 10) || 1)),
      pageSize,
    };
    if (printerName) options.deviceName = printerName;
    if (colour === true) options.color = true;
    if (colour === false) options.color = false;

    const result = await new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, reason: 'Printer ne bahut time liya (timeout).' });
        }
      }, PRINT_TIMEOUT_MS);
      try {
        win.webContents.print(options, (success, failureReason) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(success ? { ok: true } : { ok: false, reason: failureReason || 'Printer did not accept the job.' });
        });
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ ok: false, reason: err.message });
        }
      }
    });
    return result;
  } finally {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch {}
    if (tempHtml) {
      try {
        fs.unlinkSync(tempHtml);
      } catch {}
    }
  }
}

/**
 * Print one stored order file. Never throws; never deletes the file on failure.
 * @returns {Promise<{ok:boolean, reason?:string, fallbackOpened?:boolean}>}
 */
async function printOrderFile({ serverUrl, shopToken, order, printerName, queueDir }) {
  const ext = path.extname(order.saved || '').toLowerCase();
  const dest = path.join(queueDir, `${order.id}${ext}`);
  fs.mkdirSync(queueDir, { recursive: true });

  let buf;
  try {
    buf = await httpGetBuffer(`${serverUrl}/files/${encodeURIComponent(order.saved)}`, { 'x-shop-token': shopToken });
  } catch (err) {
    return { ok: false, reason: 'File download nahi hua: ' + err.message };
  }
  const kind = sniff(buf);
  const expected = ext === '.pdf' ? 'pdf' : ext === '.png' ? 'png' : 'jpg';
  if (kind !== expected) return { ok: false, reason: 'File corrupt hai. Customer se dobara upload karwao.' };
  fs.writeFileSync(dest, buf, { mode: 0o600 });

  try {
    if (kind === 'pdf') {
      return await printHtmlToWindow({ filePath: dest, printerName, copies: order.copies, colour: order.colour === 'Colour', pageSize: 'A4' });
    }
    const html = imagePageHtml(dest);
    return await printHtmlToWindow({ html, filePath: dest, printerName, copies: order.copies, colour: order.colour === 'Colour', pageSize: 'A4' });
  } catch (err) {
    return { ok: false, reason: 'Print error: ' + err.message };
  }
}

/** Last-resort fallback: open the file so the shop can print manually. */
async function openFileForManualPrint(filePath) {
  const err = await shell.openPath(filePath);
  return !err;
}

/** Serialize print jobs so two orders never print at once. */
function createPrintQueue() {
  let chain = Promise.resolve();
  return function enqueue(fn) {
    const next = chain.then(fn, fn);
    chain = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };
}

/** Render an HTML page in a hidden window and return a PNG buffer (for exact previews). */
async function captureHtmlPage({ html, filePath, width = 794, height = 1123 }) {
  const win = new BrowserWindow({ show: false, width, height, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } });
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, html, 'utf8');
    await win.loadURL(pathToFileURL(filePath).href);
    await new Promise((r) => setTimeout(r, 350));
    const image = await win.webContents.capturePage();
    return image.toPNG();
  } finally {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch {}
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }
}

module.exports = { printOrderFile, printHtmlToWindow, captureHtmlPage, openFileForManualPrint, createPrintQueue, httpGetBuffer, sniff };

// Print pipeline: verified download -> hidden window render -> silent print -> never lose the job.
'use strict';

const { BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFile, execFileSync } = require('child_process');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { sniffFileType, extMatchesType } = require('../server/security.js');
const { parsePageRange } = require('../server/pricing.js');
const { LIMITS, PAGES_PER_SHEET_OPTIONS } = require('../shared/constants.js');

const DOWNLOAD_TIMEOUT_MS = 180000;
const PRINT_TIMEOUT_MS = 180000;
const OFFICE_CONVERT_TIMEOUT_MS = 45000;
const MAX_DOWNLOAD_BYTES = LIMITS.MAX_FILE_BYTES_LAN + 4096;
const LARGE_PDF_RENDER_THRESHOLD = 25 * 1024 * 1024;
const IMAGE_KINDS = new Set(['png', 'jpg', 'webp', 'bmp', 'gif']);
const OFFICE_KINDS = new Set(['pptx', 'docx', 'ole2']);

const sniff = sniffFileType;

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
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
      lib = parsedUrl.protocol === 'https:' ? https : http;
    } catch {
      return finish(new Error('Bad file address'));
    }
    const isLocal = parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === 'localhost';
    let safeHeaders = headers;
    if (!isLocal && headers) {
      safeHeaders = {};
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() !== 'x-shop-token') safeHeaders[k] = v;
      }
    }
    const req = lib.get(url, { headers: safeHeaders, timeout }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url);
        let nextHeaders = headers;
        if (nextUrl.origin !== parsedUrl.origin && headers) {
          nextHeaders = {};
          for (const [k, v] of Object.entries(headers)) {
            if (k.toLowerCase() !== 'x-shop-token') nextHeaders[k] = v;
          }
        }
        return httpGetBuffer(nextUrl.href, nextHeaders, { timeout, maxBytes }, redirects - 1).then(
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

function sniffFileHead(filePath, bytes = 8192) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(bytes);
    const n = fs.readSync(fd, buf, 0, bytes, 0);
    return sniff(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
}

/** Stream a URL directly to disk with redirects, timeout, maxBytes and local auth guard (zero huge RAM buffer). */
function downloadToFileStream(url, destPath, headers = {}, { timeout = DOWNLOAD_TIMEOUT_MS, maxBytes = MAX_DOWNLOAD_BYTES } = {}, redirects = 5) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let ws = null;
    const tmpPath = `${destPath}.${crypto.randomBytes(6).toString('hex')}.dl.tmp`;
    const cleanupTmp = () => {
      try { if (ws) ws.destroy(); } catch {}
      try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    };
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      if (err) {
        cleanupTmp();
        reject(err);
      } else {
        resolve(value);
      }
    };
    let lib;
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
      lib = parsedUrl.protocol === 'https:' ? https : http;
    } catch {
      return finish(new Error('Bad file address'));
    }
    const isLocal = parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === 'localhost';
    let safeHeaders = headers;
    if (!isLocal && headers) {
      safeHeaders = {};
      for (const [k, v] of Object.entries(headers)) {
        if (k.toLowerCase() !== 'x-shop-token') safeHeaders[k] = v;
      }
    }
    const req = lib.get(url, { headers: safeHeaders, timeout }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url);
        let nextHeaders = headers;
        if (nextUrl.origin !== parsedUrl.origin && headers) {
          nextHeaders = {};
          for (const [k, v] of Object.entries(headers)) {
            if (k.toLowerCase() !== 'x-shop-token') nextHeaders[k] = v;
          }
        }
        return downloadToFileStream(nextUrl.href, destPath, nextHeaders, { timeout, maxBytes }, redirects - 1).then(
          (v) => finish(null, v),
          (e) => finish(e)
        );
      }
      if (res.statusCode !== 200) {
        res.resume();
        return finish(new Error('File download failed (' + res.statusCode + ')'));
      }
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      ws = fs.createWriteStream(tmpPath, { mode: 0o600 });
      let size = 0;
      ws.on('error', (e) => {
        req.destroy();
        finish(e);
      });
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          req.destroy();
          return finish(new Error('File too large'));
        }
        if (!ws.write(chunk)) {
          res.pause();
          ws.once('drain', () => res.resume());
        }
      });
      res.on('end', () => {
        ws.end(() => {
          try {
            fs.renameSync(tmpPath, destPath);
            finish(null, { size, destPath });
          } catch (err) {
            finish(err);
          }
        });
      });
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

function imagePageHtml(filePath, fitA4 = true, photoEnhance = false) {
  const src = pathToFileURL(filePath).href;
  const filterCss = photoEnhance ? ' filter: grayscale(1) contrast(1.38) brightness(1.06);' : '';
  const imgCss = fitA4 !== false
    ? `img { display:block; max-width:100%; max-height:281mm; margin:0 auto; object-fit:contain;${filterCss} }`
    : `img { display:block; max-width:100%; margin:0 auto;${filterCss} }`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 8mm; }
    html,body { margin:0; padding:0; }
    ${imgCss}
  </style></head><body><img src="${escapeHtml(src)}"></body></html>`;
}

/**
 * Route an order to the appropriate configured printer:
 * - explicitOverride / order.printerTarget wins when provided
 * - if any item is Colour (or order.colour is Colour/Mixed) -> printerColour || printer
 * - if every item is B/W -> printerBw || printer
 */
function pickPrinterForOrder(order, desktopSettings = {}, explicitOverride = '') {
  const override = String(explicitOverride || order?.printerTarget || '').trim();
  if (override) return override;
  const ds = desktopSettings || {};
  const items = Array.isArray(order?.items) && order.items.length ? order.items : null;
  const isColourVal = (v) => {
    const s = String(v || '').trim().toLowerCase();
    return s === 'colour' || s === 'color' || s === 'mixed';
  };
  const hasColour = items ? items.some((it) => isColourVal(it?.colour)) : isColourVal(order?.colour);
  if (hasColour) return String(ds.printerColour || ds.printer || '').trim();
  return String(ds.printerBw || ds.printer || '').trim();
}

/**
 * Map Electron PrinterInfo status bitmask / CUPS options into a normalized health object.
 */
function classifyPrinterStatus(printerInfo) {
  if (!printerInfo || typeof printerInfo !== 'object') {
    return { name: '', displayName: '', isDefault: false, state: 'offline', label: 'No printer', tone: 'bad' };
  }
  const name = String(printerInfo.name || '').trim();
  const displayName = String(printerInfo.displayName || name).trim();
  const isDefault = !!printerInfo.isDefault;
  const status = Number(printerInfo.status) || 0;
  const opts = printerInfo.options && typeof printerInfo.options === 'object' ? printerInfo.options : {};

  const cupsState = opts['printer-state'] !== undefined ? String(opts['printer-state']) : '';
  const cupsReasons = String(opts['printer-state-reasons'] || '').toLowerCase();
  const accepting = opts['printer-is-accepting-jobs'];

  if (cupsReasons.includes('media-empty') || cupsReasons.includes('media-jam') || cupsReasons.includes('paper')) {
    return { name, displayName, isDefault, state: 'paper', label: cupsReasons.includes('jam') ? 'Paper Jam' : 'Out of Paper', tone: 'bad' };
  }
  if (cupsReasons.includes('offline') || accepting === 'false') {
    return { name, displayName, isDefault, state: 'offline', label: 'Offline', tone: 'bad' };
  }
  if (cupsState === '5' || cupsReasons.includes('error') || cupsReasons.includes('door-open') || cupsReasons.includes('toner-empty')) {
    return { name, displayName, isDefault, state: 'error', label: 'Printer Error', tone: 'bad' };
  }
  if (cupsState === '4') {
    return { name, displayName, isDefault, state: 'busy', label: 'Printing', tone: 'warn' };
  }

  // Windows PRINTER_STATUS_* bitmask flags
  if (status & (0x0008 | 0x0010 | 0x0040)) {
    const label = status & 0x0008 ? 'Paper Jam' : status & 0x0010 ? 'Out of Paper' : 'Paper Problem';
    return { name, displayName, isDefault, state: 'paper', label, tone: 'bad' };
  }
  if (status & (0x0080 | 0x1000 | 0x0004)) {
    return { name, displayName, isDefault, state: 'offline', label: 'Offline', tone: 'bad' };
  }
  if (status & (0x0002 | 0x00400000 | 0x00040000 | 0x00200000 | 0x00100000)) {
    const label = status & 0x00400000 ? 'Door Open' : status & 0x00040000 ? 'No Toner' : 'Printer Error';
    return { name, displayName, isDefault, state: 'error', label, tone: 'bad' };
  }
  if (status & (0x0001 | 0x0020 | 0x00020000 | 0x00000800)) {
    const label = status & 0x0001 ? 'Paused' : status & 0x00020000 ? 'Toner Low' : status & 0x0020 ? 'Manual Feed' : 'Bin Full';
    return { name, displayName, isDefault, state: 'busy', label, tone: 'warn' };
  }
  if (status & (0x0200 | 0x0400 | 0x4000 | 0x2000 | 0x8000 | 0x10000 | 0x0100)) {
    const label = status & (0x0400 | 0x4000) ? 'Printing' : 'Busy';
    return { name, displayName, isDefault, state: 'busy', label, tone: 'warn' };
  }

  return { name, displayName, isDefault, state: 'ready', label: 'Ready', tone: 'ok' };
}

function buildPrintOptions({ printerName, copies = 1, colour, duplex = false, pageSize = 'A4' }) {
  const options = {
    silent: true,
    printBackground: true,
    copies: Math.max(1, Math.min(LIMITS.MAX_COPIES, parseInt(copies, 10) || 1)),
    duplexMode: duplex ? 'longEdge' : 'simplex',
    pageSize,
  };
  if (printerName) options.deviceName = printerName;
  if (colour === true) options.color = true;
  if (colour === false) options.color = false;
  return options;
}

function sendWindowToPrinter(win, options) {
  return new Promise((resolve) => {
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
}

async function printHtmlToWindow({ html, filePath, printerName, copies = 1, colour, duplex = false, pageSize = 'A4' }) {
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
    const settleMs = path.extname(target).toLowerCase() === '.pdf' ? 900 : 400;
    await new Promise((r) => setTimeout(r, settleMs)); // let layout/images/PDFium settle

    const options = buildPrintOptions({ printerName, copies, colour, duplex, pageSize });
    return await sendWindowToPrinter(win, options);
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

async function printPdfWithOptions({
  serverUrl,
  shopToken,
  pdfPath,
  printerName,
  copies = 1,
  colour,
  duplex = false,
  pageRange = '',
  pagesPerSheet = 1,
  fitA4 = true,
}) {
  const pps = PAGES_PER_SHEET_OPTIONS.includes(Number(pagesPerSheet)) ? Number(pagesPerSheet) : 1;
  const pageNumbers = pageRange ? parsePageRange(pageRange, LIMITS.MAX_PAGES) : null;
  const pdfBuf = fs.readFileSync(pdfPath);
  const b64 = pdfBuf.toString('base64');

  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true },
  });
  try {
    const rendererUrl = `${serverUrl}/__print-renderer.html?token=${encodeURIComponent(shopToken || '')}`;
    await win.loadURL(rendererUrl);
    await win.webContents.executeJavaScript(`(async () => {
      for (let i = 0; i < 50; i += 1) {
        if (window.__PRINT_RENDERER_LOADED__ && typeof window.renderPdfSheets === 'function') return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error('PDF renderer module did not initialize');
    })()`);
    await win.webContents.executeJavaScript(
      `window.renderPdfSheets(${JSON.stringify({ b64, pageNumbers, pagesPerSheet: pps, fitA4 })})`
    );
    await new Promise((r) => setTimeout(r, 150));

    const options = buildPrintOptions({ printerName, copies, colour, duplex, pageSize: 'A4' });
    return await sendWindowToPrinter(win, options);
  } finally {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch {}
  }
}

function findLibreOffice() {
  const candidates = process.platform === 'win32'
    ? [
        'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
        'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
      ]
    : ['/usr/bin/soffice', '/usr/local/bin/soffice', '/usr/bin/libreoffice'];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const locator = process.platform === 'win32' ? 'where.exe' : 'which';
  const names = process.platform === 'win32' ? ['soffice.exe'] : ['soffice', 'libreoffice'];
  for (const name of names) {
    try {
      const out = execFileSync(locator, [name], { encoding: 'utf8', timeout: 3000, windowsHide: true });
      const first = String(out || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
      if (first && fs.existsSync(first)) return first;
    } catch {}
  }
  return null;
}

function runExec(cmd, args, env = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: OFFICE_CONVERT_TIMEOUT_MS, windowsHide: true, env: { ...process.env, ...env } }, (err) => {
      resolve(!err);
    });
  });
}

/**
 * Best-effort Office (.ppt/.pptx/.doc/.docx) to PDF conversion using LibreOffice or Windows MS Office COM.
 * Returns path to generated PDF or null if unavailable.
 */
async function convertOfficeToPdf(inputPath, outDir) {
  const ext = path.extname(inputPath).toLowerCase();
  const base = path.basename(inputPath, ext);
  const expectedPdf = path.join(outDir, `${base}.pdf`);
  try {
    if (fs.existsSync(expectedPdf)) fs.unlinkSync(expectedPdf);
  } catch {}

  const soffice = findLibreOffice();
  if (soffice) {
    const ok = await runExec(soffice, ['--headless', '--norestore', '--convert-to', 'pdf', '--outdir', outDir, inputPath]);
    if (ok && fs.existsSync(expectedPdf)) return expectedPdf;
  }

  if (process.platform === 'win32') {
    const isPpt = ext === '.ppt' || ext === '.pptx';
    const psScript = isPpt
      ? `$app = New-Object -ComObject PowerPoint.Application; try { $app.DisplayAlerts = 1 } catch {}; try { $p = $app.Presentations.Open($env:PSA_IN, $true, $false, $false); $p.SaveAs($env:PSA_OUT, 32); $p.Close() } finally { $app.Quit() }`
      : `$app = New-Object -ComObject Word.Application; $app.Visible = $false; try { $app.DisplayAlerts = 0 } catch {}; try { $d = $app.Documents.Open($env:PSA_IN, $false, $true); $d.ExportAsFixedFormat($env:PSA_OUT, 17); $d.Close($false) } finally { $app.Quit() }`;
    const ok = await runExec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      PSA_IN: inputPath,
      PSA_OUT: expectedPdf,
    });
    if (ok && fs.existsSync(expectedPdf)) return expectedPdf;
  }
  return null;
}

/**
 * Print one stored order file (or item in a multi-file order). Never throws; never deletes the file on failure.
 * @returns {Promise<{ok:boolean, reason?:string, fallbackFile?:string}>}
 */
async function printOrderFile({ serverUrl, shopToken, order, item, printerName, photoEnhance, queueDir }) {
  const target = item || order;
  const saved = target.saved || order.saved;
  const ext = path.extname(saved || '').toLowerCase();
  const stem = path.basename(saved || `${order.id}${ext}`, ext);
  const dest = path.join(queueDir, `${stem}${ext}`);
  fs.mkdirSync(queueDir, { recursive: true });

  let fileSize = 0;
  try {
    const dl = await downloadToFileStream(`${serverUrl}/files/${encodeURIComponent(saved)}`, dest, { 'x-shop-token': shopToken });
    fileSize = dl.size || 0;
  } catch (err) {
    return { ok: false, reason: 'File download nahi hua: ' + err.message };
  }
  const kind = sniffFileHead(dest);
  if (!extMatchesType(ext, kind)) {
    try { fs.unlinkSync(dest); } catch {}
    return { ok: false, reason: 'File corrupt hai. Customer se dobara upload karwao.' };
  }

  const copies = target.copies ?? order.copies ?? 1;
  const isColour = (target.colour || order.colour) === 'Colour';
  const duplex = !!(target.duplex ?? order.duplex);
  const rawPps = Number(target.pagesPerSheet ?? order.pagesPerSheet ?? 1);
  const pagesPerSheet = PAGES_PER_SHEET_OPTIONS.includes(rawPps) ? rawPps : 1;
  const pageRange = String(target.pageRange ?? order.pageRange ?? '').trim();
  const fitA4 = (target.fitA4 ?? order.fitA4) !== false;
  const enhance = photoEnhance !== undefined ? !!photoEnhance : !!(target.photoEnhance ?? order.photoEnhance);
  let tempPdf = null;

  try {
    let result;
    if (kind === 'pdf') {
      if ((pageRange || pagesPerSheet > 1) && fileSize <= LARGE_PDF_RENDER_THRESHOLD) {
        result = await printPdfWithOptions({ serverUrl, shopToken, pdfPath: dest, printerName, copies, colour: isColour, duplex, pageRange, pagesPerSheet, fitA4 });
      } else {
        result = await printHtmlToWindow({ filePath: dest, printerName, copies, colour: isColour, duplex, pageSize: 'A4' });
      }
    } else if (IMAGE_KINDS.has(kind)) {
      const html = imagePageHtml(dest, fitA4, enhance);
      result = await printHtmlToWindow({ html, filePath: dest, printerName, copies, colour: isColour, duplex, pageSize: 'A4' });
    } else if (OFFICE_KINDS.has(kind)) {
      tempPdf = await convertOfficeToPdf(dest, queueDir);
      if (!tempPdf) {
        return {
          ok: false,
          fallbackFile: dest,
          reason: 'PPT/Word print ke liye MS Office ya LibreOffice chahiye — file khol di hai, Ctrl+P karo (ya customer se PDF bhejne ko kaho).',
        };
      }
      if (pageRange || pagesPerSheet > 1) {
        result = await printPdfWithOptions({ serverUrl, shopToken, pdfPath: tempPdf, printerName, copies, colour: isColour, duplex, pageRange, pagesPerSheet, fitA4 });
      } else {
        result = await printHtmlToWindow({ filePath: tempPdf, printerName, copies, colour: isColour, duplex, pageSize: 'A4' });
      }
    } else {
      return { ok: false, fallbackFile: dest, reason: 'Is format ko direct print nahi kar paaye.' };
    }
    if (result.ok) {
      try {
        fs.unlinkSync(dest);
      } catch {}
    } else {
      result.fallbackFile = dest;
    }
    return result;
  } catch (err) {
    return { ok: false, fallbackFile: dest, reason: 'Print error: ' + err.message };
  } finally {
    if (tempPdf) {
      try {
        fs.unlinkSync(tempPdf);
      } catch {}
    }
  }
}

/** Remove temporary print-queue copies once TTL has passed so customer files never accumulate. */
function sweepPrintQueue(queueDir, maxAgeMs, keepNames) {
  try {
    if (!fs.existsSync(queueDir)) return 0;
    const keep = typeof keepNames === 'function' ? keepNames : (keepNames instanceof Set ? (n) => keepNames.has(n) : null);
    const now = Date.now();
    let removed = 0;
    for (const name of fs.readdirSync(queueDir)) {
      if (keep && keep(name)) continue;
      const full = path.join(queueDir, name);
      try {
        const stat = fs.statSync(full);
        if (stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
          fs.unlinkSync(full);
          removed += 1;
        }
      } catch {}
    }
    return removed;
  } catch {
    return 0;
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

/** Render an HTML page in a hidden window and return a PNG buffer (never cropped by screen size). */
async function captureHtmlPage({ html, filePath, width = 794, height = 1123, scale = 1 }) {
  const scaledW = Math.max(120, Math.round(width * scale));
  const scaledH = Math.max(120, Math.round(height * scale));
  const uniqueFile = path.join(
    path.dirname(filePath),
    `${path.basename(filePath, path.extname(filePath) || '.html')}-${crypto.randomUUID()}.html`
  );
  const win = new BrowserWindow({
    show: false,
    width: scaledW,
    height: scaledH,
    useContentSize: true,
    enableLargerThanScreen: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    fs.mkdirSync(path.dirname(uniqueFile), { recursive: true });
    const renderHtml = scale !== 1 ? html.replace('</head>', `<style>html{zoom:${scale};}</style></head>`) : html;
    fs.writeFileSync(uniqueFile, renderHtml, 'utf8');
    // A never-shown window may capture blank white before its first paint;
    // wait for ready-to-paint (with a timeout fallback) before capturing.
    const painted = new Promise((r) => {
      const t = setTimeout(r, 1500);
      win.webContents.once('ready-to-paint', () => { clearTimeout(t); r(); });
    });
    await win.loadURL(pathToFileURL(uniqueFile).href);
    await painted;
    await new Promise((r) => setTimeout(r, 150));
    const image = await win.webContents.capturePage();
    return image.toPNG();
  } finally {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch {}
    try {
      fs.unlinkSync(uniqueFile);
    } catch {}
  }
}

/** Render an HTML page to a PDF buffer using exact millimeter page dimensions. */
async function captureHtmlPdf({ html, filePath, widthIn = 8.27, heightIn = 11.69 }) {
  const uniqueFile = path.join(
    path.dirname(filePath),
    `${path.basename(filePath, path.extname(filePath) || '.html')}-${crypto.randomUUID()}.html`
  );
  const win = new BrowserWindow({
    show: false,
    width: 794,
    height: 1123,
    useContentSize: true,
    enableLargerThanScreen: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  try {
    fs.mkdirSync(path.dirname(uniqueFile), { recursive: true });
    fs.writeFileSync(uniqueFile, html, 'utf8');
    const painted = new Promise((r) => {
      const t = setTimeout(r, 1500);
      win.webContents.once('ready-to-paint', () => { clearTimeout(t); r(); });
    });
    await win.loadURL(pathToFileURL(uniqueFile).href);
    await painted;
    await new Promise((r) => setTimeout(r, 150));
    return await win.webContents.printToPDF({
      printBackground: true,
      pageSize: { width: widthIn, height: heightIn },
      margins: { marginType: 'none' },
    });
  } finally {
    try {
      if (!win.isDestroyed()) win.destroy();
    } catch {}
    try {
      fs.unlinkSync(uniqueFile);
    } catch {}
  }
}

module.exports = {
  printOrderFile,
  printHtmlToWindow,
  printPdfWithOptions,
  captureHtmlPage,
  captureHtmlPdf,
  openFileForManualPrint,
  createPrintQueue,
  sweepPrintQueue,
  httpGetBuffer,
  downloadToFileStream,
  sniff,
  sniffFileHead,
  pickPrinterForOrder,
  classifyPrinterStatus,
};

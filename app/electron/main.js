// PrintSmart Arena — Electron main process.
// Owns the local print server, the shop window, tray, auto-start and updates.
'use strict';

const { app, BrowserWindow, ipcMain, Notification, shell, Tray, Menu, nativeImage, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const { PrintServer } = require('../server/index.js');
const { printOrderFile, printHtmlToWindow, captureHtmlPage, createPrintQueue, openFileForManualPrint } = require('./print.js');
const { buildPosterHtml } = require('./poster.js');
const QRCode = require('qrcode');

const enqueuePrint = createPrintQueue();

let win = null;
let tray = null;
let server = null;
let serverPort = 0;
let serverError = '';
let quitting = false;
let updateReady = null;
let autoUpdaterRef = null;
let adminUnlocked = false;

const userData = app.getPath('userData');
const SELFTEST = process.argv.includes('--selftest');
if (SELFTEST) {
  const os = require('os');
  const dir = path.join(os.tmpdir(), `psa-selftest-${process.pid}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'desktop-settings.json'), JSON.stringify({ setupDone: true, sound: false, printer: '' }));
  app.setPath('userData', dir);
}
const dataRoot = app.getPath('userData');
const logFile = path.join(dataRoot, 'printsmart.log');
const desktopSettingsFile = path.join(dataRoot, 'desktop-settings.json');
const DEFAULT_DESKTOP = { printer: '', sound: true, setupDone: false };

function log(...args) {
  const line = `[${new Date().toISOString()}] ${args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ')}`;
  console.log(line);
  try {
    fs.mkdirSync(dataRoot, { recursive: true });
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 1024 * 1024) fs.renameSync(logFile, logFile + '.old');
    fs.appendFileSync(logFile, line + '\n');
  } catch {
    /* logging must never crash the app */
  }
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return { ...fallback };
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { ...fallback, ...parsed };
  } catch {
    return { ...fallback };
  }
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

let desktopSettings = readJson(desktopSettingsFile, DEFAULT_DESKTOP);
function saveDesktopSettings(patch) {
  desktopSettings = { ...desktopSettings, ...patch };
  writeJson(desktopSettingsFile, desktopSettings);
  return desktopSettings;
}

/** Dev-only: seed realistic orders so the UI self-test screenshot shows a busy counter. */
function seedSelftestOrders() {
  if (!server) return;
  const now = Date.now();
  const samples = [
    { customer: 'Ramesh Kumar', phone: '9876543210', file: 'notes-chapter-3.pdf', status: 'Pending', copies: 2, pages: 6, colour: 'B/W', rate: 2, price: 24, ageMin: 2 },
    { customer: 'Priya Sharma', phone: '9812345678', file: 'aadhaar-copy.jpg', status: 'Pending', copies: 1, pages: 1, colour: 'Colour', rate: 10, price: 10, ageMin: 4 },
    { customer: 'Amit Verma', phone: '', file: 'assignment.pdf', status: 'Approved', copies: 1, pages: 12, colour: 'B/W', rate: 2, price: 24, ageMin: 7 },
    { customer: 'Sneha Rao', phone: '9700112233', file: 'id-card.png', status: 'PrintFailed', copies: 3, pages: 1, colour: 'Colour', rate: 10, price: 30, ageMin: 9 },
    { customer: 'Walk-in', phone: '', file: 'form.pdf', status: 'Done', copies: 1, pages: 2, colour: 'B/W', rate: 2, price: 4, ageMin: 20 },
  ];
  for (const s of samples) {
    const id = crypto.randomBytes(8).toString('hex');
    const ext = path.extname(s.file);
    const saved = id + ext;
    try {
      fs.writeFileSync(path.join(server.store.uploadsDir, saved), Buffer.from('%PDF-1.4 demo'));
    } catch {}
    server.store.addOrder({
      id,
      token: crypto.randomBytes(16).toString('hex'),
      shop: 'shop',
      shopName: 'Sharma Xerox & Print',
      customer: s.customer,
      phone: s.phone,
      file: s.file,
      saved,
      mime: 'pdf',
      size: 13,
      copies: s.copies,
      pages: s.pages,
      colour: s.colour,
      rate: s.rate,
      price: s.price,
      status: s.status,
      created: new Date(now - s.ageMin * 60000).toISOString(),
      fileDeleted: false,
      finishedAt: s.status === 'Done' ? new Date().toISOString() : undefined,
    });
  }
}

function trayIconPath() {
  const bundled = path.join(__dirname, '..', 'assets', 'tray.png');
  const extracted = path.join(dataRoot, 'tray.png');
  try {
    if (!fs.existsSync(extracted) && fs.existsSync(bundled)) fs.copyFileSync(bundled, extracted);
    if (fs.existsSync(extracted)) return extracted;
  } catch {
    /* fall through */
  }
  return bundled;
}

function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createWindow() {
  const hiddenLaunch = process.argv.includes('--hidden');
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1000,
    minHeight: 680,
    show: false,
    title: 'PrintSmart Arena',
    backgroundColor: '#07060C',
    autoHideMenuBar: true,
    icon: trayIconPath(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    if (!hiddenLaunch) win.show();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    win = null;
  });
  return win;
}

function createTray() {
  const img = nativeImage.createFromPath(trayIconPath());
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('PrintSmart Arena');
  const rebuild = () =>
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open PrintSmart Arena', click: showWindow },
        { label: 'Customer page', click: () => shell.openExternal(server ? server.baseUrl() : 'http://localhost') },
        { type: 'separator' },
        {
          label: 'Quit',
          click: async () => {
            quitting = true;
            try {
              await server?.stop();
            } catch {}
            app.quit();
          },
        },
      ])
    );
  rebuild();
  tray.on('double-click', showWindow);
}

async function startServer() {
  try {
    server = new PrintServer({
      dataDir: path.join(dataRoot, 'data'),
      publicDir: path.join(app.getAppPath(), 'public'),
      logger: { log, error: (...a) => log('[server]', ...a) },
    });
    serverPort = await server.start();
    log('[server] started on port', serverPort, 'base', server.baseUrl());
  } catch (err) {
    serverError = err.message;
    log('[server] failed to start:', err);
  }
}

function setupTrayAutoStart() {
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] });
    }
  } catch (err) {
    log('[autostart]', err);
  }
}

function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdaterRef = autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.on('update-downloaded', (info) => {
      updateReady = info;
      log('[update] downloaded', info.version);
      if (win && !win.isDestroyed()) win.webContents.send('update:ready', info.version);
    });
    autoUpdater.on('error', (err) => log('[update]', err.message));
    const check = () => autoUpdater.checkForUpdates().catch((e) => log('[update]', e.message));
    setTimeout(check, 20 * 1000);
    setInterval(check, 4 * 60 * 60 * 1000);
  } catch (err) {
    log('[update] disabled:', err.message);
  }
}

async function posterData() {
  const s = server.store.getSettings();
  const shopUrl = `${server.baseUrl()}/?shop=${encodeURIComponent(s.shopId)}`;
  const shopQr = await QRCode.toDataURL(shopUrl, { width: 640, margin: 1, errorCorrectionLevel: 'M' });
  let upiQr = '';
  if (s.upiId && s.posterShowUpi !== false) {
    const params = new URLSearchParams({ pa: s.upiId, pn: s.shopName || 'Print Shop', cu: 'INR' });
    upiQr = await QRCode.toDataURL('upi://pay?' + params.toString(), { width: 420, margin: 1, errorCorrectionLevel: 'M' });
  }
  const html = buildPosterHtml({
    shopName: s.shopName,
    shopQr,
    upiQr,
    bw: s.bwRate,
    colour: s.colourRate,
    lang: s.posterLang,
    showRates: s.posterShowRates !== false,
    size: s.posterSize,
  });
  return { html, shopUrl };
}

// ---------------- IPC ----------------

function settingsPayload() {
  const shop = server ? server.store.getSettings() : {};
  return {
    shopName: shop.shopName || 'My Print Shop',
    bw: shop.bwRate ?? 2,
    colour: shop.colourRate ?? 10,
    upiId: shop.upiId || '',
    theme: shop.theme || 'violet',
    darkMode: shop.darkMode !== false,
    language: shop.language || 'en',
    printer: desktopSettings.printer,
    sound: desktopSettings.sound,
    setupDone: desktopSettings.setupDone,
    serverUrl: serverPort ? `http://127.0.0.1:${serverPort}` : '',
    baseUrl: server ? server.baseUrl() : '',
    version: app.getVersion(),
    serverError,
    pin: server ? server.store.pinStatus() : { enabled: false, type: 'pin' },
    trial: server ? server.store.trialStatus() : { active: true, daysLeft: 30 },
    posterLang: shop.posterLang || 'hi',
    posterShowRates: shop.posterShowRates !== false,
    posterShowUpi: shop.posterShowUpi !== false,
    posterSize: shop.posterSize || 'A4',
    siteUrl: 'https://printsmart.arenaai.in',
  };
}

async function apiFetch(p, options = {}) {
  if (!server) throw new Error('Local server is not running');
  const res = await fetch(`http://127.0.0.1:${serverPort}${p}`, {
    ...options,
    headers: { 'x-shop-token': server.store.getSettings().shopToken, ...(options.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function registerIpc() {
  ipcMain.handle('settings:get', () => settingsPayload());

  ipcMain.handle('settings:save', (_e, patch = {}) => {
    if (server && server.store.pinStatus().enabled && !adminUnlocked) throw new Error('PIN required');
    const shopPatch = {};
    if (patch.shopName !== undefined) shopPatch.shopName = patch.shopName;
    if (patch.bw !== undefined) shopPatch.bwRate = patch.bw;
    if (patch.colour !== undefined) shopPatch.colourRate = patch.colour;
    if (patch.upiId !== undefined) shopPatch.upiId = patch.upiId;
    if (patch.posterLang !== undefined) shopPatch.posterLang = patch.posterLang;
    if (patch.posterSize !== undefined) shopPatch.posterSize = patch.posterSize;
    if (patch.posterShowRates !== undefined) shopPatch.posterShowRates = !!patch.posterShowRates;
    if (patch.posterShowUpi !== undefined) shopPatch.posterShowUpi = !!patch.posterShowUpi;
    if (patch.theme !== undefined) shopPatch.theme = patch.theme;
    if (patch.darkMode !== undefined) shopPatch.darkMode = patch.darkMode;
    if (patch.language !== undefined) shopPatch.language = patch.language;
    if (server && Object.keys(shopPatch).length) server.store.updateSettings(shopPatch);
    const localPatch = {};
    for (const key of ['printer', 'sound', 'setupDone']) if (patch[key] !== undefined) localPatch[key] = patch[key];
    if (Object.keys(localPatch).length) saveDesktopSettings(localPatch);
    return settingsPayload();
  });

  ipcMain.handle('printers:list', async () => {
    try {
      const list = await win.webContents.getPrintersAsync();
      return list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
    } catch (err) {
      log('[printers]', err);
      return [];
    }
  });

  ipcMain.handle('notify', (_e, { title, body } = {}) => {
    try {
      if (Notification.isSupported()) new Notification({ title: String(title || 'PrintSmart Arena'), body: String(body || '') }).show();
    } catch (err) {
      log('[notify]', err);
    }
    if (win && !win.isFocused()) win.flashFrame(true);
    return true;
  });

  ipcMain.handle('server:info', () => ({
    port: serverPort,
    baseUrl: server ? server.baseUrl() : '',
    error: serverError,
  }));

  ipcMain.handle('qr:get', async () => {
    if (!server) return { dataUrl: '', url: '' };
    const url = `${server.baseUrl()}/?shop=${encodeURIComponent(server.store.getSettings().shopId)}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'M' });
    return { dataUrl, url };
  });

  ipcMain.handle('app:open-customer', () => {
    if (server) shell.openExternal(server.baseUrl());
  });

  ipcMain.handle('app:open-site', () => shell.openExternal('https://printsmart.arenaai.in'));

  // ---- app lock (PIN or password) ----
  ipcMain.handle('pin:status', () => (server ? server.store.pinStatus() : { enabled: false, type: 'pin' }));
  ipcMain.handle('pin:unlock', (_e, secret) => {
    if (!server) return false;
    const ok = server.store.verifyPin(String(secret || ''));
    if (ok) adminUnlocked = true;
    return ok;
  });
  ipcMain.handle('pin:lock', () => {
    adminUnlocked = false;
    return true;
  });
  ipcMain.handle('pin:set', (_e, { type, secret, current } = {}) => {
    if (!server) return { ok: false, reason: 'Server band hai' };
    const status = server.store.pinStatus();
    if (status.enabled && !adminUnlocked && !server.store.verifyPin(String(current || ''))) {
      return { ok: false, reason: 'Purana PIN galat hai' };
    }
    const s = String(secret || '');
    const isPin = type !== 'password';
    if (isPin && !/^\d{4,8}$/.test(s)) return { ok: false, reason: 'PIN 4–8 angka ka rakho' };
    if (!isPin && s.length < 4) return { ok: false, reason: 'Password kam se kam 4 character' };
    server.store.setPin(type, s);
    adminUnlocked = true;
    return { ok: true };
  });
  ipcMain.handle('pin:clear', (_e, current) => {
    if (!server) return { ok: false, reason: 'Server band hai' };
    if (server.store.pinStatus().enabled && !server.store.verifyPin(String(current || ''))) {
      return { ok: false, reason: 'PIN galat hai' };
    }
    server.store.clearPin();
    adminUnlocked = true;
    return { ok: true };
  });
  ipcMain.handle('license:status', () => (server ? { trial: server.store.trialStatus(), pin: server.store.pinStatus() } : null));

  ipcMain.handle('orders:list', () => apiFetch('/api/orders'));
  ipcMain.handle('orders:act', (_e, id, action) => {
    const allowed = ['approve', 'reject', 'done', 'printed', 'failed'];
    if (!allowed.includes(action) || !/^[a-f0-9]{16}$/.test(String(id))) throw new Error('Bad request');
    return apiFetch(`/api/orders/${id}/${action}`, { method: 'POST' });
  });

  ipcMain.handle('print:order', async (_e, id) => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai. App restart karo.' };
      const order = server.store.getOrder(String(id));
      if (!order) return { ok: false, reason: 'Order nahi mila.' };
      if (!['Approved', 'PrintFailed'].includes(order.status)) return { ok: false, reason: 'Order print ke liye ready nahi hai.' };

      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) {
        return { ok: false, needsPrinter: true, reason: `Printer "${printerName}" nahi mila. Settings me printer dobara chuno.` };
      }
      if (!printerName) {
        const def = printers.find((p) => p.isDefault) || printers[0];
        if (!def) return { ok: false, needsPrinter: true, reason: 'Windows me koi printer nahi mila.' };
        printerName = def.name;
      }

      const result = await enqueuePrint(() =>
        printOrderFile({
          serverUrl: `http://127.0.0.1:${serverPort}`,
          shopToken: server.store.getSettings().shopToken,
          order,
          printerName,
          queueDir: path.join(dataRoot, 'print-queue'),
        })
      );

      if (result.ok) {
        await apiFetch(`/api/orders/${id}/printed`, { method: 'POST' });
        return { ok: true };
      }

      await apiFetch(`/api/orders/${id}/failed`, { method: 'POST' }).catch(() => {});
      const file = path.join(dataRoot, 'print-queue', `${order.id}${path.extname(order.saved || '')}`);
      const opened = await openFileForManualPrint(file);
      return { ok: false, reason: result.reason || 'Print nahi hua.', fallbackOpened: opened };
    } catch (err) {
      log('[print:order]', err);
      return { ok: false, reason: 'Print error: ' + err.message };
    }
  });

  ipcMain.handle('print:test', async () => {
    try {
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const shop = server ? server.store.getSettings() : {};
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        @page { size: A4; margin: 16mm; }
        body { font-family: 'Segoe UI', sans-serif; color:#111; }
        h1 { font-size: 34px; color:#5314E7; margin:0 0 6px; }
        .big { font-size: 24px; margin: 18px 0; }
        .ok { color:#16a34a; font-weight:800; font-size:28px; }
        .box { border:2px dashed #7E03FC; border-radius: 12px; padding: 18px; margin-top: 10px; }
      </style></head><body>
        <h1>PrintSmart Arena</h1>
        <div class="big">Shop: <b>${String(shop.shopName || '').replace(/[<>&]/g, '')}</b></div>
        <div class="box">
          <div class="ok">✓ Printer sahi kaam kar raha hai</div>
          <p>Printer: ${printerName.replace(/[<>&]/g, '')}</p>
          <p>Yeh test page hai. Agar yeh print hua, to setup sahi hai.</p>
          <p>${new Date().toLocaleString('en-IN')}</p>
        </div>
      </body></html>`;
      const r = await printHtmlToWindow({ html, filePath: path.join(dataRoot, 'test-page.html'), printerName, copies: 1, pageSize: 'A4' });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[print:test]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:preview', async () => {
    try {
      if (!server) return { ok: false };
      const { html } = await posterData();
      const png = await captureHtmlPage({ html, filePath: path.join(dataRoot, 'poster-preview.html'), width: 794, height: 1123 });
      return { ok: true, dataUrl: 'data:image/png;base64,' + png.toString('base64') };
    } catch (err) {
      log('[poster:preview]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:print', async () => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html } = await posterData();
      const printers = await win.webContents.getPrintersAsync();
      const printerName = desktopSettings.printer || (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      const r = await printHtmlToWindow({ html, filePath: path.join(dataRoot, 'qr-poster.html'), printerName, copies: 1, pageSize: server.store.getSettings().posterSize });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[poster:print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged || !autoUpdaterRef) return { ok: false, reason: 'Updates sirf installed app me chalte hain.' };
    try {
      const r = await autoUpdaterRef.checkForUpdates();
      return { ok: true, version: r?.updateInfo?.version || app.getVersion() };
    } catch (err) {
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('update:install', () => {
    if (updateReady && autoUpdaterRef) {
      quitting = true;
      autoUpdaterRef.quitAndInstall();
      return true;
    }
    return false;
  });

  ipcMain.handle('app:version', () => app.getVersion());
}

// ---------------- app lifecycle ----------------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());

  app.whenReady().then(async () => {
    registerIpc();
    await startServer();
    if (SELFTEST && server) {
      server.store.updateSettings({ shopName: 'Sharma Xerox & Print', bwRate: 2, colourRate: 10 });
      seedSelftestOrders();
    }
    createWindow();
    if (!SELFTEST) createTray();
    setupTrayAutoStart();
    setupUpdater();
    if (SELFTEST) {
      win.webContents.once('did-finish-load', async () => {
        try {
          await new Promise((r) => setTimeout(r, 2500));
          const dom = await win.webContents.executeJavaScript(`({
            heroToken: (document.getElementById('heroToken')||{}).textContent || '',
            heroButtons: document.querySelectorAll('#heroOrder button').length,
            orderRows: document.querySelectorAll('#orders .qrow').length,
            shopLabel: (document.getElementById('shopLabel')||{}).textContent || '',
            pending: (document.getElementById('stPending')||{}).textContent || '',
            waiting: (document.getElementById('stWaiting')||{}).textContent || '',
            bodyClass: document.body.className,
            wizardHidden: document.getElementById('wizard').classList.contains('hidden'),
            logoLoaded: (() => { const i = document.querySelector('.rail-logo'); return !!(i && i.naturalWidth > 0); })()
          })`);
          const image = await win.webContents.capturePage();
          const out = path.join(dataRoot, 'selftest-main.png');
          fs.writeFileSync(out, image.toPNG());

          // Navigation + IPC round-trip (QR, poster preview, settings persistence).
          const wiz = await win.webContents.executeJavaScript(`(async () => {
            const roundtrip = await (async () => {
              const before = await window.psa.getSettings();
              await window.psa.saveSettings({ shopName: 'Roundtrip Shop', bw: 3 });
              const after = await window.psa.getSettings();
              await window.psa.saveSettings({ shopName: 'Sharma Xerox & Print', bw: 2 });
              return { before: before.shopName, after: after.shopName, bw: after.bw };
            })();
            document.getElementById('settingsBtn').click();
            await new Promise(r => setTimeout(r, 1400));
            const qr = await window.psa.getQr();
            const poster = await window.psa.poster.preview();
            return {
              roundtrip,
              settingsVisible: !document.getElementById('view-settings').classList.contains('hidden'),
              counterHidden: document.getElementById('view-counter').classList.contains('hidden'),
              qrOk: !!(qr && qr.dataUrl && qr.dataUrl.startsWith('data:image/png')),
              qrUrl: (qr && qr.url) || '',
              posterOk: !!(poster && poster.ok && poster.dataUrl && poster.dataUrl.startsWith('data:image/png')),
              swatches: document.querySelectorAll('#themeSwatches .swatch').length,
              link: (document.getElementById('wLink')||{}).textContent || ''
            };
          })()`);
          const image2 = await win.webContents.capturePage();
          fs.writeFileSync(path.join(dataRoot, 'selftest-settings.png'), image2.toPNG());

          const problems = [];
          if (dom.heroButtons < 2) problems.push('hero order missing buttons');
          if (dom.orderRows < 3) problems.push('queue rows not rendered');
          if (!dom.shopLabel.includes('Sharma')) problems.push('shop name not loaded: ' + dom.shopLabel);
          if (dom.pending !== '2') problems.push('pending stat wrong: ' + dom.pending);
          if (dom.waiting !== '2') problems.push('waiting stat wrong: ' + dom.waiting);
          if (!dom.wizardHidden) problems.push('wizard should be hidden after setup');
          if (!dom.logoLoaded) problems.push('brand logo failed to load (CSP or path)');
          if (!wiz.settingsVisible) problems.push('settings view did not open');
          if (!wiz.counterHidden) problems.push('counter view still visible');
          if (!wiz.qrOk) problems.push('QR data URL failed');
          if (!wiz.posterOk) problems.push('poster preview failed');
          if (wiz.swatches !== 5) problems.push('theme swatches missing');
          if (wiz.roundtrip.after !== 'Roundtrip Shop' || wiz.roundtrip.bw !== 3) problems.push('settings IPC round-trip failed: ' + JSON.stringify(wiz.roundtrip));
          if (problems.length) {
            console.error('SELFTEST FAIL ' + JSON.stringify({ problems, dom, wiz }));
            app.exit(1);
          } else {
            console.log('SELFTEST OK ' + JSON.stringify({ dom, wiz }) + ' screenshots=' + out);
            app.exit(0);
          }
        } catch (err) {
          console.error('SELFTEST FAIL', err);
          app.exit(1);
        }
      });
    }
  });

  app.on('activate', () => showWindow());
  // Keep running in the tray when all windows are closed.
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => {
    quitting = true;
  });
}

// PrintSmart Arena — Electron main process.
// Owns the local print server, the shop window, tray, auto-start and updates.
'use strict';

const { app, BrowserWindow, ipcMain, Notification, shell, Tray, Menu, nativeImage, dialog, safeStorage } = require('electron');
app.setName('PrintSmart Arena');
if (process.platform === 'win32') {
  app.setAppUserModelId('in.arenaai.printsmartarena');
}
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const { PrintServer } = require('../server/index.js');
const { extMatchesType, isValidUpiId } = require('../server/security.js');
const { ORDER_STATUS, MULTI_COUNTER, LIMITS, PLAN_CATALOG } = require('../shared/constants.js');
const { RECON_COLUMNS, reconValues } = require('../shared/report-csv.js');
const { createLicenseManager } = require('./license.js');
const { printOrderFile, printHtmlToWindow, captureHtmlPage, captureHtmlPdf, createPrintQueue, openFileForManualPrint, sweepPrintQueue, pickPrinterForOrder, classifyPrinterStatus, downloadToFileStream, sniffFileHead } = require('./print.js');
const { buildPosterHtml, buildDualQrSheetHtml, posterDimensionsPx } = require('./poster.js');
const { buildMarketingHtml, getMarketingTemplateSpec } = require('./marketing.js');
const { buildIdSheetHtml, buildPhotoSheetHtml } = require('./idcard.js');
const { qrToSvgDataUrl, QR_STYLES, QR_EYES } = require('./qr.js');
const { CloudClient } = require('../cloud/client.js');
const { SITE_URL } = require('../cloud/config.js');
const QRCode = require('qrcode');

const enqueuePrint = createPrintQueue();
const printingOrders = new Set();

let win = null;
let displayWin = null;
let tray = null;
let server = null;
let serverPort = 0;
let serverError = '';
let cloudClient = null;
let licenseManager = null;
let crashRecoveredCount = 0;
let quitting = false;
let updateReady = null;
let autoUpdaterRef = null;
let adminUnlocked = false;
let pinFailedAttempts = 0;
let pinCooldownUntil = 0;
let secondaryHeartbeatTimer = null;
let secondaryHeartbeatInFlight = false;
const secondaryFileDownloads = new Set();

const userData = app.getPath('userData');
const SELFTEST = process.argv.includes('--selftest');
const AUDIT_SCREENS = SELFTEST || process.argv.includes('--audit-screens');
if (AUDIT_SCREENS) {
  const os = require('os');
  const dir = path.join(os.tmpdir(), `psa-selftest-${process.pid}-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'desktop-settings.json'), JSON.stringify({ setupDone: true, sound: false, printer: '' }));
  app.setPath('userData', dir);
}
const dataRoot = app.getPath('userData');

// Single instance: a second launch focuses the open counter instead of starting another server.
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
} else {
  app.on('second-instance', () => {
    try {
      const w = require('electron').BrowserWindow.getAllWindows()[0];
      if (w) {
        if (w.isMinimized()) w.restore();
        w.show();
        w.focus();
      }
    } catch {}
  });
}

const logFile = path.join(dataRoot, 'printsmart.log');
const desktopSettingsFile = path.join(dataRoot, 'desktop-settings.json');
const DEFAULT_DESKTOP = {
  printer: '',
  printerBw: '',
  printerColour: '',
  sound: true,
  voiceAlert: false,
  rushMode: false,
  autoStart: true,
  updateChannel: 'latest',
  ownerWhatsapp: '',
  setupDone: false,
};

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
  for (const candidate of [file, file + '.bak']) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { ...fallback, ...parsed };
      }
    } catch {
      continue;
    }
  }
  return { ...fallback };
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  const bak = file + '.bak';
  const json = JSON.stringify(value, null, 2);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, json, 'utf8');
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
  // A real 8x8 PNG so the image preview/edit IPC can be exercised by --selftest.
  const demoPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAklEQVR4AewaftIAAAFrSURBVMXBgQraQBQAwd2Q///lrQ88OERTK4XM2AM3OrjZyZPKNypUlgqVUTFUvlFxsqn4ROWTiqFSsVR8ojIObnbyhsquYlexqFxR2VXsTn6gUrFU/OrgBxU7FZVfHNzs5I2Kv1EZFSpDpWJXceVko/INlYqhUjFUdip/c3Czk6eKX1So7Cq+dfKkUjFURsVQ2VVcURkVi0qFylJxslEZFSoqo+KVyjsqVyp2Bzc72VR8orJULBUqo+KKSsVQqTh5qlAZFaNiqFTsKj5R+URlVIyDm9kDDyrfqlBZKoZKxaJSsagsFcMe+EcqFYvKqBgqo2JRqVBZKk6eVL5RMVReqVRUDJWKKwc3O9lUfKLyTsUVlVGhUrE7eUNlV7GrUBkqFUPlSsWiUnFws5MfqCwVKqNiqLxS2VWMk/+gYqhU7CquHLxRUVFR8apiUVkqVCoqXqm8OrjZyUblGypLxScVKqOiQmVUDHvgRn8AiGcSPZDgFZ8AAAAASUVORK5CYII=',
    'base64'
  );
  for (const s of samples) {
    const id = crypto.randomBytes(8).toString('hex');
    const ext = path.extname(s.file);
    const saved = id + ext;
    const bytes = /\.(png|jpe?g|webp|bmp|gif)$/i.test(s.file) ? demoPng : Buffer.from('%PDF-1.4 demo');
    try {
      fs.writeFileSync(path.join(server.store.uploadsDir, saved), bytes);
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
      mime: /\.(png|jpe?g|webp|bmp|gif)$/i.test(s.file) ? (/\.png$/i.test(s.file) ? 'png' : 'jpg') : 'pdf',
      size: /\.(png|jpe?g|webp|bmp|gif)$/i.test(s.file) ? demoPng.length : 13,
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
  win.loadFile(
    path.join(__dirname, 'renderer', 'index.html'),
    process.argv.includes('--boot-demo') ? { query: { bootDemo: '1' } } : undefined
  );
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
            stopSecondaryHeartbeatLoop();
            try {
              licenseManager?.stop?.();
            } catch {}
            try {
              await cloudClient?.stop?.();
            } catch {}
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

function activePrintQueueNames() {
  const keep = new Set();
  if (!server) return keep;
  for (const o of server.store.listOrders()) {
    if (o.status !== 'PrintFailed' && o.status !== 'Approved' && o.status !== ORDER_STATUS.NEEDS_REVIEW) continue;
    if (o.saved) keep.add(path.basename(o.saved));
    if (Array.isArray(o.items)) {
      for (const it of o.items) {
        if (it?.saved) keep.add(path.basename(it.saved));
      }
    }
  }
  return keep;
}

function buildCountersHealthPayload() {
  if (!server) {
    return {
      counterRole: 'primary',
      primaryUrl: '',
      primaryOnline: true,
      primaryOffline: false,
      missedHeartbeats: 0,
      threshold: MULTI_COUNTER.MISSED_HEARTBEAT_THRESHOLD,
      manualTakeover: false,
      lastPrimarySeenAt: 0,
      revoked: false,
      deviceId: '',
      pairedCounterId: '',
      pairedCounters: [],
    };
  }
  const s = server.store.getSafeSettings();
  const h = server.counters.getPrimaryHealth();
  return {
    counterRole: s.counterRole || 'primary',
    primaryUrl: s.primaryUrl || '',
    primaryOnline: h.primaryOnline,
    primaryOffline: h.primaryOffline,
    missedHeartbeats: h.missedHeartbeats,
    threshold: h.threshold,
    manualTakeover: !!(h.manualTakeover || s.manualTakeover),
    lastPrimarySeenAt: h.lastPrimarySeenAt,
    revoked: h.revoked,
    deviceId: s.deviceId || '',
    pairedCounterId: s.pairedCounterId || '',
    pairedCounters: server.counters.listPairedDevices(),
  };
}

function emitCountersHealth() {
  if (win && !win.isDestroyed()) {
    win.webContents.send('counters:health', buildCountersHealthPayload());
  }
}

function emitOrdersChanged() {
  if (win && !win.isDestroyed()) {
    win.webContents.send('orders:changed');
  }
}

function stopSecondaryHeartbeatLoop() {
  if (secondaryHeartbeatTimer) {
    clearInterval(secondaryHeartbeatTimer);
    secondaryHeartbeatTimer = null;
  }
}

async function runSecondaryHeartbeatTick() {
  if (!server || secondaryHeartbeatInFlight) return;
  const s = server.store.getSettings();
  if (s.counterRole !== 'secondary' || !s.primaryUrl || !s.pairedCounterToken) return;
  secondaryHeartbeatInFlight = true;
  try {
    const primaryBase = s.primaryUrl.replace(/\/+$/, '');
    const prev = server.counters.getPrimaryHealth();
    const rt = server.counters._selfRuntime || {};
    const bwPrinterName = s.bwPrinterLabel || rt.bwPrinterName || desktopSettings.printerBw || desktopSettings.printer || '';
    const colourPrinterName = s.colourPrinterLabel || rt.colourPrinterName || desktopSettings.printerColour || desktopSettings.printer || '';
    const bwReady = rt.bwReady !== false;
    const colourReady = rt.colourReady !== false;
    const selfCounterId = s.pairedCounterId || s.deviceId || 'counter-2';
    const queueLength = server.store
      .listOrders()
      .filter((o) => (o.status === ORDER_STATUS.PENDING || o.status === ORDER_STATUS.APPROVED) && (!o.assignedCounterId || o.assignedCounterId === selfCounterId))
      .length;

    const headers = {
      'Content-Type': 'application/json',
      'x-counter-token': s.pairedCounterToken,
      'x-device-id': s.deviceId || '',
    };

    try {
      const res = await fetch(`${primaryBase}/api/counters/heartbeat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          deviceId: s.deviceId || '',
          counterId: s.pairedCounterId || '',
          counterName: s.counterName || 'Counter 2',
          bwPrinterName,
          colourPrinterName,
          bwReady,
          colourReady,
          queueLength,
        }),
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        server.counters.recordPrimaryHeartbeatSuccess();
      } else {
        const errBody = await res.json().catch(() => ({}));
        const revoked = res.status === 401 || errBody?.code === 'COUNTER_REVOKED';
        server.counters.recordPrimaryHeartbeatMiss(Date.now(), { revoked });
      }
    } catch {
      server.counters.recordPrimaryHeartbeatMiss(Date.now());
    }

    const next = server.counters.getPrimaryHealth();
    if (
      prev.primaryOnline !== next.primaryOnline ||
      prev.primaryOffline !== next.primaryOffline ||
      prev.missedHeartbeats !== next.missedHeartbeats ||
      prev.manualTakeover !== next.manualTakeover ||
      prev.revoked !== next.revoked
    ) {
      emitCountersHealth();
    }

    if ((next.primaryOnline || !next.manualTakeover) && !next.revoked) {
      try {
        const ordRes = await fetch(`${primaryBase}/api/orders`, {
          method: 'GET',
          headers: {
            'x-counter-token': s.pairedCounterToken,
            'x-device-id': s.deviceId || '',
          },
          signal: AbortSignal.timeout(2500),
        });
        if (ordRes.ok) {
          const remoteOrders = await ordRes.json().catch(() => null);
          if (Array.isArray(remoteOrders)) {
            let changed = false;
            for (const ro of remoteOrders) {
              if (!ro || !ro.id || printingOrders.has(ro.id)) continue;
              const prevLocal = server.store.getOrder(ro.id);
              const { inserted } = server.store.upsertLanOrder(ro);
              if (
                inserted ||
                !prevLocal ||
                prevLocal.status !== ro.status ||
                prevLocal.updatedAt !== ro.updatedAt ||
                prevLocal.assignedCounterId !== ro.assignedCounterId ||
                prevLocal.price !== ro.price
              ) {
                changed = true;
              }
              if (
                !ro.fileDeleted &&
                [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.NEEDS_REVIEW].includes(ro.status)
              ) {
                const candidates = Array.isArray(ro.items) && ro.items.length
                  ? ro.items.map((it) => ({ saved: it?.saved, size: Number(it?.size) || 0 }))
                  : [{ saved: ro.saved, size: Number(ro.size) || 0 }];
                for (const c of candidates) {
                  if (!c.saved || c.size > LIMITS.MAX_FILE_BYTES) continue;
                  const dest = server.store.filePath(c.saved);
                  if (dest && !fs.existsSync(dest) && !secondaryFileDownloads.has(c.saved)) {
                    secondaryFileDownloads.add(c.saved);
                    ensureOrderFileCachedFromPrimary(c.saved)
                      .catch(() => {})
                      .finally(() => secondaryFileDownloads.delete(c.saved));
                  }
                }
              }
            }
            if (changed) emitOrdersChanged();
          }
        }
      } catch {
        /* ignore transient order poll error; heartbeat tracks offline threshold */
      }
    }
  } finally {
    secondaryHeartbeatInFlight = false;
  }
}

function startSecondaryHeartbeatLoop() {
  stopSecondaryHeartbeatLoop();
  if (!server) return;
  const s = server.store.getSettings();
  if (s.counterRole !== 'secondary' || !s.primaryUrl || !s.pairedCounterToken) return;
  secondaryHeartbeatTimer = setInterval(() => {
    runSecondaryHeartbeatTick().catch(() => {});
  }, MULTI_COUNTER.HEARTBEAT_INTERVAL_MS);
  secondaryHeartbeatTimer.unref?.();
}

async function ensureOrderFileCachedFromPrimary(savedName) {
  if (!server || !savedName) return;
  const s = server.store.getSettings();
  if (s.counterRole !== 'secondary' || !s.primaryUrl || !s.pairedCounterToken) return;
  const dest = server.store.filePath(savedName);
  if (!dest) throw new Error('Invalid file path');
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  const base = s.primaryUrl.replace(/\/+$/, '');
  const fileUrl = `${base}/files/${encodeURIComponent(savedName)}`;
  await downloadToFileStream(fileUrl, dest, {
    'x-counter-token': s.pairedCounterToken,
    'x-device-id': s.deviceId || '',
  });
  const ext = path.extname(savedName).toLowerCase();
  const kind = sniffFileHead(dest);
  if (!extMatchesType(ext, kind)) {
    try { fs.unlinkSync(dest); } catch {}
    throw new Error('Downloaded file failed magic-byte verification');
  }
}

async function forwardSecondaryOrderStatus(orderId, suffix, body = null) {
  if (!server) return;
  const s = server.store.getSettings();
  if (s.counterRole !== 'secondary' || !s.primaryUrl || !s.pairedCounterToken) return;
  const base = s.primaryUrl.replace(/\/+$/, '');
  const headers = {
    'x-counter-token': s.pairedCounterToken,
    'x-device-id': s.deviceId || '',
  };
  const init = { method: 'POST', headers, signal: AbortSignal.timeout(3000) };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  try {
    const res = await fetch(`${base}/api/orders/${encodeURIComponent(orderId)}/${suffix}`, init);
    if (res.status === 401 && server.counters) {
      server.counters.recordPrimaryHeartbeatMiss(Date.now(), { revoked: true });
      emitCountersHealth();
    }
  } catch (err) {
    log('[secondary] forward status failed:', suffix, err?.message || err);
  }
}

async function askPrimaryClaim(orderId, { approveFirst = false } = {}) {
  const s = server.store.getSettings();
  if (server.counters?.revoked) {
    return { ok: false, revoked: true, reason: 'Counter access was revoked by primary PC.' };
  }
  if (!s.primaryUrl || !s.pairedCounterToken || server.counters?.primaryOffline) {
    return { ok: false, primaryOffline: true, canTakeOver: true, reason: 'Primary offline: Take over required before printing.' };
  }
  const base = s.primaryUrl.replace(/\/+$/, '');
  try {
    const res = await fetch(`${base}/api/orders/${encodeURIComponent(orderId)}/claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-counter-token': s.pairedCounterToken,
        'x-device-id': s.deviceId || '',
      },
      body: JSON.stringify({
        deviceId: s.deviceId || '',
        counterId: s.pairedCounterId || '',
        startPrint: true,
        approve: !!approveFirst,
      }),
      signal: AbortSignal.timeout(2500),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) {
      server.counters.recordPrimaryHeartbeatMiss(Date.now(), { revoked: true });
      emitCountersHealth();
      return { ok: false, revoked: true, reason: body?.error || 'Device revoked or unauthorized' };
    }
    if (res.status === 409) {
      emitOrdersChanged();
      return {
        ok: false,
        conflict: true,
        lockedBy: body?.lockedBy || '',
        reason: body?.error || 'Already claimed by another device',
      };
    }
    if (!res.ok || !body?.ok) {
      server.counters.recordPrimaryHeartbeatMiss(Date.now());
      emitCountersHealth();
      return { ok: false, primaryOffline: true, canTakeOver: true, reason: 'Primary offline: Take over required before printing.' };
    }
    server.counters.recordPrimaryHeartbeatSuccess();
    emitCountersHealth();
    return { ok: true, lockedBy: body.lockedBy || s.deviceId || '' };
  } catch {
    server.counters.recordPrimaryHeartbeatMiss(Date.now());
    emitCountersHealth();
    return { ok: false, primaryOffline: true, canTakeOver: true, reason: 'Primary offline: Take over required before printing.' };
  }
}

function initLicenseManager() {
  licenseManager = createLicenseManager({
    dataRoot,
    safeStorage,
    selftest: AUDIT_SCREENS,
    ...(AUDIT_SCREENS ? { registry: { read: () => ({ firstBootAt: 0, lastSeen: 0, revoked: false }), write: () => {} } } : {}),
    getAccessToken: () => (cloudClient ? cloudClient.getAccessToken() : ''),
    getPhone: () => server?.store.getSettings().phone || desktopSettings.ownerWhatsapp || '',
    onChange: (status) => {
      if (win && !win.isDestroyed()) win.webContents.send('license:changed', status);
    },
    logger: { log, error: (...a) => log('[license]', ...a) },
  });
  return licenseManager;
}

async function startServer() {
  try {
    server = new PrintServer({
      dataDir: path.join(dataRoot, 'data'),
      publicDir: path.join(app.getAppPath(), 'public'),
      isAllowed: () => (licenseManager ? licenseManager.isAllowed() : true),
      getLicenseStatus: () => (licenseManager ? licenseManager.getStatus() : null),
      onOrdersChanged: (recovered = []) => {
        if (Array.isArray(recovered) && cloudClient) {
          for (const o of recovered) {
            if (o && o.source === 'cloud') cloudClient.enqueueOrderStatus(o);
          }
        }
        emitOrdersChanged();
      },
      logger: { log, error: (...a) => log('[server]', ...a) },
    });
    serverPort = await server.start();
    const recovered = server.store.recoverInterruptedOrders();
    crashRecoveredCount = recovered.length;
    if (crashRecoveredCount > 0) {
      log('[recovery] moved', crashRecoveredCount, 'interrupted Approved order(s) to PrintFailed / needs_review');
    }
    const queueDir = path.join(dataRoot, 'print-queue');
    sweepPrintQueue(queueDir, LIMITS.FILE_TTL_AFTER_PRINT_MS, activePrintQueueNames());
    setInterval(() => sweepPrintQueue(queueDir, LIMITS.FILE_TTL_AFTER_PRINT_MS, activePrintQueueNames()), 10 * 60 * 1000).unref?.();
    log('[server] started on port', serverPort, 'base', server.baseUrl());

    try {
      cloudClient = new CloudClient({
        dataRoot,
        store: server.store,
        safeStorage,
        openExternal: (url) => shell.openExternal(url),
        getPrinters: async () => {
          if (!win || win.isDestroyed()) return [];
          const list = await win.webContents.getPrintersAsync();
          return list.map((p) => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault }));
        },
        getSelectedPrinter: () => desktopSettings.printer,
        getLanUrl: () => (server ? `${server.baseUrl()}/?shop=${encodeURIComponent(server.store.getSettings().shopId)}` : ''),
        getCounterRegistry: () => (server ? server.counters : null),
        getPrinterRuntime: () => (server?.counters?._selfRuntime || null),
        onStatusChange: (status) => {
          if (win && !win.isDestroyed()) win.webContents.send('cloud:status', status);
        },
        onOrdersChanged: () => {
          emitOrdersChanged();
        },
        logger: { log, error: (...a) => log('[cloud]', ...a) },
      });
      for (const o of recovered) {
        if (o.source === 'cloud') cloudClient.enqueueOrderStatus(o);
      }
      if (!AUDIT_SCREENS) {
        cloudClient.init().catch((err) => log('[cloud] init failed:', err));
      }
    } catch (cloudErr) {
      log('[cloud] setup failed:', cloudErr);
    }
    if (!AUDIT_SCREENS) {
      startSecondaryHeartbeatLoop();
    }
  } catch (err) {
    serverError = err.message;
    log('[server] failed to start:', err);
  }
}

function setupTrayAutoStart() {
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: desktopSettings.autoStart !== false, args: ['--hidden'] });
    }
  } catch (err) {
    log('[autostart]', err);
  }
}

function applyUpdateChannel() {
  if (!autoUpdaterRef) return;
  const isBeta = desktopSettings.updateChannel === 'beta';
  autoUpdaterRef.channel = isBeta ? 'beta' : 'latest';
  autoUpdaterRef.allowPrerelease = isBeta;
  autoUpdaterRef.allowDowngrade = false;
}

function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const [core, ...preParts] = clean.split('-');
  const nums = core.split('.').map((n) => parseInt(n, 10) || 0);
  return {
    major: nums[0] || 0,
    minor: nums[1] || 0,
    patch: nums[2] || 0,
    pre: preParts.join('-'),
  };
}

function isNewerVersion(nextVer, curVer) {
  const a = parseSemver(nextVer);
  const b = parseSemver(curVer);
  for (const k of ['major', 'minor', 'patch']) {
    if (a[k] !== b[k]) return a[k] > b[k];
  }
  if (!a.pre && b.pre) return true;
  if (a.pre && !b.pre) return false;
  if (a.pre && b.pre && a.pre !== b.pre) return a.pre > b.pre;
  return false;
}

function sendUpdateEvent(channel, payload) {
  if (win && !win.isDestroyed()) {
    if (payload === undefined) win.webContents.send(channel);
    else win.webContents.send(channel, payload);
  }
}

function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdaterRef = autoUpdater;
    autoUpdater.autoDownload = true;
    applyUpdateChannel();
    autoUpdater.on('checking-for-update', () => {
      log('[update] checking for update...');
      sendUpdateEvent('update:checking');
    });
    autoUpdater.on('update-available', (info = {}) => {
      log('[update] available', info.version);
      sendUpdateEvent('update:available', {
        version: info.version || '',
        releaseDate: info.releaseDate || '',
        releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      });
    });
    autoUpdater.on('download-progress', (p = {}) => {
      sendUpdateEvent('update:progress', {
        percent: Math.round(p.percent || 0),
        transferred: p.transferred || 0,
        total: p.total || 0,
      });
    });
    autoUpdater.on('update-not-available', () => {
      log('[update] up to date', app.getVersion());
      sendUpdateEvent('update:none', { version: app.getVersion() });
    });
    autoUpdater.on('update-downloaded', (info = {}) => {
      updateReady = info;
      log('[update] downloaded', info.version);
      sendUpdateEvent('update:ready', info.version);
      sendUpdateEvent('update:ready-meta', {
        version: info.version || '',
        releaseNotes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      });
    });
    autoUpdater.on('error', (err) => {
      const msg = err?.message || String(err || 'Update error');
      log('[update]', msg);
      sendUpdateEvent('update:error', { message: msg });
    });
    const check = () => {
      applyUpdateChannel();
      return autoUpdater.checkForUpdates().catch((e) => log('[update]', e.message));
    };
    setTimeout(check, 20 * 1000);
    setInterval(check, 4 * 60 * 60 * 1000);
  } catch (err) {
    log('[update] disabled:', err.message);
  }
}

async function qrSvgDataUrl(text, opts = {}) {
  return qrToSvgDataUrl(text, opts);
}

function resolveUpiInputs(payload = {}) {
  const s = server ? server.store.getSettings() : {};
  const rawId = payload && payload.upiId !== undefined ? payload.upiId : s.upiId;
  const rawName = payload && payload.shopName !== undefined ? payload.shopName : s.shopName;
  const upiId = String(rawId || '').trim();
  const shopName = String(rawName || '').trim() || 'Print Shop';
  return { upiId, shopName, valid: !!(upiId && isValidUpiId(upiId)) };
}

function upiPayUri(upiId, shopName) {
  const params = new URLSearchParams({ pa: upiId, pn: shopName || 'Print Shop', cu: 'INR' });
  return 'upi://pay?' + params.toString();
}

function currentQrUrl() {
  if (!server) return '';
  const s = server.store.getSettings();
  const branchId = cloudClient ? cloudClient.getBranchId() : '';
  const qrMode = server.store.getQrMode(branchId);
  if ((qrMode === 'cloud' || qrMode === 'both') && branchId) {
    return `${SITE_URL}/s/${encodeURIComponent(branchId)}`;
  }
  return `${server.baseUrl()}/?shop=${encodeURIComponent(s.shopId)}`;
}

async function posterData() {
  const s = server.store.getSettings();
  const shopUrl = currentQrUrl();
  const qrStyle = QR_STYLES.includes(s.qrStyle) ? s.qrStyle : 'rounded';
  const qrEye = QR_EYES.includes(s.qrEye) ? s.qrEye : 'rounded';
  const qrBadge = String(s.qrBadge || '').trim().slice(0, 6);
  const shopQr = await qrSvgDataUrl(shopUrl, { style: qrStyle, eye: qrEye, badge: qrBadge });
  const cleanUpi = String(s.upiId || '').trim();
  let upiQr = '';
  if (cleanUpi && isValidUpiId(cleanUpi) && s.posterShowUpi !== false) {
    upiQr = await qrSvgDataUrl(upiPayUri(cleanUpi, s.shopName), { style: qrStyle, eye: qrEye });
  }
  const html = buildPosterHtml({
    shopName: s.shopName,
    shopQr,
    upiQr,
    upiId: upiQr ? cleanUpi : '',
    bw: s.bwRate,
    colour: s.colourRate,
    lang: s.posterLang,
    template: s.posterTemplate,
    color: s.posterColor,
    title: s.posterTitle,
    subtitle: s.posterSubtitle,
    showRates: s.posterShowRates !== false,
    showBrand: s.posterShowBrand !== false,
    size: s.posterSize,
  });
  return { html, shopUrl, size: s.posterSize || 'A4' };
}

// Marketing kit creatives (status/standee/exam/UPI) built from the same shop
// settings + shop QR as the poster, via electron/marketing.js templates.
async function marketingData(payload = {}) {
  const s = server.store.getSettings();
  const shopUrl = currentQrUrl();
  const qrStyle = QR_STYLES.includes(s.qrStyle) ? s.qrStyle : 'rounded';
  const qrEye = QR_EYES.includes(s.qrEye) ? s.qrEye : 'rounded';
  const qrBadge = String(s.qrBadge || '').trim().slice(0, 6);
  const qrDataUrl = await qrSvgDataUrl(shopUrl, { style: qrStyle, eye: qrEye, badge: qrBadge });
  const spec = getMarketingTemplateSpec(payload.template || 'status-rates');
  const lang = ['en', 'hi', 'te', 'bilingual'].includes(String(payload.lang || '').toLowerCase())
    ? String(payload.lang).toLowerCase()
    : (s.posterLang === 'bilingual' ? 'bilingual' : (['en', 'hi', 'te'].includes(s.posterLang) ? s.posterLang : 'en'));
  const html = buildMarketingHtml({
    template: spec.id,
    lang,
    shopName: s.shopName,
    bwRate: s.bwRate,
    colourRate: s.colourRate,
    upiId: s.upiId || '',
    phone: s.shopWhatsapp || '',
    qrDataUrl,
  });
  return { html, spec, lang };
}

// Dual-QR counter sheet: one poster with the Wi-Fi QR and the Cloud QR side by side.
async function dualPosterData() {
  if (!server) return null;
  const s = server.store.getSettings();
  const branchId = cloudClient ? cloudClient.getBranchId() : '';
  const lanUrl = `${server.baseUrl()}/?shop=${encodeURIComponent(s.shopId)}`;
  const cloudUrl = branchId ? `${SITE_URL}/s/${encodeURIComponent(branchId)}` : '';
  const qrStyle = QR_STYLES.includes(s.qrStyle) ? s.qrStyle : 'rounded';
  const qrEye = QR_EYES.includes(s.qrEye) ? s.qrEye : 'rounded';
  const qrBadge = String(s.qrBadge || '').trim().slice(0, 6);
  const lanQr = await qrSvgDataUrl(lanUrl, { style: qrStyle, eye: qrEye, badge: qrBadge });
  const cloudQr = cloudUrl ? await qrSvgDataUrl(cloudUrl, { style: qrStyle, eye: qrEye, badge: qrBadge }) : '';
  const html = buildDualQrSheetHtml({
    shopName: s.shopName,
    lanUrl,
    cloudUrl,
    lanQr,
    cloudQr,
    bw: s.bwRate,
    colour: s.colourRate,
    lang: s.posterLang,
    color: s.posterColor,
    showRates: s.posterShowRates !== false,
    showBrand: s.posterShowBrand !== false,
    size: s.posterSize,
  });
  return { html, size: s.posterSize || 'A4' };
}

// ---------------- IPC ----------------

function settingsPayload() {
  const shop = server ? server.store.getSettings() : {};
  const cloudStatus = cloudClient
    ? cloudClient.getStatus()
    : {
        signedIn: false,
        email: '',
        userId: '',
        shopId: '',
        shopName: '',
        branchId: '',
        branchName: '',
        qrMode: 'lan',
        qrUrl: currentQrUrl(),
        lanUrl: server ? `${server.baseUrl()}/?shop=${encodeURIComponent(server.store.getSettings().shopId)}` : '',
        cloudUrl: '',
        siteUrl: SITE_URL,
        online: false,
        realtimeState: 'DISCONNECTED',
        lastSyncAt: '',
        lastError: '',
        pendingOutboxCount: 0,
        encryptedStorage: false,
        subscription: null,
      };
  const licStatus = licenseManager ? licenseManager.getStatus() : null;
  return {
    shopName: shop.shopName || 'My Print Shop',
    phone: shop.phone || desktopSettings.ownerWhatsapp || '',
    bw: shop.bwRate ?? 2,
    colour: shop.colourRate ?? 10,
    idRate: shop.idRate ?? 0,
    photoRate: shop.photoRate ?? 0,
    finishBinding: shop.finishBinding ?? 0,
    finishLamination: shop.finishLamination ?? 0,
    finishStaple: shop.finishStaple ?? 0,
    finishPhotoPaper: shop.finishPhotoPaper ?? 0,
    tierAfter: shop.tierAfter ?? 0,
    tierBwRate: shop.tierBwRate ?? 0,
    tierColourRate: shop.tierColourRate ?? 0,
    upiId: shop.upiId || '',
    theme: shop.theme || 'violet',
    darkMode: shop.darkMode !== false,
    language: shop.language || 'en',
    printer: desktopSettings.printer || '',
    printerBw: desktopSettings.printerBw || '',
    printerColour: desktopSettings.printerColour || '',
    sound: desktopSettings.sound !== false,
    voiceAlert: !!desktopSettings.voiceAlert,
    rushMode: !!desktopSettings.rushMode,
    autoStart: desktopSettings.autoStart !== false,
    updateChannel: desktopSettings.updateChannel === 'beta' ? 'beta' : 'latest',
    ownerWhatsapp: desktopSettings.ownerWhatsapp || '',
    setupDone: !!desktopSettings.setupDone,
    serverUrl: serverPort ? `http://127.0.0.1:${serverPort}` : '',
    baseUrl: server ? server.baseUrl() : '',
    version: app.getVersion(),
    serverError,
    pin: server ? server.store.pinStatus() : { enabled: false, type: 'pin' },
    trial: licStatus || (server ? server.store.trialStatus() : { active: true, daysLeft: 30 }),
    license: licStatus,
    posterLang: shop.posterLang || 'hi',
    posterTemplate: shop.posterTemplate || 'standee',
    posterColor: shop.posterColor || '#4F46E5',
    posterTitle: shop.posterTitle || '',
    posterSubtitle: shop.posterSubtitle || '',
    posterShowRates: shop.posterShowRates !== false,
    posterShowUpi: shop.posterShowUpi !== false,
    posterShowBrand: shop.posterShowBrand !== false,
    posterSize: shop.posterSize || 'A4',
    qrStyle: shop.qrStyle || 'rounded',
    qrEye: shop.qrEye || 'rounded',
    qrBadge: shop.qrBadge || '',
    qrMode: server ? server.store.getQrMode(cloudStatus.branchId) : 'lan',
    qrUrl: currentQrUrl(),
    displayCounterLabel: shop.displayCounterLabel || 'Main Counter',
    counterName: shop.counterName || 'Counter 1',
    bwPrinterLabel: shop.bwPrinterLabel || '',
    colourPrinterLabel: shop.colourPrinterLabel || '',
    ...(server ? (() => {
      const safe = server.store.getSafeSettings();
      return {
        counterRole: safe.counterRole || 'primary',
        primaryUrl: safe.primaryUrl || '',
        deviceId: safe.deviceId || '',
        pairedCounterId: safe.pairedCounterId || '',
        hasPairedToken: !!safe.hasPairedToken,
        pairedCounters: safe.pairedCounters || [],
        manualTakeover: !!safe.manualTakeover,
        counterHealth: buildCountersHealthPayload(),
      };
    })() : {}),
    crashRecoveredCount,
    cloud: cloudStatus,
    siteUrl: SITE_URL,
  };
}

function requirePinUnlocked() {
  if (server && server.store.pinStatus().enabled && !adminUnlocked) {
    throw new Error('PIN required');
  }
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

// ---------------- order image preview / edit (owner counter) ----------------
const ORDER_IMAGE_KINDS = Object.freeze({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', bmp: 'image/bmp', gif: 'image/gif' });
const ORDER_PREVIEW_MAX_BYTES = 20 * 1024 * 1024;
const ORDER_EDIT_MAX_BYTES = 50 * 1024 * 1024;

function orderImageMime(order, item) {
  const raw = String((item && item.mime) || (order && order.mime) || '').toLowerCase();
  if (raw.startsWith('image/')) return raw === 'image/jpg' ? 'image/jpeg' : raw;
  return ORDER_IMAGE_KINDS[raw] || '';
}

function sniffImageMime(buf) {
  if (!buf || buf.length < 12) return '';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';
  if (buf.subarray(0, 6).toString('latin1') === 'GIF87a' || buf.subarray(0, 6).toString('latin1') === 'GIF89a') return 'image/gif';
  return '';
}

function imageDimensions(buf, mime) {
  try {
    const size = nativeImage.createFromBuffer(buf).getSize();
    if (size && size.width > 0 && size.height > 0) return size;
  } catch {
    /* fall through to a manual header read */
  }
  if (mime === 'image/gif' && buf.length >= 10) return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  if (mime === 'image/bmp' && buf.length >= 26) {
    return { width: Math.abs(buf.readInt32LE(18)), height: Math.abs(buf.readInt32LE(22)) };
  }
  return { width: 0, height: 0 };
}

function orderItemForImage(order, itemIndex) {
  const idx = Math.max(0, parseInt(itemIndex, 10) || 0);
  const item = Array.isArray(order.items) && order.items[idx] ? order.items[idx] : order;
  const saved = (item && item.saved) || order.saved;
  return { idx, item, saved };
}

function registerIpc() {
  ipcMain.handle('settings:get', () => settingsPayload());

  ipcMain.handle('settings:save', (_e, patch = {}) => {
    const keys = Object.keys(patch).filter((k) => patch[k] !== undefined);
    const onlyQuickUi =
      keys.length > 0 && keys.every((k) => k === 'sound' || k === 'language' || k === 'voiceAlert' || k === 'rushMode');
    if (!onlyQuickUi && server && server.store.pinStatus().enabled && !adminUnlocked) {
      throw new Error('PIN required');
    }
    if (patch.upiId !== undefined) {
      const v = String(patch.upiId || '').trim();
      if (v && !isValidUpiId(v)) throw new Error('UPI ID galat hai (example: name@okaxis)');
    }
    const shopPatch = {};
    if (patch.shopName !== undefined) shopPatch.shopName = patch.shopName;
    if (patch.phone !== undefined) {
      shopPatch.phone = String(patch.phone || '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 24);
    }
    if (patch.bw !== undefined) shopPatch.bwRate = patch.bw;
    if (patch.colour !== undefined) shopPatch.colourRate = patch.colour;
    if (patch.idRate !== undefined) shopPatch.idRate = patch.idRate;
    if (patch.photoRate !== undefined) shopPatch.photoRate = patch.photoRate;
    for (const key of ['finishBinding', 'finishLamination', 'finishStaple', 'finishPhotoPaper', 'tierAfter', 'tierBwRate', 'tierColourRate']) {
      if (patch[key] !== undefined) shopPatch[key] = patch[key];
    }
    if (patch.upiId !== undefined) shopPatch.upiId = patch.upiId;
    if (patch.posterLang !== undefined) shopPatch.posterLang = patch.posterLang;
    if (patch.posterTemplate !== undefined) shopPatch.posterTemplate = patch.posterTemplate;
    if (patch.posterColor !== undefined) shopPatch.posterColor = patch.posterColor;
    if (patch.posterTitle !== undefined) shopPatch.posterTitle = patch.posterTitle;
    if (patch.posterSubtitle !== undefined) shopPatch.posterSubtitle = patch.posterSubtitle;
    if (patch.posterSize !== undefined) shopPatch.posterSize = patch.posterSize;
    if (patch.posterShowRates !== undefined) shopPatch.posterShowRates = !!patch.posterShowRates;
    if (patch.posterShowUpi !== undefined) shopPatch.posterShowUpi = !!patch.posterShowUpi;
    if (patch.posterShowBrand !== undefined) shopPatch.posterShowBrand = !!patch.posterShowBrand;
    if (patch.qrStyle !== undefined) shopPatch.qrStyle = patch.qrStyle;
    if (patch.qrEye !== undefined) shopPatch.qrEye = patch.qrEye;
    if (patch.qrBadge !== undefined) shopPatch.qrBadge = patch.qrBadge;
    if (patch.shopWhatsapp !== undefined) shopPatch.shopWhatsapp = patch.shopWhatsapp;
    if (patch.displayBanner !== undefined) shopPatch.displayBanner = patch.displayBanner;
    if (patch.displayChime !== undefined) shopPatch.displayChime = !!patch.displayChime;
    if (patch.displayFontScale !== undefined) shopPatch.displayFontScale = patch.displayFontScale;
    if (patch.displayShowUpi !== undefined) shopPatch.displayShowUpi = !!patch.displayShowUpi;
    if (patch.displayCounterLabel !== undefined) shopPatch.displayCounterLabel = patch.displayCounterLabel;
    if (patch.counterName !== undefined) shopPatch.counterName = patch.counterName;
    if (patch.bwPrinterLabel !== undefined) shopPatch.bwPrinterLabel = patch.bwPrinterLabel;
    if (patch.colourPrinterLabel !== undefined) shopPatch.colourPrinterLabel = patch.colourPrinterLabel;
    if (patch.staffPermissions !== undefined) shopPatch.staffPermissions = patch.staffPermissions;
    if (patch.theme !== undefined) shopPatch.theme = patch.theme;
    if (patch.darkMode !== undefined) shopPatch.darkMode = patch.darkMode;
    if (patch.language !== undefined) shopPatch.language = patch.language;
    if (server && Object.keys(shopPatch).length) {
      server.store.updateSettings(shopPatch);
      if (shopPatch.phone !== undefined && server.store.settings.phone !== shopPatch.phone) {
        server.store.settings.phone = shopPatch.phone;
        server.store._flushSettings();
      }
      const cloudSyncedKeys = ['shopName', 'bwRate', 'colourRate', 'upiId', 'theme', 'darkMode'];
      if (cloudClient && cloudClient.getBranchId() && cloudSyncedKeys.some((k) => shopPatch[k] !== undefined)) {
        cloudClient.enqueueSettingsSync(server.store.getSettings());
      }
      if (cloudClient && cloudClient.getBranchId() && (shopPatch.counterName !== undefined || shopPatch.bwPrinterLabel !== undefined || shopPatch.colourPrinterLabel !== undefined)) {
        cloudClient.syncCounterHeartbeats().catch(() => {});
      }
    }
    const localPatch = {};
    for (const key of ['printer', 'printerBw', 'printerColour']) {
      if (patch[key] !== undefined) localPatch[key] = String(patch[key] || '').trim().slice(0, 200);
    }
    for (const key of ['sound', 'voiceAlert', 'rushMode', 'autoStart', 'setupDone']) {
      if (patch[key] !== undefined) localPatch[key] = !!patch[key];
    }
    if (patch.updateChannel !== undefined) {
      localPatch.updateChannel = patch.updateChannel === 'beta' ? 'beta' : 'latest';
    }
    if (patch.ownerWhatsapp !== undefined) {
      localPatch.ownerWhatsapp = String(patch.ownerWhatsapp || '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 24);
    }
    if (Object.keys(localPatch).length) {
      saveDesktopSettings(localPatch);
      if (localPatch.autoStart !== undefined) setupTrayAutoStart();
      if (localPatch.updateChannel !== undefined) applyUpdateChannel();
      if (
        (localPatch.printer !== undefined || localPatch.printerBw !== undefined || localPatch.printerColour !== undefined) &&
        cloudClient &&
        cloudClient.getBranchId()
      ) {
        cloudClient.syncPrinters().catch(() => {});
      }
    }
    return settingsPayload();
  });

  ipcMain.handle('printers:list', async () => {
    try {
      const list = await win.webContents.getPrintersAsync();
      const classified = list.map((p) => classifyPrinterStatus(p));
      if (server && server.counters) {
        const bwName = desktopSettings.printerBw || desktopSettings.printer || (classified.find((p) => p.isDefault) || classified[0] || {}).name || '';
        const colName = desktopSettings.printerColour || desktopSettings.printer || bwName;
        const bwMatch = classified.find((p) => p.name === bwName);
        const colMatch = classified.find((p) => p.name === colName);
        server.counters.updateSelfRuntime({
          bwPrinterName: bwName,
          colourPrinterName: colName,
          bwReady: !bwMatch || bwMatch.tone !== 'bad',
          colourReady: !colMatch || colMatch.tone !== 'bad',
        });
        if (cloudClient && cloudClient.getBranchId()) {
          cloudClient.syncCounterHeartbeats().catch(() => {});
        }
      }
      return classified;
    } catch (err) {
      log('[printers]', err);
      return [];
    }
  });

  ipcMain.handle('counters:list', () => (server && server.counters ? server.counters.listCounters() : []));
  ipcMain.handle('counters:pairCode', () => {
    requirePinUnlocked();
    return apiFetch('/api/counters/pair-code', { method: 'POST' });
  });
  ipcMain.handle('counters:pairJoin', async (_e, payload = {}) => {
    requirePinUnlocked();
    if (!server) return { ok: false, error: 'Server is not running' };
    const cleanUrl = String(payload.primaryUrl || '').trim().replace(/\/+$/, '');
    const code = String(payload.code || '').trim();
    const counterName = String(payload.counterName || '').trim();
    if (!/^https?:\/\/[^/\s]+/i.test(cleanUrl)) {
      return { ok: false, error: 'Valid primary counter URL required (e.g. http://192.168.1.10:4180)' };
    }
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, error: '6-digit pairing code required' };
    }
    const s = server.store.getSettings();
    const rt = server.counters?._selfRuntime || {};
    try {
      const res = await fetch(`${cleanUrl}/api/counters/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          deviceId: s.deviceId,
          counterName: counterName || s.counterName || 'Counter 2',
          bwPrinterName: s.bwPrinterLabel || rt.bwPrinterName || desktopSettings.printerBw || desktopSettings.printer || '',
          colourPrinterName: s.colourPrinterLabel || rt.colourPrinterName || desktopSettings.printerColour || '',
        }),
        signal: AbortSignal.timeout(5000),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.ok || !body.counterToken) {
        return { ok: false, error: body?.error || `Pairing failed (${res.status})` };
      }
      server.store.setSecondaryPairing({
        primaryUrl: cleanUrl,
        pairedCounterId: body.counterId,
        pairedCounterToken: body.counterToken,
        counterName: body.counterName || counterName,
        manualTakeover: false,
      });
      server.counters.recordPrimaryHeartbeatSuccess();
      startSecondaryHeartbeatLoop();
      runSecondaryHeartbeatTick().catch(() => {});
      cloudClient?.syncCounterHeartbeats?.().catch(() => {});
      emitCountersHealth();
      return { ok: true, ...body, health: buildCountersHealthPayload() };
    } catch (err) {
      return { ok: false, error: err?.message || 'Could not reach primary counter' };
    }
  });
  ipcMain.handle('counters:paired', () => apiFetch('/api/counters/paired'));
  ipcMain.handle('counters:revoke', async (_e, payload = {}) => {
    requirePinUnlocked();
    const deviceId = typeof payload === 'string' ? payload : payload?.deviceId;
    const res = await apiFetch('/api/counters/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: String(deviceId || '') }),
    });
    cloudClient?.syncCounterHeartbeats?.().catch(() => {});
    emitCountersHealth();
    return res;
  });
  ipcMain.handle('counters:unpair', async () => {
    requirePinUnlocked();
    const res = await apiFetch('/api/counters/unpair', { method: 'POST' });
    stopSecondaryHeartbeatLoop();
    if (server?.counters) server.counters.recordPrimaryHeartbeatSuccess();
    cloudClient?.syncCounterHeartbeats?.().catch(() => {});
    emitCountersHealth();
    return { ...res, health: buildCountersHealthPayload() };
  });
  ipcMain.handle('counters:health', () => buildCountersHealthPayload());
  ipcMain.handle('counters:takeover', async () => {
    const res = await apiFetch('/api/counters/takeover', { method: 'POST' });
    emitCountersHealth();
    return { ...res, health: buildCountersHealthPayload() };
  });

  ipcMain.handle('notify', (_e, { title, body } = {}) => {
    try {
      if (Notification.isSupported()) {
        new Notification({
          title: String(title || 'PrintSmart Arena'),
          body: String(body || ''),
          icon: trayIconPath(),
        }).show();
      }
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
    if (!server) return { dataUrl: '', url: '', qrMode: 'lan' };
    const url = currentQrUrl();
    const dataUrl = await QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'H' });
    const qrMode = server.store.getQrMode(cloudClient?.getBranchId() || '');
    return { dataUrl, url, qrMode };
  });

  ipcMain.handle('app:open-customer', () => {
    if (server) shell.openExternal(server.baseUrl());
  });

  ipcMain.handle('app:open-site', () => shell.openExternal('https://print.arenaai.in'));
  ipcMain.handle('app:open-arena', () => shell.openExternal('https://arenaai.in'));

  // ---- app lock (PIN or password) ----
  ipcMain.handle('pin:status', () => (server ? server.store.pinStatus() : { enabled: false, type: 'pin' }));
  ipcMain.handle('pin:unlock', (_e, secret) => {
    if (!server) return false;
    const now = Date.now();
    if (now < pinCooldownUntil) return false;
    const res = server.store.verifyRolePin(String(secret || ''));
    if (res && res.ok) {
      pinFailedAttempts = 0;
      pinCooldownUntil = 0;
      if (res.role === 'owner') {
        adminUnlocked = true;
        return { ok: true, role: 'owner', permissions: { khata: true, reports: true, settings: true, refunds: true } };
      }
      // Staff: counter access only. adminUnlocked stays false, so Settings/
      // history/reports saves stay owner-gated in the main process.
      adminUnlocked = false;
      return { ok: true, role: 'staff', permissions: res.permissions || {} };
    }
    pinFailedAttempts += 1;
    if (pinFailedAttempts >= 5) {
      pinCooldownUntil = now + 30 * 1000;
      pinFailedAttempts = 0;
    }
    return false;
  });
  ipcMain.handle('pin:set-staff', (_e, secret) => {
    if (!server) return { ok: false, reason: 'Server band hai' };
    if (!adminUnlocked) return { ok: false, reason: 'Pehle owner PIN se unlock karo' };
    const s = String(secret || '');
    if (!/^\d{4,8}$/.test(s)) return { ok: false, reason: 'Staff PIN 4-8 digits ka rakho' };
    server.store.setStaffPin(s);
    return { ok: true };
  });
  ipcMain.handle('pin:clear-staff', () => {
    if (!server) return { ok: false, reason: 'Server band hai' };
    if (!adminUnlocked) return { ok: false, reason: 'Pehle owner PIN se unlock karo' };
    server.store.clearStaffPin();
    return { ok: true };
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
    if (isPin && !/^\d{4,8}$/.test(s)) return { ok: false, reason: 'PIN 4–8 digits ka rakho' };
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
  ipcMain.handle('license:status', () => {
    const lic = licenseManager ? licenseManager.getStatus() : (server ? server.store.trialStatus() : null);
    return {
      ...(lic || {}),
      trial: lic,
      pin: server ? server.store.pinStatus() : { enabled: false, type: 'pin' },
    };
  });
  ipcMain.handle('license:activate', () =>
    licenseManager ? licenseManager.checkIn({ force: true }) : { ok: false, reason: 'License manager not ready' }
  );
  ipcMain.handle('license:apply-key', (_e, key) =>
    licenseManager ? licenseManager.applyKey(key) : { ok: false, reason: 'License manager not ready' }
  );
  ipcMain.handle('license:plans', () => PLAN_CATALOG);

  ipcMain.handle('orders:list', () => apiFetch('/api/orders'));
  ipcMain.handle('orders:act', async (_e, id, action, extra = {}) => {
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) throw new Error('Bad request');
    if (action === 'payment') {
      return apiFetch(`/api/orders/${orderId}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(extra || {}),
      });
    }
    const allowed = ['approve', 'reject', 'done', 'printed', 'failed', 'needs-review'];
    if (!allowed.includes(action)) throw new Error('Bad request');
    let updated = await apiFetch(`/api/orders/${orderId}/${action}`, {
      method: 'POST',
      ...(action === 'needs-review' && extra?.reason
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: extra.reason }) }
        : {}),
    });
    if (extra && typeof extra === 'object' && extra.paymentMethod && action !== 'reject' && action !== 'needs-review') {
      updated = await apiFetch(`/api/orders/${orderId}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: extra.paymentMethod,
          khataCustomerId: extra.khataCustomerId || '',
          khataCustomerName: extra.khataCustomerName || '',
          printerTarget: extra.printerTarget,
        }),
      });
    }
    const ord = server?.store.getOrder(orderId);
    if (ord && ord.source === 'cloud' && cloudClient) cloudClient.enqueueOrderStatus(ord);
    const s = server?.store.getSettings();
    if (s && s.counterRole === 'secondary' && !s.manualTakeover && ['printed', 'failed', 'needs-review'].includes(action)) {
      await forwardSecondaryOrderStatus(orderId, action, action === 'needs-review' && extra?.reason ? { reason: extra.reason } : null);
    }
    return updated;
  });
  ipcMain.handle('orders:assign', async (_e, id, counterId, itemIndex = null) => {
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) throw new Error('Bad request');
    const updated = await apiFetch(`/api/orders/${orderId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        counterId: String(counterId || ''),
        ...(itemIndex !== null && itemIndex !== undefined ? { itemIndex: Number(itemIndex) } : {}),
      }),
    });
    emitOrdersChanged();
    return updated;
  });

  ipcMain.handle('orders:refund', async (_e, id, amount) => {
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) throw new Error('Bad request');
    const updated = await apiFetch(`/api/orders/${orderId}/refund`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: Number(amount) || 0 }),
    });
    const ord = server?.store.getOrder(orderId);
    if (ord && ord.source === 'cloud' && cloudClient) cloudClient.enqueueOrderStatus(ord);
    return updated;
  });
  ipcMain.handle('orders:adjust', async (_e, id, patch = {}) => {
    if (!/^[a-f0-9]{16}$/.test(String(id))) throw new Error('Bad request');
    const updated = await apiFetch(`/api/orders/${id}/adjust`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch || {}),
    });
    const ord = server?.store.getOrder(String(id));
    if (ord && ord.source === 'cloud' && cloudClient) {
      const idx = Math.max(0, parseInt(patch?.itemIndex, 10) || 0);
      cloudClient.enqueueOrderAdjust(ord, idx);
    }
    return updated;
  });
  ipcMain.handle('orders:open', async (_e, id, itemIndex = 0) => {
    if (!server) return { ok: false, reason: 'Server band hai.' };
    const order = server.store.getOrder(String(id));
    if (!order || order.fileDeleted) return { ok: false, reason: 'File expire ya delete ho chuki hai.' };
    const idx = Math.max(0, parseInt(itemIndex, 10) || 0);
    const saved = Array.isArray(order.items) && order.items[idx] ? order.items[idx].saved : order.saved;
    const file = server.store.filePath(saved);
    if (!file || !fs.existsSync(file)) return { ok: false, reason: 'File server par nahi mili.' };
    const opened = await openFileForManualPrint(file);
    return opened ? { ok: true } : { ok: false, reason: 'File open nahi ho payi.' };
  });

  ipcMain.handle('orders:preview-image', (_e, id, itemIndex = 0) => {
    if (!server) return { ok: false, reason: 'Server band hai.' };
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) return { ok: false, reason: 'Bad request' };
    const order = server.store.getOrder(orderId);
    if (!order || order.fileDeleted) return { ok: false, reason: 'File expire ya delete ho chuki hai.' };
    const { item, saved } = orderItemForImage(order, itemIndex);
    const declared = orderImageMime(order, item);
    const file = server.store.filePath(saved);
    if (!file || !fs.existsSync(file)) return { ok: false, reason: 'File server par nahi mili.' };
    try {
      const stat = fs.statSync(file);
      if (stat.size > ORDER_PREVIEW_MAX_BYTES) return { ok: false, reason: 'File 20 MB se badi hai.' };
      const buf = fs.readFileSync(file);
      const mime = sniffImageMime(buf) || declared;
      if (!mime || !mime.startsWith('image/')) return { ok: false, reason: 'Yeh file image nahi hai.' };
      const dim = imageDimensions(buf, mime);
      return { ok: true, dataUrl: `data:${mime};base64,${buf.toString('base64')}`, mime, width: dim.width, height: dim.height };
    } catch (err) {
      log('[orders:preview-image]', err);
      return { ok: false, reason: 'Preview nahi ban paya.' };
    }
  });

  ipcMain.handle('orders:save-edited-image', (_e, id, itemIndex, dataUrl) => {
    if (!server) return { ok: false, reason: 'Server band hai.' };
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) return { ok: false, reason: 'Bad request' };
    const order = server.store.getOrder(orderId);
    if (!order || order.fileDeleted) return { ok: false, reason: 'File expire ya delete ho chuki hai.' };
    // Safety: never touch a file once the owner has approved (printing) or printed it.
    if (order.status !== 'Pending' || printingOrders.has(orderId)) {
      return { ok: false, reason: 'Is order ki image ab edit nahi ho sakti.' };
    }
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
    if (!match) return { ok: false, reason: 'Sirf PNG image accepted hai.' };
    const png = Buffer.from(match[1].replace(/\s+/g, ''), 'base64');
    if (png.length < 8 || png[0] !== 0x89 || png[1] !== 0x50 || png[2] !== 0x4e || png[3] !== 0x47) {
      return { ok: false, reason: 'PNG image galat hai.' };
    }
    if (png.length > ORDER_EDIT_MAX_BYTES) return { ok: false, reason: 'Edited image bahut badi hai.' };
    const { item, saved } = orderItemForImage(order, itemIndex);
    if (!saved) return { ok: false, reason: 'File server par nahi mili.' };
    const file = server.store.filePath(saved);
    if (!file || !fs.existsSync(file)) return { ok: false, reason: 'File server par nahi mili.' };
    const declared = orderImageMime(order, item);
    let fileIsImage = false;
    try {
      const head = Buffer.alloc(16);
      const fd = fs.openSync(file, 'r');
      try {
        fs.readSync(fd, head, 0, 16, 0);
      } finally {
        fs.closeSync(fd);
      }
      fileIsImage = !!(sniffImageMime(head) || (declared && declared.startsWith('image/')));
    } catch {
      fileIsImage = false;
    }
    if (!fileIsImage) return { ok: false, reason: 'Sirf image file edit ho sakti hai.' };

    // The print pipeline checks the extension against the real bytes, so keep
    // the edited file valid for its name: PNG stays PNG, JPEG is re-encoded,
    // anything else is stored under a .png name.
    const ext = path.extname(saved).toLowerCase();
    let outSaved = saved;
    let outBuf = png;
    if (ext === '.jpg' || ext === '.jpeg') {
      try {
        const img = nativeImage.createFromBuffer(png);
        if (!img.isEmpty()) {
          const jpeg = img.toJPEG(92);
          if (jpeg && jpeg.length) outBuf = jpeg;
        }
      } catch {
        /* keep PNG bytes and rename below */
      }
      if (outBuf === png) {
        outSaved = `${path.basename(saved, ext)}.png`;
      }
    } else if (ext !== '.png') {
      outSaved = `${path.basename(saved, ext)}.png`;
    }
    if (outSaved !== saved && fs.existsSync(server.store.filePath(outSaved) || '')) {
      outSaved = `${path.basename(saved, ext)}-edited-${Date.now()}.png`;
    }
    const outPath = server.store.filePath(outSaved);
    if (!outPath) return { ok: false, reason: 'Storage error' };

    // Keep the original next to the final file; store.deleteOrderFile removes it too.
    try {
      fs.copyFileSync(file, outPath + '.bak');
    } catch (err) {
      return { ok: false, reason: 'Backup nahi ban paya: ' + err.message };
    }
    const tmp = `${outPath}.tmp-${process.pid}-${Date.now()}`;
    try {
      const fd = fs.openSync(tmp, 'w', 0o600);
      try {
        fs.writeFileSync(fd, outBuf);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, outPath);
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch {}
      return { ok: false, reason: 'Save nahi hua: ' + err.message };
    }
    if (outSaved !== saved) {
      try { fs.unlinkSync(file); } catch {}
    }

    const nextMime = outSaved.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const patch = {};
    if (Array.isArray(order.items) && order.items.length) {
      patch.items = order.items.map((it) => {
        if (!it || (it.saved || saved) !== saved) return it;
        return { ...it, saved: outSaved, mime: nextMime, size: outBuf.length };
      });
      const bySaved = new Map();
      for (const it of patch.items) {
        if (it && it.saved) bySaved.set(it.saved, Number(it.size) || 0);
      }
      patch.size = [...bySaved.values()].reduce((a, b) => a + b, 0);
    } else {
      patch.size = outBuf.length;
    }
    if (order.saved === saved) {
      patch.saved = outSaved;
      patch.mime = nextMime;
    }
    server.store.updateOrder(orderId, patch);
    log(`[orders:edit] ${orderId} item ${itemIndex} saved ${outSaved} (${outBuf.length} bytes)`);
    return { ok: true, saved: outSaved, size: outBuf.length };
  });

  async function executePrintOrder(id, opts = {}) {
    const {
      allowPrinted = false,
      allowNeedsReview = false,
      approveFirst = false,
      printerName: overridePrinter = '',
      paymentMethod = '',
      khataCustomerId = '',
    } = opts && typeof opts === 'object' ? opts : {};
    const orderId = String(id || '');
    if (!/^[a-f0-9]{16}$/.test(orderId)) return { ok: false, reason: 'Order ID galat hai.' };
    if (licenseManager && !licenseManager.isAllowed()) {
      return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
    }
    if (printingOrders.has(orderId)) return { ok: false, reason: 'Yeh order abhi print ho raha hai.' };
    printingOrders.add(orderId);
    try {
      if (!server) return { ok: false, reason: 'Server band hai. App restart karo.' };
      let order = server.store.getOrder(orderId);
      if (!order) return { ok: false, reason: 'Order nahi mila.' };

      const isReprint = !!(allowPrinted && order.status === ORDER_STATUS.PRINTED);
      const isNeedsReviewRecovery = !!(allowNeedsReview && order.status === ORDER_STATUS.NEEDS_REVIEW);
      const allowedStatuses = allowPrinted
        ? [ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.PRINTED]
        : [ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED];
      if (approveFirst) allowedStatuses.push(ORDER_STATUS.PENDING);
      if (allowNeedsReview) allowedStatuses.push(ORDER_STATUS.NEEDS_REVIEW);
      if (!allowedStatuses.includes(order.status)) return { ok: false, reason: 'Order print ke liye ready nahi hai.' };
      if (order.fileDeleted) return { ok: false, reason: 'File expire ya delete ho chuki hai.' };

      const s = server.store.getSettings();
      const isSecondary = s.counterRole === 'secondary';
      const manualTakeover = !!(s.manualTakeover || server.counters?.manualTakeover);
      const selfDeviceId = s.deviceId || cloudClient?.getDeviceId?.() || 'desktop-local';
      const selfCounterId = isSecondary ? (s.pairedCounterId || selfDeviceId) : 'counter-1';

      // Claim-Before-Approve invariant: claim on cloud (when online) or Primary LAN
      // (when Secondary & internet down / LAN order) BEFORE transitioning to Approved.
      if (!isReprint && !isNeedsReviewRecovery) {
        let cloudLock = null;
        if (order.source === 'cloud' && order.cloudOrderId && cloudClient && cloudClient.getBranchId()) {
          cloudLock = await cloudClient.claimOrderLock(order.cloudOrderId);
          if (!cloudLock.ok) {
            cloudClient.syncNow?.().catch(() => {});
            emitOrdersChanged();
            return {
              ok: false,
              conflict: true,
              lockedBy: cloudLock.lockedBy || '',
              reason: cloudLock.error || 'Yeh order dusre counter par print ho raha hai. Thodi der me Retry dabao.',
            };
          }
        }

        const cloudUnavailable =
          order.source !== 'cloud' ||
          !cloudLock ||
          cloudLock.offline === true ||
          cloudLock.skipped === true;

        if (isSecondary && !manualTakeover && cloudUnavailable) {
          const lanClaim = await askPrimaryClaim(orderId, { approveFirst });
          if (!lanClaim.ok) {
            return lanClaim;
          }
        } else {
          const localClaim = server.store.claimOrder(orderId, {
            deviceId: selfDeviceId,
            counterId: selfCounterId,
            startPrint: false,
          });
          if (!localClaim.ok) {
            return {
              ok: false,
              conflict: !!localClaim.conflict,
              lockedBy: localClaim.lockedBy || '',
              reason: localClaim.error || 'Yeh order dusre counter par print ho raha hai.',
            };
          }
          order = server.store.getOrder(orderId);
        }
      }

      const printers = await win.webContents.getPrintersAsync();
      let printerName = pickPrinterForOrder(order, desktopSettings, overridePrinter);
      if (printerName && !printers.some((p) => p.name === printerName)) {
        return { ok: false, needsPrinter: true, reason: `Printer "${printerName}" nahi mila. Settings me printer dobara chuno.` };
      }
      if (!printerName) {
        const def = printers.find((p) => p.isDefault) || printers[0];
        if (!def) return { ok: false, needsPrinter: true, reason: 'Windows me koi printer nahi mila.' };
        printerName = def.name;
      }

      // Transition to Approved ONLY after claim succeeded (never write Pending back on conflict).
      if (isNeedsReviewRecovery) {
        order = server.store.updateOrder(orderId, {
          status: ORDER_STATUS.APPROVED,
          needsReviewAt: '',
          needsReviewReason: '',
        }) || order;
        if (order && order.source === 'cloud' && cloudClient) {
          cloudClient.enqueueOrderStatus(order);
        }
      } else if (approveFirst && order.status === ORDER_STATUS.PENDING) {
        await apiFetch(`/api/orders/${orderId}/approve`, { method: 'POST' });
        order = server.store.getOrder(orderId);
        if (order && order.source === 'cloud' && cloudClient) {
          cloudClient.enqueueOrderStatus(order);
        }
      }

      const queueDir = path.join(dataRoot, 'print-queue');
      const shopToken = server.store.getSettings().shopToken;
      const items = Array.isArray(order.items) && order.items.length
        ? order.items
        : [{
            index: 0,
            saved: order.saved,
            file: order.file,
            copies: order.copies,
            colour: order.colour,
            pageRange: order.pageRange || '',
            duplex: !!order.duplex,
            pagesPerSheet: order.pagesPerSheet || 1,
            fitA4: order.fitA4 !== false,
            printed: false,
          }];

      const printStartIso = new Date().toISOString();
      order = server.store.updateOrder(orderId, {
        printStartedAt: printStartIso,
        lockedByDevice: selfDeviceId,
        lockedAt: printStartIso,
        claimedByCounterId: selfCounterId,
      }) || order;

      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        if (!isReprint && it.printed) continue;
        const itemPrinter = pickPrinterForOrder({ colour: it.colour }, desktopSettings, overridePrinter) || printerName;
        const printTo = printers.some((pr) => pr.name === itemPrinter) ? itemPrinter : printerName;
        const health = classifyPrinterStatus(printers.find((pr) => pr.name === printTo) || {});
        if (health.tone === 'bad') {
          if (i === 0) {
            server.store.updateOrder(orderId, { printStartedAt: '' });
          }
          return {
            ok: false,
            needsPrinter: true,
            reason: `Printer: ${health.label}. Problem theek karke Retry dabao.`,
          };
        }
        if (isSecondary && it.saved) {
          try {
            await ensureOrderFileCachedFromPrimary(it.saved);
          } catch (dlErr) {
            await apiFetch(`/api/orders/${orderId}/failed`, { method: 'POST' })
              .then(() => {
                const ord = server.store.getOrder(orderId);
                if (ord && ord.source === 'cloud' && cloudClient) cloudClient.enqueueOrderStatus(ord);
              })
              .catch((e) => log('[print:order] failed sync:', e));
            if (isSecondary && !manualTakeover) {
              await forwardSecondaryOrderStatus(orderId, 'failed');
            }
            return { ok: false, reason: 'Primary PC se file download nahi ho payi: ' + dlErr.message };
          }
        }
        const result = await enqueuePrint(() =>
          printOrderFile({
            serverUrl: `http://127.0.0.1:${serverPort}`,
            shopToken,
            order,
            item: it,
            printerName: printTo,
            queueDir,
          })
        );
        if (!result.ok) {
          await apiFetch(`/api/orders/${orderId}/failed`, { method: 'POST' })
            .then(() => {
              const ord = server.store.getOrder(orderId);
              if (ord && ord.source === 'cloud' && cloudClient) cloudClient.enqueueOrderStatus(ord);
            })
            .catch((e) => log('[print:order] failed sync:', e));
          if (isSecondary && !manualTakeover) {
            await forwardSecondaryOrderStatus(orderId, 'failed');
          }
          const fallbackPath = result.fallbackFile || path.join(queueDir, path.basename(it.saved || ''));
          const opened = fallbackPath && fs.existsSync(fallbackPath) ? await openFileForManualPrint(fallbackPath) : false;
          const label = items.length > 1 ? `(${it.file || `File ${i + 1}`}) ` : '';
          return { ok: false, reason: label + (result.reason || 'Print nahi hua.'), fallbackOpened: opened };
        }
        if (Array.isArray(order.items)) {
          await apiFetch(`/api/orders/${orderId}/item-printed`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ itemIndex: i }),
          })
            .then(() => {
              const ord = server.store.getOrder(orderId);
              if (ord && ord.source === 'cloud' && cloudClient) cloudClient.enqueueItemPrinted(ord, i);
            })
            .catch((e) => log('[print:order] item-printed sync:', e));
          if (isSecondary && !manualTakeover) {
            await forwardSecondaryOrderStatus(orderId, 'item-printed', { itemIndex: i });
          }
        }
      }

      try {
        await apiFetch(`/api/orders/${orderId}/printed`, { method: 'POST' });
        if (isSecondary && !manualTakeover) {
          await forwardSecondaryOrderStatus(orderId, 'printed');
        }
        if (isReprint) {
          await apiFetch(`/api/orders/${orderId}/reprint-record`, { method: 'POST' }).catch((e) =>
            log('[print:order] reprint record sync:', e)
          );
        }
        if (paymentMethod) {
          await apiFetch(`/api/orders/${orderId}/payment`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentMethod, khataCustomerId: khataCustomerId || '' }),
          }).catch((e) => log('[print:order] payment sync:', e));
        }
        const ord = server.store.getOrder(orderId);
        if (ord && ord.source === 'cloud' && cloudClient) {
          cloudClient.enqueueOrderStatus(ord);
          const storagePaths = Array.isArray(ord.items)
            ? ord.items.map((it) => it?.storagePath).filter(Boolean)
            : [];
          if (storagePaths.length) {
            cloudClient.deleteOrderStorageFiles(storagePaths).catch((e) => log('[cloud] storage cleanup:', e));
          }
        }
      } catch (syncErr) {
        log('[print:order] printed status sync failed:', syncErr);
        return { ok: true, warning: 'Print ho gaya, lekin status update sync nahi hua.' };
      }
      return { ok: true, printerName };
    } catch (err) {
      log('[print:order]', err);
      return { ok: false, reason: 'Print error: ' + err.message };
    } finally {
      printingOrders.delete(orderId);
    }
  }

  ipcMain.handle('print:order', (_e, id, opts = {}) => executePrintOrder(id, { ...(opts || {}), allowPrinted: false }));
  ipcMain.handle('orders:print', (_e, id, opts = {}) => executePrintOrder(id, { ...(opts || {}), allowPrinted: false }));
  ipcMain.handle('print:reprint', (_e, id, opts = {}) => executePrintOrder(id, { ...(opts || {}), allowPrinted: true }));

  ipcMain.handle('cloud:status', () => (cloudClient ? cloudClient.getStatus() : settingsPayload().cloud));
  ipcMain.handle('cloud:signup', async (_e, payload = {}) => {
    requirePinUnlocked();
    if (!cloudClient) return { ok: false, reason: 'Cloud client not ready.' };
    const res = await cloudClient.signUpEmail(payload.email, payload.password, payload.shopName);
    if (res?.ok && licenseManager && !AUDIT_SCREENS) licenseManager.checkIn({ force: true }).catch(() => {});
    return res;
  });
  ipcMain.handle('cloud:login', async (_e, payload = {}) => {
    requirePinUnlocked();
    if (!cloudClient) return { ok: false, reason: 'Cloud client not ready.' };
    const res = await cloudClient.signInEmail(payload.email, payload.password);
    if (res?.ok && licenseManager && !AUDIT_SCREENS) licenseManager.checkIn({ force: true }).catch(() => {});
    return res;
  });
  ipcMain.handle('cloud:login-google', async () => {
    requirePinUnlocked();
    if (!cloudClient) return { ok: false, reason: 'Cloud client not ready.' };
    const res = await cloudClient.signInGoogle();
    if (res?.ok && licenseManager && !AUDIT_SCREENS) licenseManager.checkIn({ force: true }).catch(() => {});
    return res;
  });
  ipcMain.handle('cloud:logout', () => {
    requirePinUnlocked();
    if (!cloudClient) return { ok: false, reason: 'Cloud client not ready.' };
    return cloudClient.signOut();
  });
  ipcMain.handle('cloud:sync-now', () => {
    if (!cloudClient) return { ok: false, reason: 'Cloud client not ready.' };
    return cloudClient.syncNow();
  });
  ipcMain.handle('cloud:qr-mode', (_e, payload) => {
    requirePinUnlocked();
    if (!cloudClient) throw new Error('Cloud client not ready.');
    const mode = typeof payload === 'string' ? payload : payload?.mode;
    const res = cloudClient.setQrMode(mode);
    return { ...res, qrUrl: currentQrUrl() };
  });

  ipcMain.handle('print:test', async (_e, requestedPrinter = '') => {
    try {
      const printers = await win.webContents.getPrintersAsync();
      let printerName = String(requestedPrinter || '').trim() || desktopSettings.printer;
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
      const { html, size } = await posterData();
      const dim = posterDimensionsPx(size);
      const scale = Math.min(1, 480 / dim.width);
      const png = await captureHtmlPage({
        html,
        filePath: path.join(dataRoot, 'poster-preview.html'),
        width: dim.width,
        height: dim.height,
        scale,
      });
      return {
        ok: true,
        dataUrl: 'data:image/png;base64,' + png.toString('base64'),
        html,
        width: dim.width,
        height: dim.height,
        size,
      };
    } catch (err) {
      log('[poster:preview]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:upi-qr', async (_e, payload = {}) => {
    try {
      const { upiId, shopName, valid } = resolveUpiInputs(payload);
      if (!valid) return { ok: false, dataUrl: '', upiId, reason: 'Valid UPI ID required (e.g. name@okaxis)' };
      const s = server ? server.store.getSettings() : {};
      const qrStyle = QR_STYLES.includes(payload.qrStyle || s.qrStyle) ? (payload.qrStyle || s.qrStyle) : 'rounded';
      const qrEye = QR_EYES.includes(payload.qrEye || s.qrEye) ? (payload.qrEye || s.qrEye) : 'rounded';
      const qrBadge = payload.qrBadge !== undefined ? String(payload.qrBadge || '').trim().slice(0, 6) : '';
      const dataUrl = await qrSvgDataUrl(upiPayUri(upiId, shopName), { style: qrStyle, eye: qrEye, badge: qrBadge });
      return { ok: true, dataUrl, upiId };
    } catch (err) {
      log('[poster:upi-qr]', err);
      return { ok: false, dataUrl: '', upiId: '', reason: err.message };
    }
  });

  ipcMain.handle('poster:export-upi-png', async (_e, payload = {}) => {
    try {
      const { upiId, shopName, valid } = resolveUpiInputs(payload);
      if (!valid) return { ok: false, reason: 'Valid UPI ID required (e.g. name@okaxis)' };
      const safeSlug = (upiId.split('@')[0] || 'upi').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Save UPI QR PNG',
        defaultPath: `${safeSlug}-upi-qr.png`,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      const s = server ? server.store.getSettings() : {};
      const qrStyle = QR_STYLES.includes(payload.qrStyle || s.qrStyle) ? (payload.qrStyle || s.qrStyle) : 'rounded';
      const qrEye = QR_EYES.includes(payload.qrEye || s.qrEye) ? (payload.qrEye || s.qrEye) : 'rounded';
      const qrBadge = payload.qrBadge !== undefined ? String(payload.qrBadge || '').trim().slice(0, 6) : '';
      const svgDataUrl = await qrSvgDataUrl(upiPayUri(upiId, shopName), { style: qrStyle, eye: qrEye, badge: qrBadge });
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;width:1024px;height:1024px;background:#fff;overflow:hidden}img{display:block;width:1024px;height:1024px}</style></head><body><img src="${svgDataUrl}"></body></html>`;
      const png = await captureHtmlPage({
        html,
        filePath: path.join(dataRoot, 'upi-qr-export.html'),
        width: 1024,
        height: 1024,
        scale: 1,
      });
      fs.writeFileSync(filePath, png);
      return { ok: true, filePath, upiId };
    } catch (err) {
      log('[poster:export-upi-png]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:export-png', async () => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html, size } = await posterData();
      const dim = posterDimensionsPx(size);
      const safeName = (server.store.getSettings().shopName || 'shop').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Save QR Poster PNG',
        defaultPath: `${safeName}-qr-poster-${size}.png`,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      const png = await captureHtmlPage({
        html,
        filePath: path.join(dataRoot, 'poster-export.html'),
        width: dim.width,
        height: dim.height,
        scale: 1.5,
      });
      fs.writeFileSync(filePath, png);
      return { ok: true, filePath };
    } catch (err) {
      log('[poster:export-png]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:export-pdf', async () => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html, size } = await posterData();
      const safeName = (server.store.getSettings().shopName || 'shop').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Save QR Poster PDF',
        defaultPath: `${safeName}-qr-poster-${size}.pdf`,
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      const inches = size === 'A6' ? { widthIn: 4.13, heightIn: 5.83 } : size === 'A5' ? { widthIn: 5.83, heightIn: 8.27 } : { widthIn: 8.27, heightIn: 11.69 };
      const pdf = await captureHtmlPdf({
        html,
        filePath: path.join(dataRoot, 'poster-export-pdf.html'),
        ...inches,
      });
      fs.writeFileSync(filePath, pdf);
      return { ok: true, filePath };
    } catch (err) {
      log('[poster:export-pdf]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:print', async () => {
    try {
      if (licenseManager && !licenseManager.isAllowed()) {
        return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
      }
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html } = await posterData();
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const r = await printHtmlToWindow({ html, filePath: path.join(dataRoot, 'qr-poster.html'), printerName, copies: 1, pageSize: server.store.getSettings().posterSize });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[poster:print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:dual-preview', async () => {
    try {
      const d = await dualPosterData();
      if (!d) return { ok: false };
      const dim = posterDimensionsPx(d.size);
      const png = await captureHtmlPage({
        html: d.html,
        filePath: path.join(dataRoot, 'poster-dual-preview.html'),
        width: dim.width,
        height: dim.height,
        scale: Math.min(1, 480 / dim.width),
      });
      return {
        ok: true,
        dataUrl: 'data:image/png;base64,' + png.toString('base64'),
        html: d.html,
        width: dim.width,
        height: dim.height,
        size: d.size,
      };
    } catch (err) {
      log('[poster:dual-preview]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:dual-print', async () => {
    try {
      if (licenseManager && !licenseManager.isAllowed()) {
        return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
      }
      const d = await dualPosterData();
      if (!d) return { ok: false, reason: 'Server band hai' };
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const r = await printHtmlToWindow({ html: d.html, filePath: path.join(dataRoot, 'qr-dual-poster.html'), printerName, copies: 1, pageSize: d.size });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[poster:dual-print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:marketing-preview', async (_e, payload = {}) => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html, spec } = await marketingData(payload || {});
      const png = await captureHtmlPage({
        html,
        filePath: path.join(dataRoot, 'marketing-preview.html'),
        width: spec.width,
        height: spec.height,
        scale: Math.min(1, 520 / spec.width),
      });
      return { ok: true, dataUrl: 'data:image/png;base64,' + png.toString('base64'), width: spec.width, height: spec.height, template: spec.id };
    } catch (err) {
      log('[poster:marketing-preview]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:marketing-export-png', async (_e, payload = {}) => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html, spec } = await marketingData(payload || {});
      const safeName = (server.store.getSettings().shopName || 'shop').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Save Marketing Creative PNG',
        defaultPath: `${safeName}-marketing-${spec.id}.png`,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      const png = await captureHtmlPage({
        html,
        filePath: path.join(dataRoot, 'marketing-export.html'),
        width: spec.width,
        height: spec.height,
        scale: 1,
      });
      fs.writeFileSync(filePath, png);
      return { ok: true, filePath };
    } catch (err) {
      log('[poster:marketing-export-png]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('poster:marketing-print', async (_e, payload = {}) => {
    try {
      if (licenseManager && !licenseManager.isAllowed()) {
        return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
      }
      if (!server) return { ok: false, reason: 'Server band hai' };
      const { html, spec } = await marketingData(payload || {});
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const r = await printHtmlToWindow({ html, filePath: path.join(dataRoot, 'marketing-print.html'), printerName, copies: 1, pageSize: spec.pageSize || 'A4' });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[poster:marketing-print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('id:print', async (_e, payload = {}) => {
    try {
      if (licenseManager && !licenseManager.isAllowed()) {
        return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
      }
      const isPng = (d) => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(d) && d.length < 12 * 1024 * 1024;
      const front = String(payload.front || '');
      const back = String(payload.back || '');
      if (!isPng(front)) return { ok: false, reason: 'Front side photo missing hai.' };
      if (back && !isPng(back)) return { ok: false, reason: 'Back side photo invalid hai.' };
      const layout = payload.layout === 'photo4x6' ? 'photo4x6' : 'a4';
      const html = buildIdSheetHtml({
        front,
        back,
        layout,
        sets: payload.sets,
        bleed: !!payload.bleed,
        cutMarks: payload.cutMarks !== false,
        mirrorBack: !!payload.mirrorBack,
        shopName: server ? server.store.getSettings().shopName : '',
      });
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printerColour || desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const pageSize = layout === 'photo4x6' ? { width: 101600, height: 152400 } : 'A4';
      const r = await printHtmlToWindow({
        html,
        filePath: path.join(dataRoot, 'id-card.html'),
        printerName,
        copies: 1,
        colour: true,
        pageSize,
      });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[id:print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('photo:print', async (_e, payload = {}) => {
    try {
      if (licenseManager && !licenseManager.isAllowed()) {
        return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
      }
      const photo = String(payload.photo || '');
      const isPng = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(photo) && photo.length < 12 * 1024 * 1024;
      if (!isPng) return { ok: false, reason: 'Photo missing hai.' };
      const size = payload.size === 'stamp' ? 'stamp' : 'passport';
      const sheet = payload.sheet === 'photo4x6' ? 'photo4x6' : 'a4';
      const html = buildPhotoSheetHtml({
        photo,
        size,
        sheet,
        count: payload.count,
        cutMarks: payload.cutMarks !== false,
        shopName: server ? server.store.getSettings().shopName : '',
      });
      const printers = await win.webContents.getPrintersAsync();
      let printerName = desktopSettings.printerColour || desktopSettings.printer;
      if (printerName && !printers.some((p) => p.name === printerName)) printerName = '';
      if (!printerName) printerName = (printers.find((p) => p.isDefault) || printers[0] || {}).name || '';
      if (!printerName) return { ok: false, reason: 'Windows me koi printer nahi mila.' };
      const pageSize = sheet === 'photo4x6' ? { width: 101600, height: 152400 } : 'A4';
      const r = await printHtmlToWindow({
        html,
        filePath: path.join(dataRoot, 'photo-sheet.html'),
        printerName,
        copies: 1,
        colour: true,
        pageSize,
      });
      return r.ok ? { ok: true } : { ok: false, reason: r.reason };
    } catch (err) {
      log('[photo:print]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('khata:list', (_e, q = '') => {
    const query = q ? `?q=${encodeURIComponent(String(q))}` : '';
    return apiFetch(`/api/khata${query}`);
  });
  ipcMain.handle('khata:upsert', (_e, payload = {}) =>
    apiFetch('/api/khata', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    })
  );
  ipcMain.handle('khata:charge', (_e, id, payload = {}) =>
    apiFetch(`/api/khata/${encodeURIComponent(String(id || ''))}/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    })
  );
  ipcMain.handle('khata:settle', (_e, id, payload = {}) =>
    apiFetch(`/api/khata/${encodeURIComponent(String(id || ''))}/settle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    })
  );
  ipcMain.handle('khata:remove', (_e, id) =>
    apiFetch(`/api/khata/${encodeURIComponent(String(id || ''))}`, { method: 'DELETE' })
  );

  ipcMain.handle('reports:get', (_e, range = 'today') => {
    const r = encodeURIComponent(String(range || 'today'));
    return apiFetch(`/api/reports?range=${r}`);
  });

  ipcMain.handle('reports:export-csv', async (_e, range = 'today') => {
    try {
      if (!server) return { ok: false, reason: 'Server band hai' };
      const r = ['today', 'week', 'month', 'all'].includes(String(range || '').toLowerCase())
        ? String(range).toLowerCase()
        : 'today';
      const dateStr = new Date().toISOString().slice(0, 10);
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: 'Export Report CSV',
        defaultPath: `printsmart-report-${r}-${dateStr}.csv`,
        filters: [{ name: 'CSV File', extensions: ['csv'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };

      const report = await apiFetch(`/api/reports?range=${encodeURIComponent(r)}`);
      const orders = await apiFetch('/api/orders');
      const now = new Date();
      let cutoff = 0;
      if (r === 'today') cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      else if (r === 'week') cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      else if (r === 'month') cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const filteredOrders = cutoff ? orders.filter((o) => (Date.parse(o.created || '') || 0) >= cutoff) : orders;

      const csvCell = (val) => {
        let s = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
      };

      const recon = reconValues(report);
      const lines = [
        ['Summary', 'Range', 'Orders', 'PrintedOrders', 'Pages', 'BWPages', 'ColourPages', 'RevenueINR', 'CounterINR', 'UpiINR', 'KhataINR', ...RECON_COLUMNS].join(','),
        [
          csvCell('TOTAL'),
          csvCell(report.range),
          report.orders,
          report.printedOrders,
          report.pages,
          report.bwPages,
          report.colourPages,
          report.revenue,
          report.byMethod?.counter || 0,
          report.byMethod?.upi || 0,
          report.byMethod?.khata || 0,
          ...recon,
        ].join(','),
        '',
        ['Token', 'Created', 'Customer', 'Phone', 'Status', 'Colour', 'Pages', 'Copies', 'PaymentMethod', 'PriceINR', 'File'].join(','),
      ];
      for (const o of filteredOrders) {
        lines.push([
          csvCell(`#${o.tokenNo || ''}`),
          csvCell(o.created || ''),
          csvCell(o.customer || 'Walk-in'),
          csvCell(o.phone || ''),
          csvCell(o.status || ''),
          csvCell(o.colour || ''),
          Number(o.billablePages || o.pages || 0),
          Number(o.copies || 1),
          csvCell(o.paymentMethod || 'counter'),
          Number(o.price || 0),
          csvCell(o.file || ''),
        ].join(','));
      }
      fs.writeFileSync(filePath, lines.join('\r\n') + '\r\n', 'utf8');
      return { ok: true, filePath };
    } catch (err) {
      log('[reports:export-csv]', err);
      return { ok: false, reason: err.message };
    }
  });

  ipcMain.handle('display:open', async () => {
    if (licenseManager && !licenseManager.isAllowed()) {
      return { ok: false, code: 'TRIAL_EXPIRED', reason: 'Plan khatam hai. Settings -> Plan se activate karo.' };
    }
    if (!serverPort) return { ok: false, reason: 'Server not running' };
    const url = `http://127.0.0.1:${serverPort}/display`;
    if (displayWin && !displayWin.isDestroyed()) {
      if (displayWin.isMinimized()) displayWin.restore();
      displayWin.show();
      displayWin.focus();
      return { ok: true, url };
    }
    displayWin = new BrowserWindow({
      width: 1200,
      height: 760,
      minWidth: 720,
      minHeight: 520,
      title: 'PrintSmart Arena — Live Queue Display',
      backgroundColor: '#07090E',
      autoHideMenuBar: true,
      icon: trayIconPath(),
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });
    displayWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    displayWin.webContents.on('will-navigate', (e, targetUrl) => {
      if (targetUrl !== url) e.preventDefault();
    });
    displayWin.on('closed', () => {
      displayWin = null;
    });
    await displayWin.loadURL(url);
    return { ok: true, url };
  });

  ipcMain.handle('app:open-whatsapp', async (_e, payload = {}) => {
    const rawPhone = typeof payload === 'string' ? payload : payload?.phone;
    const rawText = typeof payload === 'object' && payload !== null ? payload.text : '';
    let digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length === 10) digits = `91${digits}`;
    if (digits.length < 10 || digits.length > 15) {
      return { ok: false, reason: 'Valid phone number required (10-15 digits)' };
    }
    const cleanText = String(rawText || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 800);
    const url = `https://wa.me/${digits}${cleanText ? `?text=${encodeURIComponent(cleanText)}` : ''}`;
    if (!url.startsWith('https://wa.me/')) return { ok: false, reason: 'Invalid WhatsApp URL' };
    await shell.openExternal(url);
    return { ok: true, url };
  });

  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged || !autoUpdaterRef) return { ok: false, reason: 'Updates sirf installed app me chalte hain.' };
    try {
      applyUpdateChannel();
      const r = await autoUpdaterRef.checkForUpdates();
      const currentVersion = app.getVersion();
      const latestVersion = r?.updateInfo?.version || currentVersion;
      const isNewer = isNewerVersion(latestVersion, currentVersion);
      return {
        ok: true,
        available: isNewer,
        currentVersion,
        version: latestVersion,
        channel: autoUpdaterRef.channel,
        downloaded: !!updateReady,
      };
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
    initLicenseManager();
    // Privacy: purge temp print HTML left behind if a previous run crashed (ID card / poster / test pages).
    try {
      for (const f of fs.readdirSync(dataRoot)) {
        if (/^print-\d+-[0-9a-f]+\.html$/.test(f)) {
          try { fs.unlinkSync(path.join(dataRoot, f)); } catch {}
        }
      }
    } catch {}
    registerIpc();
    await startServer();
    if (!AUDIT_SCREENS && licenseManager) {
      licenseManager.startBackgroundRefresh();
    }
    if (AUDIT_SCREENS && server) {
      server.store.updateSettings({ shopName: 'Sharma Xerox & Print', bwRate: 2, colourRate: 10 });
      seedSelftestOrders();
    }
    createWindow();
    if (!AUDIT_SCREENS) createTray();
    setupTrayAutoStart();
    setupUpdater();
    if (AUDIT_SCREENS) {
      win.webContents.once('did-finish-load', async () => {
        try {
          await new Promise((r) => setTimeout(r, 2500));
          let dom = null;
          let wiz = null;
          let out = '';
          if (SELFTEST) {
            dom = await win.webContents.executeJavaScript(`({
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
            out = path.join(dataRoot, 'selftest-main.png');
            fs.writeFileSync(out, image.toPNG());

            // Navigation + IPC round-trip (QR, poster preview, settings persistence).
            wiz = await win.webContents.executeJavaScript(`(async () => {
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
              const upiOkRes = await window.psa.poster.upiQr('sharma@okaxis', 'Sharma Xerox');
              const upiBadRes = await window.psa.poster.upiQr('invalid-upi');
              const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAklEQVR4AewaftIAAAFrSURBVMXBgQraQBQAwd2Q///lrQ88OERTK4XM2AM3OrjZyZPKNypUlgqVUTFUvlFxsqn4ROWTiqFSsVR8ojIObnbyhsquYlexqFxR2VXsTn6gUrFU/OrgBxU7FZVfHNzs5I2Kv1EZFSpDpWJXceVko/INlYqhUjFUdip/c3Czk6eKX1So7Cq+dfKkUjFURsVQ2VVcURkVi0qFylJxslEZFSoqo+KVyjsqVyp2Bzc72VR8orJULBUqo+KKSsVQqTh5qlAZFaNiqFTsKj5R+URlVIyDm9kDDyrfqlBZKoZKxaJSsagsFcMe+EcqFYvKqBgqo2JRqVBZKk6eVL5RMVReqVRUDJWKKwc3O9lUfKLyTsUVlVGhUrE7eUNlV7GrUBkqFUPlSsWiUnFws5MfqCwVKqNiqLxS2VWMk/+gYqhU7CquHLxRUVFR8apiUVkqVCoqXqm8OrjZyUblGypLxScVKqOiQmVUDHvgRn8AiGcSPZDgFZ8AAAAASUVORK5CYII=';
              let imgEdit = { found: false };
              let imgLockRejected = false;
              try {
                const orderList = await window.psa.orders.list();
                const imgOrder = orderList.find((o) => String(o.file || '').endsWith('.jpg'));
                imgEdit = { found: !!imgOrder };
                if (imgOrder) {
                  const before = await window.psa.orders.previewImage(imgOrder.id, 0);
                  const savedEdit = await window.psa.orders.saveEditedImage(imgOrder.id, 0, tinyPng);
                  const after = await window.psa.orders.previewImage(imgOrder.id, 0);
                  imgEdit = {
                    found: true,
                    beforeOk: !!(before && before.ok && String(before.mime || '').startsWith('image/')),
                    saveOk: !!(savedEdit && savedEdit.ok),
                    afterOk: !!(after && after.ok && String(after.mime || '').startsWith('image/')),
                  };
                }
                const lockedOrder = orderList.find((o) => o.status === 'Approved');
                const lockedSave = lockedOrder ? await window.psa.orders.saveEditedImage(lockedOrder.id, 0, tinyPng) : null;
                imgLockRejected = !!(lockedSave && lockedSave.ok === false);
              } catch (err) {
                imgEdit.error = String((err && err.message) || err);
              }
              return {
                roundtrip,
                settingsVisible: !document.getElementById('view-settings').classList.contains('hidden'),
                counterHidden: document.getElementById('view-counter').classList.contains('hidden'),
                qrOk: !!(qr && qr.dataUrl && qr.dataUrl.startsWith('data:image/png')),
                qrUrl: (qr && qr.url) || '',
                posterOk: !!(poster && poster.ok && poster.dataUrl && poster.dataUrl.startsWith('data:image/png')),
                posterVectorOk: !!(poster && poster.ok && poster.html && (poster.html.includes('data:image/svg+xml;charset=utf-8,') || poster.html.includes('data:image/svg+xml;base64,')) && poster.width === 794 && poster.height === 1123 && poster.size === 'A4'),
                upiQrOk: !!(upiOkRes && upiOkRes.ok && upiOkRes.upiId === 'sharma@okaxis' && (upiOkRes.dataUrl.startsWith('data:image/svg+xml') || upiOkRes.dataUrl.startsWith('data:image/png'))),
                upiBadRejected: !!(upiBadRes && upiBadRes.ok === false),
                imgEdit,
                imgLockRejected,
                swatches: document.querySelectorAll('#themeSwatches .swatch').length,
                link: (document.getElementById('wLink')||{}).textContent || ''
              };
            })()`);
            const image2 = await win.webContents.capturePage();
            fs.writeFileSync(path.join(dataRoot, 'selftest-settings.png'), image2.toPNG());
            await win.webContents.executeJavaScript(`(async () => {
              document.getElementById('qrBtn').click();
              await new Promise(r => setTimeout(r, 2200));
            })()`);
            const image3 = await win.webContents.capturePage();
            fs.writeFileSync(path.join(dataRoot, 'selftest-poster.png'), image3.toPNG());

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
            if (!wiz.posterVectorOk) problems.push('poster preview vector html/dimensions missing');
            if (!wiz.upiQrOk) problems.push('poster:upi-qr valid check failed');
            if (!wiz.upiBadRejected) problems.push('poster:upi-qr invalid rejection failed');
            if (!wiz.imgEdit.found || !wiz.imgEdit.beforeOk || !wiz.imgEdit.saveOk || !wiz.imgEdit.afterOk) {
              problems.push('order image preview/save IPC failed: ' + JSON.stringify(wiz.imgEdit));
            }
            if (!wiz.imgLockRejected) problems.push('order image edit must be rejected for an Approved order');
            if (wiz.swatches !== 5) problems.push('theme swatches missing');
            if (wiz.roundtrip.after !== 'Roundtrip Shop' || wiz.roundtrip.bw !== 3) problems.push('settings IPC round-trip failed: ' + JSON.stringify(wiz.roundtrip));
            if (problems.length) {
              console.error('SELFTEST FAIL ' + JSON.stringify({ problems, dom, wiz }));
              app.exit(1);
              return;
            }
          }

          // 1366x768 + 1000x680 shop-PC multi-screen layout & overflow audit
          const overflows = [];
          const audited = [];
          const auditViewports = [
            { tag: '', width: 1366, height: 768 },
            { tag: '1000x680-', width: 1000, height: 680 },
          ];
          const auditSteps = [
            { name: 'view-counter', view: 'counter' },
            { name: 'view-history', view: 'history' },
            { name: 'view-khata', view: 'khata' },
            { name: 'view-idcard', view: 'idcard' },
            { name: 'view-settings-shop', view: 'settings', stab: 'shop' },
            { name: 'view-settings-poster', view: 'settings', stab: 'poster' },
            { name: 'view-settings-printer', view: 'settings', stab: 'printer' },
            { name: 'view-settings-security', view: 'settings', stab: 'security' },
            { name: 'view-settings-cloud', view: 'settings', stab: 'cloud' },
            { name: 'view-plan', view: 'plan' },
            { name: 'view-help', view: 'help' },
            { name: 'view-counter-light', view: 'counter', light: true },
            { name: 'view-settings-poster-light', view: 'settings', stab: 'poster', light: true },
            { name: 'view-plan-light', view: 'plan', light: true },
          ];
          for (const vp of auditViewports) {
            win.setSize(vp.width, vp.height);
            await new Promise((r) => setTimeout(r, 220));
            for (const step of auditSteps) {
              const label = `${vp.tag}${step.name}`;
              const metrics = await win.webContents.executeJavaScript(`(async () => {
                const navBtn = document.querySelector('.nav-item[data-view="' + ${JSON.stringify(step.view)} + '"]');
                if (navBtn) navBtn.click();
                const stab = ${JSON.stringify(step.stab || '')};
                if (stab) {
                  const tabBtn = document.querySelector('#settingsTabs .filter[data-stab="' + stab + '"]');
                  if (tabBtn) tabBtn.click();
                }
                if (${Boolean(step.light)}) {
                  document.body.classList.remove('dark');
                  document.body.classList.add('light');
                } else {
                  document.body.classList.remove('light');
                  document.body.classList.add('dark');
                }
                await new Promise((r) => setTimeout(r, stab === 'poster' ? 900 : 160));
                return {
                  scrollWidth: document.documentElement.scrollWidth,
                  innerWidth: window.innerWidth,
                };
              })()`);
              const shot = await win.webContents.capturePage();
              fs.writeFileSync(path.join(dataRoot, `audit-${label}.png`), shot.toPNG());
              audited.push(label);
              if (metrics.scrollWidth > metrics.innerWidth) {
                overflows.push({ view: label, scrollWidth: metrics.scrollWidth, innerWidth: metrics.innerWidth });
              }
            }
          }
          win.setSize(1366, 768);
          await new Promise((r) => setTimeout(r, 150));
          await win.webContents.executeJavaScript(`(() => {
            document.body.classList.remove('light');
            document.body.classList.add('dark');
          })()`).catch(() => {});
          // --boot-demo: render each boot stage at 1366x768 for the audit + screenshots.
          if (process.argv.includes('--boot-demo')) {
            for (const stage of ['splash', 'lang', 'mode', 'devices', 'ready']) {
              const metrics = await win.webContents.executeJavaScript(`(async () => {
                if (window.__bootDemo) window.__bootDemo.stage(${JSON.stringify(stage)});
                await new Promise((r) => setTimeout(r, 260));
                const el = ${JSON.stringify(stage)} === 'splash'
                  ? document.querySelector('#bootFlow .boot-splash')
                  : document.querySelector('#bootFlow [data-boot-stage="' + ${JSON.stringify(stage)} + '"]');
                return {
                  scrollWidth: document.documentElement.scrollWidth,
                  innerWidth: window.innerWidth,
                  visible: !!el && !el.classList.contains('hidden'),
                };
              })()`);
              const shot = await win.webContents.capturePage();
              fs.writeFileSync(path.join(dataRoot, `audit-boot-${stage}.png`), shot.toPNG());
              audited.push(`boot-${stage}`);
              if (!metrics.visible) {
                overflows.push({ view: `boot-${stage}`, reason: 'stage not visible' });
              } else if (metrics.scrollWidth > metrics.innerWidth) {
                overflows.push({ view: `boot-${stage}`, scrollWidth: metrics.scrollWidth, innerWidth: metrics.innerWidth });
              }
            }
            await win.webContents.executeJavaScript(`(() => { if (window.__bootDemo) window.__bootDemo.stage('done'); })()`).catch(() => {});
            const bootIds = ['bootFill', 'bootModeLocal', 'bootModeCloud', 'bootGoogleBtn', 'bootEmailBtn', 'bootCloudForm', 'bootCloudEmail', 'bootCloudPassword', 'bootCloudSignIn', 'bootCloudSignUp', 'bootCloudMsg', 'bootModeContinue', 'bootModeSkip', 'bootDevicesContinue', 'bootReadyBtn', 'bootSummary', 'bootSheet', 'bootSheetClose', 'bootSheetIc', 'bootSheetTitle', 'bootSheetStatus', 'bootSheetTip', 'bootSheetAction', 'bootSheetRetry', 'bootSheetMsg', 'devicesCheckBtn', 'bootNode-bw', 'bootNode-colour', 'bootNode-wifi', 'bootNode-cloud', 'bootNode-upi', 'bootLine-bw', 'bootLine-colour', 'bootLine-wifi', 'bootLine-cloud', 'bootLine-upi'];
            const missingBootIds = await win.webContents.executeJavaScript(`(${JSON.stringify(bootIds)}).filter((id) => !document.getElementById(id))`);
            if (missingBootIds.length) overflows.push({ view: 'boot-wiring', missing: missingBootIds });
            const sheetCheck = await win.webContents.executeJavaScript(`(async () => {
              window.__bootDemo && window.__bootDemo.stage('devices');
              await new Promise((r) => setTimeout(r, 120));
              document.getElementById('bootNode-wifi').click();
              await new Promise((r) => setTimeout(r, 80));
              const sheet = document.getElementById('bootSheet');
              const opened = !sheet.classList.contains('hidden');
              const wifiAction = (document.getElementById('bootSheetAction') || {}).textContent || '';
              document.getElementById('bootSheetClose').click();
              const closed = sheet.classList.contains('hidden');
              document.getElementById('bootNode-bw').click();
              await new Promise((r) => setTimeout(r, 80));
              const testBtnShown = !document.getElementById('bootSheetAction').classList.contains('hidden');
              const hasPrinter = !!(bootDeviceData && bootDeviceData().bw && bootDeviceData().bw.printer);
              document.getElementById('bootSheetClose').click();
              window.__bootDemo && window.__bootDemo.stage('done');
              return { opened, closed, wifiAction, testBtnShown, hasPrinter };
            })()`);
            if (!sheetCheck.opened || !sheetCheck.closed || !sheetCheck.wifiAction || (sheetCheck.hasPrinter && !sheetCheck.testBtnShown)) {
              overflows.push({ view: 'boot-sheet', ...sheetCheck });
            }
            const firstRunFlow = await win.webContents.executeJavaScript(`(async () => {
              const was = S.setupDone;
              S.setupDone = false;
              window.__bootDemo && window.__bootDemo.stage('mode');
              await new Promise((r) => setTimeout(r, 60));
              document.getElementById('bootModeContinue').click();
              await new Promise((r) => setTimeout(r, 60));
              const devicesShown = !document.querySelector('#bootFlow [data-boot-stage="devices"]').classList.contains('hidden');
              document.getElementById('bootDevicesContinue').click();
              await new Promise((r) => setTimeout(r, 60));
              const readyShown = !document.querySelector('#bootFlow [data-boot-stage="ready"]').classList.contains('hidden');
              document.getElementById('bootReadyBtn').click();
              await new Promise((r) => setTimeout(r, 400));
              const wizardShown = !document.getElementById('wizard').classList.contains('hidden');
              document.getElementById('wizard').classList.add('hidden');
              S.setupDone = was;
              return { devicesShown, readyShown, wizardShown };
            })()`);
            if (!firstRunFlow.devicesShown || !firstRunFlow.readyShown || !firstRunFlow.wizardShown) {
              overflows.push({ view: 'boot-first-run', ...firstRunFlow });
            }
          }
          console.log('AUDIT_SCREENS_OK ' + JSON.stringify({ resolution: '1366x768', dir: dataRoot, audited, overflows }));

          if (SELFTEST) {
            console.log('SELFTEST OK ' + JSON.stringify({ dom, wiz }) + ' screenshots=' + out);
          }
          quitting = true;
          stopSecondaryHeartbeatLoop();
          try { licenseManager?.stop?.(); } catch {}
          try { await server?.stop?.(); } catch {}
          try { if (win && !win.isDestroyed()) win.destroy(); } catch {}
          app.exit(0);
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
    stopSecondaryHeartbeatLoop();
    try {
      licenseManager?.stop?.();
    } catch {}
    try {
      cloudClient?.stop?.()?.catch?.(() => {});
    } catch {}
    try {
      server?.stop()?.catch?.(() => {});
    } catch {}
  });
}

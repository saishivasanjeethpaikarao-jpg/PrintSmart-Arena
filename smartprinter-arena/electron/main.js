// Arena Print — Electron desktop software for Xerox/print shops (Arena original)
const { app, BrowserWindow, ipcMain, Notification, shell, dialog } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), https = require('https'), http = require('http');

const SERVER = process.env.ARENA_PRINT_SERVER || 'http://localhost:4180';
let win = null, settings = { shop: 'demo', shopName: 'My Print Shop', printer: '', lang: 'en', autoPrint: true };
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() { try { Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))); } catch {} return settings; }
function saveSettings(s) { Object.assign(settings, s || {}); fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); return settings; }

function createWindow() {
  win = new BrowserWindow({ width: 1180, height: 800, minWidth: 900, minHeight: 640, title: 'Arena Print — Shop Software',
    backgroundColor: '#07060C', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => { win = null; });
}
app.whenReady().then(() => { loadSettings(); createWindow(); checkForUpdatesStub();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ---- Auto-update channel (stub): point ARENA_PRINT_UPDATE_URL at a generic
// electron-updater feed (latest.yml + .exe) when hosted; safe no-op until then.
function checkForUpdatesStub() {
  const feed = process.env.ARENA_PRINT_UPDATE_URL; // e.g. https://arenaai.in/updates/arena-print
  if (!feed) { console.log('[update] no feed configured (stub) — set ARENA_PRINT_UPDATE_URL'); return; }
  try { const { autoUpdater } = require('electron-updater');
    autoUpdater.setFeedURL({ provider: 'generic', url: feed });
    autoUpdater.on('update-downloaded', () => dialog.showMessageBox(win, { message: 'New Arena Print update ready. Restart to install?' })
      .then(r => { if (r.response === 0) autoUpdater.quitAndInstall(); }));
    autoUpdater.checkForUpdatesAndNotify();
  } catch (e) { console.log('[update] electron-updater unavailable:', e.message); }
}

// ---- IPC ----
ipcMain.handle('settings:get', () => ({ ...settings, server: SERVER, version: app.getVersion() }));
ipcMain.handle('settings:save', (_e, s) => saveSettings(s));
ipcMain.handle('printers:list', async () => {
  try { const list = await win.webContents.getPrintersAsync();
    return list.map(p => ({ name: p.name, displayName: p.displayName || p.name, isDefault: !!p.isDefault })); }
  catch { return []; }
});
ipcMain.handle('notify', (_e, { title, body }) => {
  if (Notification.isSupported()) new Notification({ title, body }).show();
  if (win && !win.isFocused()) win.flashFrame(true);
  return true;
});
ipcMain.handle('open:external', (_e, url) => shell.openExternal(url));

// Approve = Print: download order file, print silently to chosen printer.
function download(url, dest) { return new Promise((resolve, reject) => {
  const lib = url.startsWith('https') ? https : http;
  lib.get(url, r => { if (r.statusCode !== 200) return reject(new Error('download ' + r.statusCode));
    const f = fs.createWriteStream(dest); r.pipe(f); f.on('finish', () => f.close(() => resolve(dest))); }).on('error', reject);
}); }
ipcMain.handle('order:print', async (_e, order) => {
  const dir = path.join(os.homedir(), 'ArenaPrintOrders'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, order.saved || (order.id + '.pdf'));
  await download(`${SERVER}/files/${encodeURIComponent(order.saved)}`, file);
  // Hidden window renders PDF/image, then silent print x copies.
  const pw = new BrowserWindow({ show: false, webPreferences: { plugins: true } });
  await pw.loadURL('file://' + file);
  await new Promise(r => setTimeout(r, 1200)); // let PDF viewer paint
  const opts = { silent: true, printBackground: true, copies: Math.max(1, order.copies || 1),
    ...(settings.printer ? { deviceName: settings.printer } : {}) };
  const ok = await new Promise(resolve => pw.webContents.print(opts, success => resolve(success)));
  pw.close();
  if (!ok) { // fallback: open file so shop can print manually — never lose an order
    await shell.openPath(file);
    return { ok: false, fallback: 'opened', file, message: 'Silent print failed — file opened, press Ctrl+P' };
  }
  return { ok: true, file };
});
ipcMain.handle('qr:poster-print', async (_e, html) => {
  const pw = new BrowserWindow({ show: false });
  await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const ok = await new Promise(resolve => pw.webContents.print({ silent: false, printBackground: true }, s => resolve(s)));
  pw.close(); return { ok };
});

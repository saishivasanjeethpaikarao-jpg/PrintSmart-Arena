// PrintSmart Arena preload: the only bridge between the shop UI and the main process.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  if (typeof cb !== 'function') return () => {};
  const handler = (_e, ...args) => cb(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('psa', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  notify: (title, body) => ipcRenderer.invoke('notify', { title, body }),
  printOrder: (id, opts) => ipcRenderer.invoke('print:order', id, opts),
  printReprint: (id, opts) => ipcRenderer.invoke('print:reprint', id, opts),
  printTest: (printerName) => ipcRenderer.invoke('print:test', printerName),
  poster: {
    preview: () => ipcRenderer.invoke('poster:preview'),
    marketingPreview: (payload) => ipcRenderer.invoke('poster:marketing-preview', payload || {}),
    marketingExportPng: (payload) => ipcRenderer.invoke('poster:marketing-export-png', payload || {}),
    marketingPrint: (payload) => ipcRenderer.invoke('poster:marketing-print', payload || {}),
    dualPreview: () => ipcRenderer.invoke('poster:dual-preview'),
    dualPrint: () => ipcRenderer.invoke('poster:dual-print'),
    print: () => ipcRenderer.invoke('poster:print'),
    exportPng: () => ipcRenderer.invoke('poster:export-png'),
    exportPdf: () => ipcRenderer.invoke('poster:export-pdf'),
    upiQr: (upiIdOrOpts, shopName) =>
      ipcRenderer.invoke(
        'poster:upi-qr',
        typeof upiIdOrOpts === 'object' && upiIdOrOpts !== null
          ? upiIdOrOpts
          : { upiId: upiIdOrOpts, shopName }
      ),
    exportUpiPng: (upiIdOrOpts, shopName) =>
      ipcRenderer.invoke(
        'poster:export-upi-png',
        typeof upiIdOrOpts === 'object' && upiIdOrOpts !== null
          ? upiIdOrOpts
          : { upiId: upiIdOrOpts, shopName }
      ),
  },
  orders: {
    list: () => ipcRenderer.invoke('orders:list'),
    act: (id, action, extra) => ipcRenderer.invoke('orders:act', id, action, extra),
    adjust: (id, patch) => ipcRenderer.invoke('orders:adjust', id, patch),
    open: (id, itemIndex) => ipcRenderer.invoke('orders:open', id, itemIndex),
    refund: (id, amount) => ipcRenderer.invoke('orders:refund', id, amount),
    assign: (id, counterId, itemIndex) => ipcRenderer.invoke('orders:assign', id, counterId, itemIndex),
    previewImage: (id, itemIndex) => ipcRenderer.invoke('orders:preview-image', id, itemIndex),
    saveEditedImage: (id, itemIndex, dataUrl) => ipcRenderer.invoke('orders:save-edited-image', id, itemIndex, dataUrl),
    onChanged: (cb) => ipcRenderer.on('orders:changed', () => cb()),
  },
  khata: {
    list: (q) => ipcRenderer.invoke('khata:list', q),
    upsert: (payload) => ipcRenderer.invoke('khata:upsert', payload),
    charge: (id, payload) => ipcRenderer.invoke('khata:charge', id, payload),
    settle: (id, payload) => ipcRenderer.invoke('khata:settle', id, payload),
    remove: (id) => ipcRenderer.invoke('khata:remove', id),
  },
  counters: {
    list: () => ipcRenderer.invoke('counters:list'),
    pairCode: () => ipcRenderer.invoke('counters:pairCode'),
    pairJoin: (payload) => ipcRenderer.invoke('counters:pairJoin', payload),
    paired: () => ipcRenderer.invoke('counters:paired'),
    revoke: (deviceId) => ipcRenderer.invoke('counters:revoke', typeof deviceId === 'string' ? { deviceId } : deviceId),
    unpair: () => ipcRenderer.invoke('counters:unpair'),
    health: () => ipcRenderer.invoke('counters:health'),
    takeover: () => ipcRenderer.invoke('counters:takeover'),
    onHealth: (cb) => subscribe('counters:health', cb),
  },
  countersPairCode: () => ipcRenderer.invoke('counters:pairCode'),
  countersPairJoin: (payload) => ipcRenderer.invoke('counters:pairJoin', payload),
  countersPaired: () => ipcRenderer.invoke('counters:paired'),
  countersRevoke: (deviceId) => ipcRenderer.invoke('counters:revoke', typeof deviceId === 'string' ? { deviceId } : deviceId),
  countersUnpair: () => ipcRenderer.invoke('counters:unpair'),
  countersHealth: () => ipcRenderer.invoke('counters:health'),
  countersTakeover: () => ipcRenderer.invoke('counters:takeover'),
  onCountersHealth: (cb) => subscribe('counters:health', cb),
  id: {
    print: (payload) => ipcRenderer.invoke('id:print', payload),
  },
  photo: {
    print: (payload) => ipcRenderer.invoke('photo:print', payload),
  },
  reports: {
    get: (range) => ipcRenderer.invoke('reports:get', range),
    exportCsv: (range) => ipcRenderer.invoke('reports:export-csv', range),
  },
  display: {
    open: () => ipcRenderer.invoke('display:open'),
  },
  openWhatsapp: (phone, text) => ipcRenderer.invoke('app:open-whatsapp', { phone, text }),
  cloud: {
    status: () => ipcRenderer.invoke('cloud:status'),
    signup: (emailOrOpts, password, shopName) =>
      ipcRenderer.invoke(
        'cloud:signup',
        typeof emailOrOpts === 'object' && emailOrOpts !== null
          ? emailOrOpts
          : { email: emailOrOpts, password, shopName }
      ),
    login: (emailOrOpts, password) =>
      ipcRenderer.invoke(
        'cloud:login',
        typeof emailOrOpts === 'object' && emailOrOpts !== null
          ? emailOrOpts
          : { email: emailOrOpts, password }
      ),
    loginGoogle: () => ipcRenderer.invoke('cloud:login-google'),
    logout: () => ipcRenderer.invoke('cloud:logout'),
    syncNow: () => ipcRenderer.invoke('cloud:sync-now'),
    setQrMode: (mode) => ipcRenderer.invoke('cloud:qr-mode', mode),
    onStatus: (cb) => ipcRenderer.on('cloud:status', (_e, status) => cb(status)),
  },
  serverInfo: () => ipcRenderer.invoke('server:info'),
  getQr: () => ipcRenderer.invoke('qr:get'),
  openCustomerPage: () => ipcRenderer.invoke('app:open-customer'),
  openSite: () => ipcRenderer.invoke('app:open-site'),
  openArena: () => ipcRenderer.invoke('app:open-arena'),
  pin: {
    status: () => ipcRenderer.invoke('pin:status'),
    unlock: (secret) => ipcRenderer.invoke('pin:unlock', secret),
    lock: () => ipcRenderer.invoke('pin:lock'),
    set: (payload) => ipcRenderer.invoke('pin:set', payload),
    clear: (current) => ipcRenderer.invoke('pin:clear', current),
    setStaff: (secret) => ipcRenderer.invoke('pin:set-staff', secret),
    clearStaff: () => ipcRenderer.invoke('pin:clear-staff'),
  },
  license: {
    status: () => ipcRenderer.invoke('license:status'),
    activate: () => ipcRenderer.invoke('license:activate'),
    applyKey: (key) => ipcRenderer.invoke('license:apply-key', key),
    plans: () => ipcRenderer.invoke('license:plans'),
    onChange: (cb) => {
      if (typeof cb !== 'function') return () => {};
      const handler = (_e, status) => cb(status);
      ipcRenderer.on('license:changed', handler);
      return () => ipcRenderer.removeListener('license:changed', handler);
    },
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onChecking: (cb) => subscribe('update:checking', cb),
    onAvailable: (cb) => subscribe('update:available', cb),
    onProgress: (cb) => subscribe('update:progress', cb),
    onNone: (cb) => subscribe('update:none', cb),
    onReady: (cb) => subscribe('update:ready', cb),
    onReadyMeta: (cb) => subscribe('update:ready-meta', cb),
    onError: (cb) => subscribe('update:error', cb),
  },
  version: () => ipcRenderer.invoke('app:version'),
});

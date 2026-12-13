// PrintSmart Arena preload: the only bridge between the shop UI and the main process.
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('psa', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  notify: (title, body) => ipcRenderer.invoke('notify', { title, body }),
  printOrder: (id) => ipcRenderer.invoke('print:order', id),
  printTest: () => ipcRenderer.invoke('print:test'),
  poster: {
    preview: () => ipcRenderer.invoke('poster:preview'),
    print: () => ipcRenderer.invoke('poster:print'),
  },
  orders: {
    list: () => ipcRenderer.invoke('orders:list'),
    act: (id, action) => ipcRenderer.invoke('orders:act', id, action),
  },
  serverInfo: () => ipcRenderer.invoke('server:info'),
  getQr: () => ipcRenderer.invoke('qr:get'),
  openCustomerPage: () => ipcRenderer.invoke('app:open-customer'),
  openSite: () => ipcRenderer.invoke('app:open-site'),
  pin: {
    status: () => ipcRenderer.invoke('pin:status'),
    unlock: (secret) => ipcRenderer.invoke('pin:unlock', secret),
    lock: () => ipcRenderer.invoke('pin:lock'),
    set: (payload) => ipcRenderer.invoke('pin:set', payload),
    clear: (current) => ipcRenderer.invoke('pin:clear', current),
  },
  license: {
    status: () => ipcRenderer.invoke('license:status'),
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onReady: (cb) => ipcRenderer.on('update:ready', (_e, version) => cb(version)),
  },
  version: () => ipcRenderer.invoke('app:version'),
});

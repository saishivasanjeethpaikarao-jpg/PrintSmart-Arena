const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('arenaPrint', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: s => ipcRenderer.invoke('settings:save', s),
  listPrinters: () => ipcRenderer.invoke('printers:list'),
  notify: (title, body) => ipcRenderer.invoke('notify', { title, body }),
  printOrder: order => ipcRenderer.invoke('order:print', order),
  printPoster: html => ipcRenderer.invoke('qr:poster-print', html),
  openExternal: url => ipcRenderer.invoke('open:external', url),
});

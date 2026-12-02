'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hoshimiHost', {
  setTheme(light) {
    ipcRenderer.send('hoshimi:set-theme', Boolean(light));
  },
  setDevMode(enabled) {
    ipcRenderer.send('hoshimi:set-dev-mode', Boolean(enabled));
  },
  openDevTools() {
    ipcRenderer.send('hoshimi:open-dev-tools');
  },
  windowAction(action) {
    ipcRenderer.send('hoshimi:window-action', String(action));
  },
  edit(action) {
    ipcRenderer.send('hoshimi:edit', String(action));
  },
  onWindowState(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('hoshimi:window-state', (_event, maximized) => callback(Boolean(maximized)));
  }
});

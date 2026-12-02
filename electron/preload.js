'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hoshimiHost', {
  setTheme(light) {
    ipcRenderer.send('hoshimi:set-theme', Boolean(light));
  },
  windowAction(action) {
    ipcRenderer.send('hoshimi:window-action', String(action));
  },
  edit(action) {
    ipcRenderer.send('hoshimi:edit', String(action));
  }
});

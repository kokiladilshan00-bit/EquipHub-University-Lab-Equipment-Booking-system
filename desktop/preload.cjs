'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// This bridge exposes only update actions and the native application menu.
contextBridge.exposeInMainWorld('equipHubDesktop', {
  mode: 'supabase',
  chrome: {
    enabled: process.platform === 'win32',
    showMenu: () => ipcRenderer.invoke('equiphub:window:menu'),
  },
  updates: {
    get: () => ipcRenderer.invoke('equiphub:updates:get'),
    check: () => ipcRenderer.invoke('equiphub:updates:check'),
    download: () => ipcRenderer.invoke('equiphub:updates:download'),
    install: () => ipcRenderer.invoke('equiphub:updates:install'),
    subscribe: callback => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on('equiphub:updates:state', listener);
      return () => ipcRenderer.removeListener('equiphub:updates:state', listener);
    },
  },
});

'use strict';
const { contextBridge, ipcRenderer } = require('electron');
// This bridge is intentionally limited to the installed app's update actions.
contextBridge.exposeInMainWorld('equipHubDesktop', {
  mode: 'supabase',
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

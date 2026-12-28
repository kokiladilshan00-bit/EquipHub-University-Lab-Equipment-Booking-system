'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('equipHubDesktop', {
  googleSignIn: () => ipcRenderer.invoke('equiphub:google-sign-in'),
});

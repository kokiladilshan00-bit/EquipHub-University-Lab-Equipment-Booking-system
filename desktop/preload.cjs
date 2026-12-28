'use strict';
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('equipHubDesktop', {mode:'supabase'});

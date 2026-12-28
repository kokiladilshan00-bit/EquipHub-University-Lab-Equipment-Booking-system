'use strict';
const { app, BrowserWindow, Menu, dialog, shell, session, protocol, safeStorage, ipcMain } = require('electron');
const { configureDevelopmentProfile } = require('./profile.cjs');
try {
  const profile = configureDevelopmentProfile(app);
  if (profile) console.log('[EquipHub] Development profile:', profile.userData);
} catch (error) {
  console.error('[EquipHub] Cannot initialize the development profile:', error.message);
  app.exit(1);
}
const { autoUpdater } = require('electron-updater');
const path = require('node:path');
const { ORIGIN, isTrustedUrl, isExternalHttps, getApiBase, isTrustedUpdaterSender } = require('./security.cjs');
const { createUpdateController, UPDATE_INTERVAL_MS } = require('./updates.cjs');
const { createSessionStore, createHandler } = require('./transport.cjs');
const { desktopWindowChrome } = require('./window-options.cjs');
const config = require('./config.json');
const base = getApiBase(config.apiUrl);
protocol.registerSchemesAsPrivileged([{scheme:'equiphub', privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);

let mainWindow;
let updates;

function loadApp() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(ORIGIN).catch(console.error);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'EquipHub',
    ...desktopWindowChrome(),
    width: 1280, height: 850, minWidth: 720, minHeight: 540,
    backgroundColor: '#f8fafc', show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: !app.isPackaged,
    },
  });
  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (!app.isPackaged) console.log('[EquipHub] Desktop window is ready.');
    }
  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[EquipHub] Renderer exited:', details.reason, details.exitCode);
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedUrl(url, ORIGIN)) {
      event.preventDefault();
      if (isExternalHttps(url)) void shell.openExternal(url).catch(console.error);
    }
  });
  mainWindow.webContents.on('will-redirect', (event, url) => {
    if (!isTrustedUrl(url, ORIGIN)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalHttps(url)) void shell.openExternal(url).catch(console.error);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, _desc, url, isMainFrame) => {
    if (isMainFrame && code !== -3 && isTrustedUrl(url, ORIGIN)) {
      void mainWindow.loadFile(path.join(__dirname, 'offline.html')).catch(console.error);
    }
  });
  mainWindow.on('closed', () => { mainWindow = undefined; });
  loadApp();
}

function setupUpdater() {
  updates = createUpdateController({
    updater: autoUpdater,
    packaged: app.isPackaged,
    currentVersion: app.getVersion(),
    onState: state => {
      if (mainWindow && !mainWindow.isDestroyed() && isTrustedUrl(mainWindow.webContents.getURL())) {
        mainWindow.webContents.send('equiphub:updates:state', state);
      }
    },
  });
  const actions = {
    'equiphub:updates:get': () => updates.snapshot(),
    'equiphub:updates:check': () => updates.check(),
    'equiphub:updates:download': () => updates.download(),
    'equiphub:updates:install': () => updates.install(),
  };
  for (const [channel, action] of Object.entries(actions)) {
    ipcMain.handle(channel, event => {
      if (!isTrustedUpdaterSender(event, mainWindow)) throw new Error('Untrusted update request.');
      return action();
    });
  }
  if (app.isPackaged) {
    setTimeout(() => void updates.check(), 5000).unref();
    setInterval(() => void updates.check(), UPDATE_INTERVAL_MS).unref();
  }
}

function openUpdateSettings() {
  if (mainWindow && !mainWindow.isDestroyed() && isTrustedUrl(mainWindow.webContents.getURL())) {
    const current = new URL(mainWindow.webContents.getURL()).pathname;
    // Signed-out users can use the real updater without being sent to a protected route.
    if (!['/', '/login', '/register', '/forgot-password', '/reset-password', '/desktop-sign-in'].includes(current)) {
      mainWindow.loadURL(ORIGIN + '/settings/account').catch(console.error);
    }
  }
  void updates?.check();
}

if (!app.requestSingleInstanceLock()) {
  if (!app.isPackaged) console.log('[EquipHub] A development window is already running. Bringing it to the front.');
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(() => {
    const store = createSessionStore(path.join(app.getPath('userData'),'session.enc'),safeStorage);
    protocol.handle('equiphub', createHandler({root:path.join(__dirname,'web'),base,gatewayKey:config.gatewayKey,store}));
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'EquipHub', submenu: [
        { label: 'Reload', accelerator: 'Ctrl+R', click: loadApp },
        { type: 'separator' },
        { label: 'Check for updates', click: openUpdateSettings },
        { label: 'About', click: () => void dialog.showMessageBox({ title: 'EquipHub', message: 'EquipHub ' + app.getVersion() }) },
        { type: 'separator' }, { role: 'quit' },
      ] },
      { role: 'editMenu' },
    ]));
    ipcMain.handle('equiphub:window:menu', event => {
      if (!isTrustedUpdaterSender(event, mainWindow)) throw new Error('Untrusted menu request.');
      Menu.getApplicationMenu()?.popup({ window: mainWindow, x: 8, y: 40 });
    });
    setupUpdater();
    createWindow();
  }).catch((error) => { console.error('[EquipHub] Startup failed:', error); app.exit(1); });
  app.on('window-all-closed', () => app.quit());
}

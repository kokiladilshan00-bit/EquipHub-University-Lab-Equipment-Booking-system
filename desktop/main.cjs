'use strict';
const { app, BrowserWindow, Menu, dialog, shell, ipcMain, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const { randomBytes, createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const { getAppOrigin, isTrustedUrl, isExternalHttps } = require('./security.cjs');
const ORIGIN = getAppOrigin(require('./config.json').appUrl);

let mainWindow;
let googlePending = false;
let updateChecking = false;
let updateReady = false;

function loadApp() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(ORIGIN).catch(console.error);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'EquipHub',
    width: 1280, height: 850, minWidth: 800, minHeight: 600,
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
  mainWindow.once('ready-to-show', () => mainWindow.show());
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

ipcMain.handle('equiphub:google-sign-in', async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame ||
      !isTrustedUrl(event.senderFrame.url, ORIGIN)) throw new Error('Untrusted sign-in request.');
  if (googlePending) throw new Error('Sign-in is already in progress.');
  googlePending = true;
  try {
    const verifier = randomBytes(32).toString('hex');
    const challenge = createHash('sha256').update(verifier).digest('hex');
    await shell.openExternal(ORIGIN + '/desktop-sign-in#challenge=' + challenge);
    const deadline = Date.now() + 5 * 60_000;
    while (Date.now() < deadline) {
      await delay(2000);
      if (mainWindow?.isDestroyed() !== false || !isTrustedUrl(mainWindow.webContents.getURL(), ORIGIN)) throw new Error('Sign-in cancelled.');
      const response = await fetch(ORIGIN + '/api/auth/desktop/exchange', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verifier }), redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (response.status === 202) continue;
      if (!response.ok) throw new Error('Unable to complete sign-in (server status ' + response.status + ').');
      const data = await response.json();
      if (typeof data.token !== 'string' || !data.token.startsWith('ehs.')) throw new Error('Invalid server session.');
      return { token: data.token };
    }
    throw new Error('Sign-in expired. Please try again.');
  } finally { googlePending = false; }
});

async function checkForUpdates(manual = false) {
  if (!app.isPackaged) {
    if (manual) await dialog.showMessageBox({ message: 'Updates are available in installed release builds.' });
    return;
  }
  if (updateReady) {
    if (manual) autoUpdater.quitAndInstall(false, true);
    return;
  }
  if (updateChecking) return;
  updateChecking = true;
  try {
    const result = await autoUpdater.checkForUpdates();
    if (manual && result && !result.isUpdateAvailable) await dialog.showMessageBox({ message: 'EquipHub is up to date.' });
  } catch (error) {
    console.error('Update check failed:', error.message);
    if (manual) await dialog.showMessageBox({ type: 'warning', message: 'Could not check for updates. Please try again later.' });
  } finally { updateChecking = false; }
}

function setupUpdater() {
  if (!app.isPackaged) return;
  // electron-builder generates the public GitHub feed. No GH_TOKEN,
  // personal access token, or private credentials are stored in this app.
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on('error', (error) => console.error('Auto-update:', error.message));
  autoUpdater.on('update-downloaded', async (info) => {
    updateReady = true;
    try {
      const result = await dialog.showMessageBox({
        type: 'info', title: 'EquipHub update downloaded',
        message: 'EquipHub ' + info.version + ' is ready to install.',
        detail: 'Restart now to install it, or continue working. The update will install when you close EquipHub.',
        buttons: ['Restart and update', 'Later'], defaultId: 0, cancelId: 1,
      });
      if (result.response === 0) autoUpdater.quitAndInstall(false, true);
    } catch (error) { console.error(error.message); }
  });
  setTimeout(() => void checkForUpdates(), 5000).unref();
  setInterval(() => void checkForUpdates(), 60 * 60 * 1000).unref();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'EquipHub', submenu: [
        { label: 'Reload', accelerator: 'Ctrl+R', click: loadApp },
        { label: 'Open in browser', click: () => void shell.openExternal(ORIGIN) },
        { type: 'separator' },
        { label: 'Check for updates', click: () => void checkForUpdates(true) },
        { label: 'About', click: () => void dialog.showMessageBox({ title: 'EquipHub', message: 'EquipHub ' + app.getVersion() }) },
        { type: 'separator' }, { role: 'quit' },
      ] },
      { role: 'editMenu' },
    ]));
    createWindow();
    setupUpdater();
  }).catch((error) => { console.error(error); app.quit(); });
  app.on('window-all-closed', () => app.quit());
}

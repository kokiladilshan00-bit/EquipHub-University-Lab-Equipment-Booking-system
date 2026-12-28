'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Development builds must not share Chromium caches, the single-instance
// lock, or the encrypted session file with a packaged EquipHub installation.
function configureDevelopmentProfile(app, { platform = process.platform, env = process.env } = {}) {
  if (app.isPackaged) return null;
  const localAppData = platform === 'win32' && env.LOCALAPPDATA && path.isAbsolute(env.LOCALAPPDATA)
    ? env.LOCALAPPDATA
    : app.getPath('appData');
  const root = path.join(localAppData, 'EquipHub-Development');
  const userData = path.join(root, 'Profile');
  const sessionData = path.join(root, 'Chromium');
  fs.mkdirSync(userData, { recursive: true });
  fs.mkdirSync(sessionData, { recursive: true });
  app.setPath('userData', userData);
  app.setPath('sessionData', sessionData);

  // Windows source previews do not need GPU acceleration. Opt back in when
  // explicitly testing GPU rendering; the packaged app is never changed.
  if (platform === 'win32' && env.EQUIPHUB_DEV_HARDWARE_ACCELERATION !== '1') {
    app.disableHardwareAcceleration();
  }
  return { userData, sessionData };
}

module.exports = { configureDevelopmentProfile };

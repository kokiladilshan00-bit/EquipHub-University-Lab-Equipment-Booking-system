'use strict';

// On Windows, native caption buttons stay available (including maximize/snap,
// resize, minimize, close and system menu); only the title area is customized.
function desktopWindowChrome(platform = process.platform) {
  if (platform !== 'win32') return {};
  return {
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#F8FAFC', symbolColor: '#334155', height: 40 },
    autoHideMenuBar: true,
  };
}
module.exports = { desktopWindowChrome };

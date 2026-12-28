'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { desktopWindowChrome } = require('../window-options.cjs');

test('Windows custom chrome preserves native caption buttons and auto-hide menu', () => {
  const chrome = desktopWindowChrome('win32');
  assert.equal(chrome.titleBarStyle, 'hidden');
  assert.deepEqual(chrome.titleBarOverlay, { color: '#F8FAFC', symbolColor: '#334155', height: 40 });
  assert.equal(chrome.autoHideMenuBar, true);
  assert.equal(chrome.frame, undefined);
});
test('other desktop platforms retain their native title bar', () => {
  assert.deepEqual(desktopWindowChrome('darwin'), {});
  assert.deepEqual(desktopWindowChrome('linux'), {});
});

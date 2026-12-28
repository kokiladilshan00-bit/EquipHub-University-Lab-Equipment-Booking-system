'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { configureDevelopmentProfile } = require('../profile.cjs');

function fakeApp(root, isPackaged = false) {
  const paths = {};
  return {
    isPackaged,
    paths,
    getPath(name) { assert.equal(name, 'appData'); return root; },
    setPath(name, value) { paths[name] = value; },
    disableHardwareAcceleration() { this.softwareRendering = true; },
  };
}

test('Windows developer cache and profile are isolated and consistently reused', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'equiphub-profile-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = fakeApp(root);
  const options = { platform: 'win32', env: { LOCALAPPDATA: root } };
  const first = configureDevelopmentProfile(app, options);
  assert.deepEqual(app.paths, first);
  assert.equal(app.softwareRendering, true);
  assert.equal(first.userData, path.join(root, 'EquipHub-Development', 'Profile'));
  assert.notEqual(first.userData, first.sessionData);
  assert.ok(fs.statSync(first.userData).isDirectory());
  assert.ok(fs.statSync(first.sessionData).isDirectory());
  fs.writeFileSync(path.join(first.userData, 'existing-session.enc'), 'test');
  const second = configureDevelopmentProfile(fakeApp(root), options);
  assert.deepEqual(second, first);
  assert.equal(fs.readFileSync(path.join(second.userData, 'existing-session.enc'), 'utf8'), 'test');
});

test('packaged app settings and existing login are not touched', () => {
  const app = fakeApp('unused', true);
  assert.equal(configureDevelopmentProfile(app), null);
  assert.deepEqual(app.paths, {});
  assert.equal(app.softwareRendering, undefined);
});

test('Windows developer can opt into GPU rendering and fall back to appData', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'equiphub-profile-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const app = fakeApp(root);
  const result = configureDevelopmentProfile(app, {
    platform: 'win32', env: { LOCALAPPDATA: 'not-absolute', EQUIPHUB_DEV_HARDWARE_ACCELERATION: '1' },
  });
  assert.equal(result.userData, path.join(root, 'EquipHub-Development', 'Profile'));
  assert.equal(app.softwareRendering, undefined);
});

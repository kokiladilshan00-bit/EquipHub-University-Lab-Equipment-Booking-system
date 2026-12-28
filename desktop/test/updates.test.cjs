'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createUpdateController, UPDATE_INTERVAL_MS } = require('../updates.cjs');
const { isTrustedUpdaterSender } = require('../security.cjs');
const logger = { error() {} };
const tick = () => new Promise(resolve => setImmediate(resolve));

class FakeUpdater extends EventEmitter {
  constructor() { super(); this.checks = 0; this.downloads = 0; this.installs = 0; }
  async checkForUpdates() {
    this.checks++;
    const info = { version: '1.0.9' };
    this.emit('update-available', info);
    return { isUpdateAvailable: true, updateInfo: info };
  }
  async downloadUpdate() {
    this.downloads++;
    this.emit('download-progress', { percent: 45.5 });
    await new Promise(resolve => { this.complete = resolve; });
    this.emit('update-downloaded', { version: '1.0.9' });
    return ['verified-installer.exe'];
  }
  quitAndInstall(silent, restart) { assert.equal(silent, false); assert.equal(restart, true); this.installs++; }
}

test('new release is discovered, downloaded once, and installed only after verification', async () => {
  const updater = new FakeUpdater();
  const states = [];
  const controller = createUpdateController({ updater, currentVersion:'1.0.8', packaged:true, onState:s=>states.push(s), logger });
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, true);
  assert.equal(updater.allowDowngrade, false);
  assert.equal(updater.allowPrerelease, false);
  assert.equal(controller.snapshot().status, 'idle');
  controller.install();
  assert.equal(updater.installs, 0);
  const a = controller.check(), b = controller.check();
  assert.equal(a, b);
  await a;
  await tick();
  assert.equal(updater.checks, 1);
  assert.equal(updater.downloads, 1);
  assert.equal(controller.snapshot().status, 'downloading');
  assert.equal(controller.snapshot().progress, 45.5);
  await controller.check();
  assert.equal(updater.checks, 1);
  const waiter = controller.download();
  assert.equal(updater.downloads, 1);
  controller.install();
  assert.equal(updater.installs, 0);
  updater.complete();
  await waiter;
  assert.equal(controller.snapshot().status,'downloaded');
  assert.equal(controller.snapshot().progress,100);
  assert.equal(controller.snapshot().latestVersion,'1.0.9');
  assert.ok(controller.snapshot().lastCheckedAt);
  assert.ok(states.some(s=>s.status==='available'));
  assert.ok(states.every((s,i)=>i===0||s.revision>states[i-1].revision));
  controller.install();
  controller.install();
  assert.equal(updater.installs,1);
  assert.equal(controller.snapshot().status,'installing');
  assert.equal(UPDATE_INTERVAL_MS,600000);
});
test('already current and retryable check failure do not advertise an update', async()=>{
  const updater=new FakeUpdater();
  let fail=true;
  updater.checkForUpdates=async()=>{
    if(fail)throw new Error('network error');
    updater.emit('update-not-available',{version:'1.0.8'});
    return {isUpdateAvailable:false};
  };
  const controller=createUpdateController({updater,currentVersion:'1.0.8',packaged:true,logger});
  await controller.check();
  assert.equal(controller.snapshot().status,'error');
  assert.ok(controller.snapshot().error);
  fail=false;
  await controller.check();
  assert.equal(controller.snapshot().status,'up-to-date');
  assert.equal(controller.snapshot().latestVersion,'1.0.8');
  assert.equal(updater.downloads,0);
});
test('download error can be retried without unlocking install',async()=>{
  const updater=new FakeUpdater();
  updater.downloadUpdate=async()=>{throw new Error('checksum mismatch')};
  const controller=createUpdateController({updater,currentVersion:'1.0.8',packaged:true,logger});
  await controller.check();await tick();
  assert.equal(controller.snapshot().status,'error');
  controller.install();assert.equal(updater.installs,0);
  updater.downloadUpdate=async()=>updater.emit('update-downloaded',{version:'1.0.9'});
  await controller.check();await tick();
  assert.equal(controller.snapshot().status,'downloaded');
});
test('development builds do not contact release feed',async()=>{
  const updater=new FakeUpdater();
  const controller=createUpdateController({updater,currentVersion:'1.0.0',packaged:false,logger});
  await controller.check();await controller.download();controller.install();
  assert.equal(controller.snapshot().status,'unsupported');
  assert.equal(updater.checks,0);assert.equal(updater.downloads,0);assert.equal(updater.installs,0);
});
test('update IPC only accepts the trusted primary app window main frame',()=>{
  const frame={url:'equiphub://app/settings/account'};
  const webContents={mainFrame:frame};
  const window={webContents,isDestroyed:()=>false};
  assert.equal(isTrustedUpdaterSender({sender:webContents,senderFrame:frame},window),true);
  assert.equal(isTrustedUpdaterSender({sender:{},senderFrame:frame},window),false);
  assert.equal(isTrustedUpdaterSender({sender:webContents,senderFrame:{url:frame.url}},window),false);
  frame.url='https://example.com';assert.equal(isTrustedUpdaterSender({sender:webContents,senderFrame:frame},window),false);
  assert.equal(isTrustedUpdaterSender({sender:webContents,senderFrame:null},window),false);
  assert.equal(isTrustedUpdaterSender({},null),false);
});

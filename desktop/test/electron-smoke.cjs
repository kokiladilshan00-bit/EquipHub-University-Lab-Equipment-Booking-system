'use strict';
// Runs only in CI/development, never bundled into the installer. Uses a fake
// release source, an actual Electron renderer and the production preload.
const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const { EventEmitter } = require('node:events');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHandler } = require('../transport.cjs');
const { createUpdateController } = require('../updates.cjs');
const { isTrustedUpdaterSender } = require('../security.cjs');
const { configureDevelopmentProfile } = require('../profile.cjs');
const profile = configureDevelopmentProfile(app);
assert.equal(app.getPath('userData'), profile.userData);
assert.equal(app.getPath('sessionData'), profile.sessionData);
app.commandLine.appendSwitch('disable-gpu');
protocol.registerSchemesAsPrivileged([{scheme:'equiphub',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);

class FakeUpdater extends EventEmitter {
  async checkForUpdates() {
    this.emit('update-available',{version:'1.0.8'});
    return {isUpdateAvailable:true,updateInfo:{version:'1.0.8'}};
  }
  async downloadUpdate() {
    this.emit('download-progress',{percent:47});
    await new Promise(resolve=>{this.complete=resolve});
    this.emit('update-downloaded',{version:'1.0.8'});
    return ['mock-verified.exe'];
  }
  quitAndInstall(silent,restart){assert.equal(silent,false);assert.equal(restart,true);this.installed=true;}
}
const timer=setTimeout(()=>{console.error('Electron smoke test timed out');app.exit(1)},45000);
const tick=()=>new Promise(resolve=>setTimeout(resolve,100));
async function waitFor(check,description) {
  for(let i=0;i<160;i++){if(await check())return;await tick();}
  throw new Error('Timed out: '+description);
}
app.whenReady().then(async()=>{
  const updater=new FakeUpdater();
  let win;
  const controller=createUpdateController({updater,currentVersion:'1.0.7',packaged:true,onState:state=>{
    if(win&&!win.isDestroyed())win.webContents.send('equiphub:updates:state',state);
  }});
  const actions={get:()=>controller.snapshot(),check:()=>controller.check(),download:()=>controller.download(),install:()=>controller.install()};
  for(const [action,fn] of Object.entries(actions)) ipcMain.handle('equiphub:updates:'+action,event=>{
    assert.equal(isTrustedUpdaterSender(event,win),true);
    return fn();
  });
  const profile={id:'smoke-admin',firebaseUid:null,fullName:'Smoke Test Admin',email:'preview@example.test',registrationNo:'ADM-001',department:'ICT',phone:'',role:'admin',accountStatus:'active',createdAt:new Date().toISOString()};
  protocol.handle('equiphub',createHandler({root:path.join(__dirname,'..','web'),base:'https://test.supabase.co/functions/v1/equiphub-api',gatewayKey:'mock-public-key',store:{get:()=>null,set:()=>{}},fetchImpl:async(url)=>{
    if(url.endsWith('/api/auth/me'))return Response.json({profile});
    if(url.endsWith('/api/notifications'))return Response.json({notifications:[],unreadCount:0});
    if(url.endsWith('/api/settings'))return Response.json({settings:{labName:'Demo Lab',labCode:'LAB-01',location:'Campus',operatingHours:'08:00–17:00',maxBookingHours:24,overdueGraceMinutes:30}});
    return Response.json({});
  }}));
  win=new BrowserWindow({show:false,width:1280,height:850,webPreferences:{preload:path.join(__dirname,'..','preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  const js=expression=>win.webContents.executeJavaScript(expression);
  const textIncludes=needle=>js('document.body.innerText.includes('+JSON.stringify(needle)+')');
  const clickButton=label=>js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(label)+')?.click()');
  const clickLink=label=>js('Array.from(document.querySelectorAll("a")).find(a=>a.textContent.trim()==='+JSON.stringify(label)+')?.click()');
  await win.loadURL('equiphub://app/settings/account');
  await waitFor(()=>textIncludes('Software updates'),'Account page');
  await waitFor(()=>textIncludes('v1.0.7'),'installed version');
  await clickButton('Check for updates');
  await waitFor(()=>js('document.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")==="47"'),'download progress');
  assert.equal(await js('Boolean(document.querySelector("a[aria-label=\'Software update available\']"))'),true);
  updater.complete();
  await waitFor(()=>textIncludes('Restart & install'),'install button');
  await clickLink('Laboratory');
  await waitFor(()=>textIncludes('Laboratory Settings'),'laboratory settings');
  await clickLink('Account');
  await waitFor(()=>textIncludes('Restart & install'),'restored update state');
  await clickButton('Restart & install');
  await waitFor(()=>Promise.resolve(updater.installed),'install action');
  console.log('Electron UI smoke test passed: account, installed version, availability, progress, navigation, restart action.');
  clearTimeout(timer);
  app.exit(0);
}).catch(error=>{console.error(error);clearTimeout(timer);app.exit(1);});

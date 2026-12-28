'use strict';
// Runs only in CI/development, never bundled into the installer. Uses a fake
// release source, an actual Electron renderer and the production preload.
const { app, BrowserWindow, ipcMain, protocol } = require('electron');
const { EventEmitter } = require('node:events');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { desktopWindowChrome } = require('../window-options.cjs');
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
const timer=setTimeout(()=>{console.error('Electron smoke test timed out');app.exit(1)},75000);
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
  // Test-only API fixture. The shipped application still uses the actual
  // Supabase proxy and authentication provider; no production code is replaced.
  let authenticated = false;
  let loginAttempts = 0;
  let pendingLogin = null;
  protocol.handle('equiphub',createHandler({root:path.join(__dirname,'..','web'),base:'https://test.supabase.co/functions/v1/equiphub-api',gatewayKey:'mock-public-key',store:{get:()=>null,set:()=>{}},fetchImpl:async(url, options)=>{
    const endpoint = new URL(url).pathname;
    if(endpoint.endsWith('/api/auth/me')) return authenticated ? Response.json({profile}) : Response.json({error:'Please sign in.'},{status:401});
    if(endpoint.endsWith('/api/auth/login')) {
      loginAttempts++;
      const input = JSON.parse(Buffer.from(options.body).toString('utf8'));
      assert.equal(input.email,'preview@example.test');
      if (input.password === 'wrong-password') return Response.json({error:'Invalid email or password.'},{status:401});
      assert.equal(input.password,'SmokeTestPassword!');
      await new Promise(resolve => { pendingLogin = resolve; });
      authenticated = true;
      return Response.json({profile});
    }
    if(endpoint.endsWith('/api/auth/logout')) { authenticated = false; return Response.json({ok:true}); }
    if(endpoint.endsWith('/api/notifications')) return Response.json({notifications:[],unreadCount:0});
    if(endpoint.endsWith('/api/settings')) return Response.json({settings:{labName:'Demo Lab',labCode:'LAB-01',location:'Campus',operatingHours:'08:00–17:00',maxBookingHours:24,overdueGraceMinutes:30}});
    if(endpoint.endsWith('/api/dashboard/summary')) return Response.json({stats:{totalEquipment:0,availableEquipment:0,pendingRequests:0,approvedBookings:0,issuedEquipment:0,overdueEquipment:0,damagedEquipment:0}});
    if(endpoint.endsWith('/api/bookings')) return Response.json({bookings:[]});
    if(endpoint.endsWith('/api/issues')) return Response.json({currentlyIssued:[]});
    return Response.json({});
  }}));
  win=new BrowserWindow({show:false,width:1280,height:850,...desktopWindowChrome(),webPreferences:{preload:path.join(__dirname,'..','preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  const js=expression=>win.webContents.executeJavaScript(expression);
  const textIncludes=needle=>js('document.body.innerText.includes('+JSON.stringify(needle)+')');
  const clickButton=label=>js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==='+JSON.stringify(label)+')?.click()');
  const clickLink=label=>js('Array.from(document.querySelectorAll("a")).find(a=>a.textContent.trim()==='+JSON.stringify(label)+')?.click()');
  const fill=(id,value)=>js(`(() => { const field=document.getElementById(${JSON.stringify(id)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,${JSON.stringify(value)}); field.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await win.loadURL('equiphub://app/login');
  await waitFor(()=>textIncludes('Welcome back'),'redesigned login');
  await waitFor(()=>textIncludes('EquipHub v1.0.7'),'signed-out version');
  await js('document.fonts.ready.then(() => true)');
  assert.equal(await js('document.fonts.check("14px Inter")'),true);
  await waitFor(()=>js('document.querySelector(".auth-brand-photo").complete && document.querySelector(".auth-brand-photo").naturalWidth > 0'),'bundled lab photograph');
  assert.equal(await textIncludes('University of Vavuniya'),true);
  assert.equal(await textIncludes('Continue with University Google Account'),false);
  assert.equal(await js('document.querySelector("label[for=login-email]")?.textContent'), 'University Email');
  assert.equal(await js('document.querySelector("label[for=login-password]")?.textContent'), 'Password');
  if(process.platform==='win32') {
    assert.equal(await js('!!document.querySelector(".desktop-titlebar")'),true);
    assert.equal(await js('!!navigator.windowControlsOverlay'),true);
  }
  const screenshots=path.join(__dirname,'..','test-screenshots');
  fs.mkdirSync(screenshots,{recursive:true});
  win.show();
  await tick();
  fs.writeFileSync(path.join(screenshots,'login-desktop.png'),(await win.webContents.capturePage()).toPNG());
  win.setSize(800,600);
  await waitFor(()=>js('getComputedStyle(document.querySelector(".auth-brand-panel")).display === "none"'),'compact layout');
  assert.equal(await js('document.querySelector(".desktop-viewport") ? document.querySelector(".desktop-viewport").scrollWidth <= document.querySelector(".desktop-viewport").clientWidth + 1 : document.documentElement.scrollWidth <= innerWidth + 1'),true);
  await tick();
  fs.writeFileSync(path.join(screenshots,'login-compact.png'),(await win.webContents.capturePage()).toPNG());
  win.setSize(1280,850);
  await waitFor(()=>js('getComputedStyle(document.querySelector(".auth-brand-panel")).display !== "none"'),'desktop layout restored');

  await clickLink('Forgot password?');
  await waitFor(()=>textIncludes('Enter reset code'),'password recovery route');
  await clickLink('Enter reset code');
  await waitFor(()=>textIncludes('Reset password'),'reset password route');
  await clickLink('Back to Sign In');
  await waitFor(()=>textIncludes('Welcome back'),'return from recovery');
  await clickLink('Create account');
  await waitFor(()=>textIncludes('Create your account'),'registration route');
  await clickLink('Sign in');
  await waitFor(()=>textIncludes('Welcome back'),'return from registration');

  await clickButton('Sign In');
  await waitFor(()=>textIncludes('Enter your email address.'),'required field validation');
  assert.equal(loginAttempts,0);
  assert.equal(await js('document.activeElement.id'),'login-email');
  await fill('login-email','not-an-email');
  await fill('login-password','wrong-password');
  await clickButton('Sign In');
  await waitFor(()=>textIncludes('Enter a valid email address.'),'email format validation');
  assert.equal(loginAttempts,0);
  await js('document.querySelector("[aria-label=\'Show password\']").click()');
  assert.equal(await js('document.getElementById("login-password").type'),'text');
  await js('document.querySelector("[aria-label=\'Hide password\']").click()');
  assert.equal(await js('document.getElementById("login-password").type'),'password');
  await fill('login-email','preview@example.test');
  await clickButton('Sign In');
  await waitFor(()=>textIncludes('Invalid email or password.'),'actual API error displayed');
  assert.equal(loginAttempts,1);

  // Check/download updates directly from the login footer, with the existing IPC bridge.
  await clickButton('Check for updates');
  await waitFor(()=>js('document.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")==="47"'),'login footer download progress');
  await fill('login-password','SmokeTestPassword!');
  await clickButton('Sign In');
  await waitFor(()=>js('document.querySelector("button[type=submit]")?.disabled === true'),'sign-in loading and disabled state');
  await waitFor(()=>Promise.resolve(typeof pendingLogin==='function'),'real login call received');
  pendingLogin();
  await waitFor(()=>js('location.pathname==="/admin"'),'admin redirect');
  assert.equal(loginAttempts,2);
  await win.loadURL('equiphub://app/settings/account');
  await waitFor(()=>textIncludes('Software updates'),'Account page');
  await waitFor(()=>textIncludes('v1.0.7'),'installed version');
  await waitFor(()=>js('document.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow")==="47"'),'account download progress');
  assert.equal(await js('Boolean(document.querySelector("a[aria-label=\'Software update available\']"))'),true);
  updater.complete();
  await waitFor(()=>textIncludes('Restart & install'),'install button');
  await clickLink('Laboratory');
  await waitFor(()=>textIncludes('Laboratory Settings'),'laboratory settings');
  await clickLink('Account');
  await waitFor(()=>textIncludes('Restart & install'),'restored update state');
  await clickButton('Restart & install');
  await waitFor(()=>Promise.resolve(updater.installed),'install action');
  console.log('Electron UI smoke test passed: responsive branded login, validation, password toggle, recovery and registration links, API error, loading, role redirect, real updater IPC, and installation action.');
  clearTimeout(timer);
  app.exit(0);
}).catch(error=>{console.error(error);clearTimeout(timer);app.exit(1);});

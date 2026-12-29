'use strict';
// Capture the unchanged production React/Electron UI against the real Express API
// and a fresh PostgreSQL database seeded with synthetic demo records.
const {app,BrowserWindow,protocol,ipcMain}=require('electron');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const assert=require('node:assert/strict');
const {createHandler}=require('../transport.cjs');
const {createUpdateController}=require('../updates.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'equiphub-expo-'));
app.setPath('userData',root);app.commandLine.appendSwitch('disable-gpu');
protocol.registerSchemesAsPrivileged([{scheme:'equiphub',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const timer=setTimeout(()=>{console.error('Expo capture timed out');app.exit(1)},100000);
app.whenReady().then(async()=>{
  const out=path.join(__dirname,'..','expo-captures');fs.mkdirSync(out,{recursive:true});
  let token=null;
  protocol.handle('equiphub',createHandler({root:path.join(__dirname,'..','web'),base:'https://test.supabase.co/functions/v1/equiphub-api',gatewayKey:'ci-only',store:{get:()=>token,set:v=>{token=v;}},fetchImpl:async(url,options)=>{
    const incoming=new URL(url);const index=incoming.pathname.indexOf('/api/');
    if(index===-1)throw new Error('Unexpected path');
    const headers=new Headers(options.headers);headers.delete('authorization');headers.delete('apikey');
    return fetch('http://127.0.0.1:3001'+incoming.pathname.slice(index)+incoming.search,{...options,headers});
  }}));
  const updater=createUpdateController({updater:null,packaged:false,currentVersion:'1.0.14',onState:()=>{}});
  const actions={get:()=>updater.snapshot(),check:()=>updater.check(),download:()=>updater.download(),install:()=>updater.install()};
  for(const [action,fn] of Object.entries(actions))ipcMain.handle('equiphub:updates:'+action,()=>fn());
  const win=new BrowserWindow({show:true,width:1440,height:960,webPreferences:{preload:path.join(__dirname,'..','preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  const js=x=>win.webContents.executeJavaScript(x);
  const waitFor=async(x,d)=>{for(let i=0;i<100;i++){if(await js(x))return;await delay(100)}throw new Error('Timed out: '+d);};
  const includes=t=>'document.body.innerText.includes('+JSON.stringify(t)+')';
  const fill=(id,value)=>js(`(()=>{let field=document.getElementById(${JSON.stringify(id)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,${JSON.stringify(value)});field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const capture=async(file)=>{await js('document.fonts.ready.then(()=>true)');await delay(700);const image=await win.webContents.capturePage();assert.ok(!image.isEmpty());fs.writeFileSync(path.join(out,file+'.png'),image.toPNG());console.log('Captured '+file);};
  const page=async(route,title,file)=>{await win.loadURL('equiphub://app'+route);await waitFor(includes(title),title);await delay(1000);await capture(file);};
  const login=async(email,expected)=>{await waitFor(includes('Welcome back'),'login');await fill('login-email',email);await fill('login-password',process.env.EXPO_CAPTURE_PASSWORD);await js('document.querySelector("button[type=submit]").click()');await waitFor('location.pathname==='+JSON.stringify(expected),'role redirect '+expected);};
  await page('/login','Welcome back','01-login');
  await login('demo-student-one@example.test','/dashboard');
  await page('/dashboard','Student Laboratory Dashboard','02-student-dashboard');
  await page('/equipment','Equipment Catalogue','03-equipment-catalogue');
  await page('/book','Request Equipment Booking','04-booking');
  await js(`(()=>{const textarea=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(textarea,'ICT Expo demonstration reservation');textarea.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await delay(250);
  if(await js('!document.querySelector("button[type=submit]").disabled')) {
    await capture('04b-booking-filled');
    await js('document.querySelector("button[type=submit]").click()');
    await waitFor('location.pathname==="/bookings"','real booking submission');
    await waitFor(includes('ICT Expo demonstration reservation'),'booking saved');
    await capture('05a-new-booking-confirmed');
  }
  await page('/bookings','My Bookings','05-my-bookings');
  await page('/calendar','Booking Calendar','06-calendar');
  await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Logout").click()');
  await waitFor(includes('Welcome back'),'logout');
  await login('demo-admin@example.test','/admin');
  await win.loadURL('equiphub://app/admin');
  await waitFor(includes('Laboratory dashboard'),'redesigned admin dashboard');
  await waitFor('document.querySelector(".dash-ring-center strong")?.textContent !== "—" && !!document.querySelector(".dash-ring-center strong")','live inventory chart');
  await delay(1000);await capture('07-admin-dashboard');
  await js('document.querySelector("[aria-label=\\'Switch to dark mode\\']").click()');
  await waitFor('document.querySelector(".equip-workspace")?.dataset.theme==="dark"','dark mode');
  await capture('07b-admin-dark');
  await js('document.querySelector("[aria-label=\\'Switch to light mode\\']").click()');
  await waitFor('document.querySelector(".equip-workspace")?.dataset.theme==="light"','light mode');
  await page('/admin/equipment','Equipment Management','08-inventory');
  await page('/admin/approvals','Booking Approvals','09-approvals');
  await page('/admin/issues','Issue Equipment','10-issue');
  await page('/admin/returns','Return','11-return');
  await page('/admin/damage','Damage Reports','12-damage');
  await page('/settings/account','Software updates','13-account-updates');
  clearTimeout(timer);app.exit(0);
}).catch(err=>{console.error(err);clearTimeout(timer);app.exit(1)});

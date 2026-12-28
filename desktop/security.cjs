'use strict';
const ORIGIN='equiphub://app';
function isTrustedUrl(value, origin=ORIGIN) {
  try {
    const url=new URL(value);
    return origin===ORIGIN && url.protocol==='equiphub:' && url.hostname==='app' && !url.username&&!url.password&&!url.port;
  } catch { return false; }
}
function isExternalHttps(value) {
  try {const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
}
function getApiBase(value) {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||
     !u.hostname.endsWith('.supabase.co')||!/^\/functions\/v1\/[a-z0-9-]+$/.test(u.pathname))
    throw new Error('Invalid EquipHub API URL');
  return u.href;
}
function apiTarget(base,value) {
  if(!isTrustedUrl(value)) throw new Error('Untrusted URL');
  const url=new URL(value);
  if(!url.pathname.startsWith('/api/')) throw new Error('Not an API route');
  return new URL(getApiBase(base)+url.pathname+url.search).href;
}
// Reject messages from remote pages, child frames and other windows.
function isTrustedUpdaterSender(event, window) {
  if (!window || window.isDestroyed() || !event || event.sender !== window.webContents) return false;
  const frame = event.senderFrame;
  return Boolean(frame && frame === window.webContents.mainFrame && isTrustedUrl(frame.url));
}
module.exports={ORIGIN,isTrustedUrl,isExternalHttps,getApiBase,apiTarget,isTrustedUpdaterSender};

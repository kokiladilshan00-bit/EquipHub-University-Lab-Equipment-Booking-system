'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {apiTarget,isTrustedUrl}=require('./security.cjs');
const COOKIE='__Host-equiphub_session';
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'";
const isToken=token=>typeof token==='string'&&/^[a-f0-9]{64}$/.test(token);
function parseSessionCookie(values) {
  for(const value of values){
    const match=new RegExp('^'+COOKIE+'=([^;]*)','i').exec(value);
    if(match) return isToken(match[1])?match[1]:null;
  }
  return undefined;
}
function createSessionStore(file,safeStorage){
  let token=null;
  try{if(safeStorage.isEncryptionAvailable()){const value=safeStorage.decryptString(fs.readFileSync(file));if(isToken(value))token=value;}}catch{}
  return {
    get:()=>token,
    set(value){
      token=isToken(value)?value:null;
      if(!token){try{fs.rmSync(file,{force:true});}catch{}return;}
      if(!safeStorage.isEncryptionAvailable())return;
      try{
        fs.mkdirSync(path.dirname(file),{recursive:true});
        fs.writeFileSync(file+'.tmp',safeStorage.encryptString(token),{mode:0o600});
        fs.renameSync(file+'.tmp',file);
      }catch(error){console.error('Could not persist EquipHub session:',error.message);}
    }
  };
}
function json(status,error){return Response.json({error},{status,headers:{'Cache-Control':'no-store'}});}
function createHandler({root,base,gatewayKey,store,fetchImpl=fetch}){
  const rootPath=path.resolve(root);
  return async request=>{
    if(!isTrustedUrl(request.url))return json(403,'Untrusted request.');
    const u=new URL(request.url);
    if(u.pathname.startsWith('/api/')){
      const method=request.method.toUpperCase();
      if(!['GET','HEAD','POST','PATCH','PUT','DELETE'].includes(method))return json(405,'Invalid method.');
      try{
        const headers=new Headers({Authorization:'Bearer '+gatewayKey,apikey:gatewayKey,Accept:request.headers.get('accept')||'*/*'});
        if(store.get())headers.set('Cookie',COOKIE+'='+store.get());
        const contentType=request.headers.get('content-type');
        if(contentType)headers.set('Content-Type',contentType);
        let body;
        if(!['GET','HEAD'].includes(method)){
          body=await request.arrayBuffer();
          if(body.byteLength>5*1024*1024)return json(413,'Request too large.');
        }
        const response=await fetchImpl(apiTarget(base,request.url),{method,headers,body,redirect:'error',signal:AbortSignal.timeout(45000)});
        const setCookies=response.headers.getSetCookie?response.headers.getSetCookie():[response.headers.get('set-cookie')||''];
        const next=parseSessionCookie(setCookies);
        if(next!==undefined)store.set(next);
        if(u.pathname==='/api/auth/logout'&&response.ok)store.set(null);
        const outgoing=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        for(const n of ['content-type','content-disposition']){const v=response.headers.get(n);if(v)outgoing.set(n,v);}
        return new Response(response.body,{status:response.status,headers:outgoing});
      }catch(error){console.error('EquipHub API request failed:',error.message);return json(503,'Cannot connect to EquipHub. Check your internet connection and try again.');}
    }
    if(request.method!=='GET'&&request.method!=='HEAD')return json(405,'Invalid method.');
    try{
      let decoded=decodeURIComponent(u.pathname);
      if(decoded.includes('\\')||decoded.includes('\0'))return json(404,'Not found.');
      let file=path.resolve(rootPath,'.'+decoded);
      if(file!==rootPath&&!file.startsWith(rootPath+path.sep))return json(404,'Not found.');
      if(!path.extname(file)||file===rootPath)file=path.join(rootPath,'index.html');
      const type=MIME[path.extname(file).toLowerCase()];
      if(!type)return json(404,'Not found.');
      const data=await fs.promises.readFile(file);
      return new Response(request.method==='HEAD'?null:data,{headers:{'Content-Type':type,'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}});
    }catch{return json(404,'File not found.');}
  };
}
module.exports={createSessionStore,createHandler,parseSessionCookie};

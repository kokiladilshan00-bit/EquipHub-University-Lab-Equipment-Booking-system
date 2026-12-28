'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHandler,createSessionStore,parseSessionCookie}=require('../transport.cjs');
const token='a'.repeat(64),base='https://example.supabase.co/functions/v1/equiphub-api';
test('stores only valid server session cookies and removes on expiration',()=>{
  assert.equal(parseSessionCookie(['__Host-equiphub_session='+token+'; Secure; HttpOnly']),token);
  assert.equal(parseSessionCookie(['__Host-equiphub_session=; Max-Age=0']),null);
  assert.equal(parseSessionCookie(['other=x']),undefined);
});
test('bundled SPA, API routing, encrypted persisted session and logout',async()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'equiphub-test-'));
  try{
    fs.writeFileSync(path.join(tmp,'index.html'),'<html>EquipHub</html>');
    const file=path.join(tmp,'session.enc');
    const encryption={isEncryptionAvailable:()=>true,encryptString:v=>Buffer.from('encrypted:'+v),decryptString:v=>v.toString().slice(10)};
    let store=createSessionStore(file,encryption);
    let handler=createHandler({root:tmp,base,gatewayKey:'test-public-gateway',store,fetchImpl:async (url,options)=>{
      assert.equal(options.headers.get('authorization'),'Bearer test-public-gateway');
      if(url.endsWith('/login'))return new Response('{"profile":{"role":"admin"}}',{headers:{'set-cookie':'__Host-equiphub_session='+token+'; Secure; HttpOnly','content-type':'application/json'}});
      assert.equal(options.headers.get('cookie'),'__Host-equiphub_session='+token);
      return Response.json({ok:true});
    }});
    const frontend=await handler(new Request('equiphub://app/admin'));
    assert.equal(frontend.status,200);
    assert.match(await frontend.text(),/EquipHub/);
    assert.match(frontend.headers.get('content-security-policy'),/script-src 'self'/);
    const login=await handler(new Request('equiphub://app/api/auth/login',{method:'POST',body:'{}',headers:{'content-type':'application/json'}}));
    assert.equal(login.status,200);assert.equal(login.headers.get('set-cookie'),null);
    assert.equal(store.get(),token);
    store=createSessionStore(file,encryption);
    assert.equal(store.get(),token);
    handler=createHandler({root:tmp,base,gatewayKey:'test-public-gateway',store,fetchImpl:async(url,opts)=>{
      assert.equal(opts.headers.get('cookie'),'__Host-equiphub_session='+token);return Response.json({ok:true});
    }});
    assert.equal((await handler(new Request('equiphub://app/api/auth/me'))).status,200);
    assert.equal((await handler(new Request('equiphub://app/api/auth/logout',{method:'POST'}))).status,200);
    assert.equal(store.get(),null);assert.equal(fs.existsSync(file),false);
    assert.equal((await handler(new Request('equiphub://other/api/health'))).status,403);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});

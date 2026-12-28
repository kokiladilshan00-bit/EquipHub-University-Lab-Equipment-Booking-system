'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ORIGIN,isTrustedUrl,isExternalHttps,getApiBase,apiTarget}=require('../security.cjs');
const base='https://example.supabase.co/functions/v1/equiphub-api';
test('local packaged application is the only trusted origin',()=>{
  assert.equal(isTrustedUrl(ORIGIN+'/dashboard'),true);
  for(const url of ['equiphub://app.evil.example/','https://app/','equiphub://user@app/','file:///tmp/test','javascript:alert(1)'])assert.equal(isTrustedUrl(url),false);
});
test('external navigation rejects dangerous schemes and credentials',()=>{
  assert.equal(isExternalHttps('https://example.com/path'),true);
  for(const url of ['file:///etc/passwd','javascript:x','http://example.com','https://user:pass@example.com'])assert.equal(isExternalHttps(url),false);
});
test('API proxy has a fixed Supabase destination',()=>{
  assert.equal(apiTarget(base,ORIGIN+'/api/bookings?q=1'),base+'/api/bookings?q=1');
  for(const url of ['http://example.supabase.co/functions/v1/a','https://example.com/functions/v1/a','https://x.supabase.co/functions/v1/a?x=1'])assert.throws(()=>getApiBase(url));
  assert.throws(()=>apiTarget(base,'https://evil.example/api/health'));
  assert.throws(()=>apiTarget(base,ORIGIN+'/index.html'));
});

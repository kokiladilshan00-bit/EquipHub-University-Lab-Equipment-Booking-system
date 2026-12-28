'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getAppOrigin, isTrustedUrl, isExternalHttps } = require('../security.cjs');
const origin = getAppOrigin('https://equip-hub-university-lab-equipment.vercel.app');
test('only the configured HTTPS origin is trusted', () => {
  assert.equal(isTrustedUrl(origin + '/dashboard', origin), true);
  for (const url of ['http://equip-hub-university-lab-equipment.vercel.app', origin + '.evil.example', 'file:///tmp/test', 'javascript:alert(1)', 'https://example.com']) assert.equal(isTrustedUrl(url, origin), false);
});
test('external navigation rejects dangerous schemes and credentials', () => {
  assert.equal(isExternalHttps('https://example.com/path'), true);
  for (const url of ['file:///etc/passwd', 'javascript:x', 'http://example.com', 'https://user:pass@example.com']) assert.equal(isExternalHttps(url), false);
});
test('server configuration must be a secure origin', () => {
  for (const url of ['http://example.com', 'https://example.com/path', 'https://user@example.com', 'https://example.com?x=1']) assert.throws(() => getAppOrigin(url));
});

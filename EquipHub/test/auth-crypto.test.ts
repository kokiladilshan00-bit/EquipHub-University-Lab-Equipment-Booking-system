import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, signSessionToken, verifySessionToken, hashResetToken } from '../src/lib/auth-crypto.ts';
process.env.SESSION_SECRET = 'test-secret-32-characters-or-longer';
test('passwords are salted, verified, and never stored as plaintext', () => {
  const first = hashPassword('sample-password');
  const second = hashPassword('sample-password');
  assert.notEqual(first, second);
  assert.equal(verifyPassword('sample-password', first), true);
  assert.equal(verifyPassword('wrong', first), false);
  assert.equal(verifyPassword('sample-password', null), false);
});
test('signed session rejects tampering and expiration', () => {
  const token = signSessionToken('test-user', 'test@example.com');
  assert.equal(verifySessionToken(token)?.sub, 'test-user');
  assert.equal(verifySessionToken(token + 'a'), null);
  assert.equal(verifySessionToken(signSessionToken('x', 'x@example.com', -1)), null);
});
test('reset tokens are stored as hashes', () => {
  assert.equal(hashResetToken('test').length, 64);
  assert.notEqual(hashResetToken('test'), 'test');
});

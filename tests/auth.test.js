import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.js';
import {
  hashPassword,
  verifyPassword,
  validatePassword,
  validateName,
  createUser,
  findUserByEmail,
  updatePassword,
  createSession,
  getAuth,
  destroySession,
  destroyUserSessions,
  verifyCsrf,
  loginThrottleKey,
  isLoginBlocked,
  recordLoginFailure,
  clearLoginFailures,
  retryAfterSeconds,
} from '../src/auth.js';

function makeUser(db, overrides = {}) {
  return createUser(db, {
    email: 'sam@example.com',
    name: 'Sam Rivera',
    password: 'ledger123',
    ...overrides,
  });
}

test('passwords hash with scrypt and verify correctly', () => {
  const stored = hashPassword('correct horse 9');
  assert.match(stored, /^scrypt\$16384\$8\$1\$/);
  assert.notEqual(stored, hashPassword('correct horse 9'), 'salts should differ');
  assert.equal(verifyPassword('correct horse 9', stored), true);
  assert.equal(verifyPassword('wrong password', stored), false);
  assert.equal(verifyPassword('anything', 'garbage'), false);
});

test('password and name validation explains requirements', () => {
  assert.match(validatePassword('short1'), /at least 8/);
  assert.match(validatePassword('onlyletters'), /letter and one number/);
  assert.match(validatePassword('12345678'), /letter and one number/);
  assert.equal(validatePassword('ledger123'), null);
  assert.match(validateName('A'), /enter your name/);
  assert.equal(validateName('  Sam Rivera  '), null);
});

test('users are stored with normalized email and can be looked up case-insensitively', () => {
  const db = createDatabase(':memory:');
  const user = makeUser(db, { email: '  Sam@Example.COM ' });
  assert.equal(user.email, 'sam@example.com');
  assert.equal(user.name, 'Sam Rivera');
  assert.equal(user.is_demo, 0);
  assert.equal(findUserByEmail(db, 'SAM@example.com').id, user.id);
  assert.equal(findUserByEmail(db, 'nobody@example.com'), undefined);
});

test('updating a password invalidates the old one', () => {
  const db = createDatabase(':memory:');
  const user = makeUser(db);
  updatePassword(db, user.id, 'brandnew99');
  const updated = findUserByEmail(db, user.email);
  assert.equal(verifyPassword('brandnew99', updated.password_hash), true);
  assert.equal(verifyPassword('ledger123', updated.password_hash), false);
});

test('sessions round-trip and expose the owning user', () => {
  const db = createDatabase(':memory:');
  const user = makeUser(db);
  const { token, csrfToken, expiresAt } = createSession(db, user.id);
  assert.equal(typeof token, 'string');
  assert.equal(typeof csrfToken, 'string');
  assert.ok(new Date(expiresAt).getTime() > Date.now());

  const auth = getAuth(db, token);
  assert.equal(auth.user.id, user.id);
  assert.equal(auth.user.email, user.email);
  assert.equal(auth.csrfToken, csrfToken);

  assert.equal(getAuth(db, 'not-a-real-token'), null);
  assert.equal(getAuth(db, ''), null);

  destroySession(db, auth.sessionId);
  assert.equal(getAuth(db, token), null);
});

test('expired sessions are deleted on lookup', () => {
  const db = createDatabase(':memory:');
  const user = makeUser(db);
  const { token } = createSession(db, user.id, { days: -1 });
  assert.equal(getAuth(db, token), null);
  const count = db.prepare('SELECT COUNT(*) AS count FROM sessions').get().count;
  assert.equal(count, 0);
});

test('destroyUserSessions can preserve the current session', () => {
  const db = createDatabase(':memory:');
  const user = makeUser(db);
  const first = createSession(db, user.id);
  const second = createSession(db, user.id);
  const current = getAuth(db, first.token);

  destroyUserSessions(db, user.id, { exceptSessionId: current.sessionId });
  assert.ok(getAuth(db, first.token));
  assert.equal(getAuth(db, second.token), null);
});

test('CSRF comparison is constant-time and rejects empties', () => {
  assert.equal(verifyCsrf('abc123', 'abc123'), true);
  assert.equal(verifyCsrf('abc123', 'abc124'), false);
  assert.equal(verifyCsrf('', ''), false);
  assert.equal(verifyCsrf('abc', null), false);
  assert.equal(verifyCsrf(null, 'abc'), false);
});

test('login throttling blocks after repeated failures and clears on success', () => {
  const key = loginThrottleKey('203.0.113.9', 'SAM@example.com');
  assert.equal(key, '203.0.113.9|sam@example.com');
  clearLoginFailures(key);
  assert.equal(isLoginBlocked(key), false);

  for (let attempt = 0; attempt < 8; attempt += 1) recordLoginFailure(key);
  assert.equal(isLoginBlocked(key), true);
  assert.ok(retryAfterSeconds(key) > 0);

  clearLoginFailures(key);
  assert.equal(isLoginBlocked(key), false);
  assert.equal(retryAfterSeconds(key), 0);
});

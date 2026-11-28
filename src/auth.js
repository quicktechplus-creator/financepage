import crypto from 'node:crypto';
import { config } from './config.js';
import { nowIso, normalizeEmail, randomToken, safeEqualStrings, sha256Hex } from './utils.js';

export const SESSION_COOKIE = 'ledgerly_session';
export const CSRF_COOKIE = 'ledgerly_csrf';
export const SESSION_MAX_AGE_SECONDS = config.sessionDays * 24 * 60 * 60;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT.keylen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    maxmem: 64 * 1024 * 1024,
  });
  return [
    'scrypt',
    SCRYPT.N,
    SCRYPT.r,
    SCRYPT.p,
    salt.toString('base64url'),
    hash.toString('base64url'),
  ].join('$');
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, N, r, p, saltB64, hashB64] = String(stored).split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64url');
    const expected = Buffer.from(hashB64, 'base64url');
    const actual = crypto.scryptSync(String(password), salt, expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    });
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8) return 'Use at least 8 characters.';
  if (value.length > 200) return 'That password is too long.';
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Include at least one letter and one number.';
  }
  return null;
}

export function validateName(name) {
  const value = String(name || '').trim();
  if (value.length < 2) return 'Please enter your name.';
  if (value.length > 80) return 'Please keep your name under 80 characters.';
  return null;
}

export function findUserByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(normalizeEmail(email));
}

export function findUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function createUser(db, { email, name, password, isDemo = false }) {
  const normalized = normalizeEmail(email);
  const now = nowIso();
  const result = db
    .prepare(
      `INSERT INTO users (email, name, password_hash, is_demo, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(normalized, String(name).trim(), hashPassword(password), isDemo ? 1 : 0, now);
  return findUserById(db, Number(result.lastInsertRowid));
}

export function updatePassword(db, userId, password) {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId);
}

export function createSession(db, userId, { days = config.sessionDays } = {}) {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(userId, sha256Hex(token), csrfToken, expiresAt, nowIso());
  return { token, csrfToken, expiresAt };
}

export function getAuth(db, token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.id AS session_id, s.csrf_token, s.expires_at,
              u.id AS user_id, u.email, u.name, u.is_demo, u.created_at AS user_created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256Hex(token));
  if (!row) return null;
  if (row.expires_at <= nowIso()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.session_id);
    return null;
  }
  return {
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
    user: {
      id: row.user_id,
      email: row.email,
      name: row.name,
      isDemo: Boolean(row.is_demo),
      createdAt: row.user_created_at,
    },
  };
}

export function destroySession(db, sessionId) {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

export function destroyUserSessions(db, userId, { exceptSessionId = null } = {}) {
  if (exceptSessionId) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(userId, exceptSessionId);
  } else {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}

export function verifyCsrf(expected, provided) {
  if (!expected || !provided) return false;
  return safeEqualStrings(expected, provided);
}

// --- Login throttling -------------------------------------------------------

const attempts = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function prune(now = Date.now()) {
  if (attempts.size < 500) return;
  for (const [key, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(key);
  }
}

export function loginThrottleKey(ip, email) {
  return `${ip || 'unknown'}|${normalizeEmail(email)}`;
}

export function isLoginBlocked(key) {
  const entry = attempts.get(key);
  if (!entry) return false;
  if (entry.resetAt <= Date.now()) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

export function recordLoginFailure(key) {
  const now = Date.now();
  prune(now);
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(key) {
  attempts.delete(key);
}

export function retryAfterSeconds(key) {
  const entry = attempts.get(key);
  if (!entry) return 0;
  return Math.max(0, Math.ceil((entry.resetAt - Date.now()) / 1000));
}

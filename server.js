import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './src/config.js';
import { getDb, cleanup } from './src/db.js';
import {
  HttpError,
  clearCookie,
  parseBody,
  parseCookies,
  redirect,
  safeJoin,
  securityHeaders,
  sendHtml,
  sendJson,
  sendText,
  serveFile,
  setCookie,
} from './src/http.js';
import {
  CSRF_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  clearLoginFailures,
  createSession,
  createUser,
  destroySession,
  destroyUserSessions,
  findUserByEmail,
  getAuth,
  hashPassword,
  isLoginBlocked,
  loginThrottleKey,
  recordLoginFailure,
  retryAfterSeconds,
  updatePassword,
  validateName,
  validatePassword,
  verifyCsrf,
  verifyPassword,
} from './src/auth.js';
import {
  isSafeRedirect,
  isValidEmail,
  normalizeEmail,
  nowIso,
  randomToken,
  todayIso,
} from './src/utils.js';
import { listCategories, listRules, createCategory, deleteCategory, createRule, deleteRule, CategoryError, recategorizeUncategorized, fallbackCategoryId } from './src/services/categories.js';
import { listTransactions, updateTransactionCategory, deleteTransaction, transactionCounts, deleteAllTransactions, exportTransactionsCsv, getUncategorizedCount } from './src/services/transactions.js';
import { getDashboardData } from './src/services/dashboard.js';
import { ImportError, prepareImport, saveDraft, previewPayload, getDraftPreview, commitDraft, importBuffer } from './src/services/import.js';
import { SAMPLE_FILES, getSample, samplePath, importSample } from './src/services/samples.js';
import { ensureDemoUser, resetDemoData } from './src/services/demo.js';
import { appLayout } from './src/views/layout.js';
import { loginPage, registerPage } from './src/views/auth.js';
import { landingPage } from './src/views/landing.js';
import { dashboardPage } from './src/views/dashboard.js';
import { transactionsPage } from './src/views/transactions.js';
import { importPage, importPreviewPage } from './src/views/import.js';
import { categoriesPage } from './src/views/categories.js';
import { settingsPage } from './src/views/settings.js';
import { errorPage } from './src/views/error.js';
import { noticeFor } from './src/views/notices.js';

const db = getDb();

function compileRoute(pattern) {
  const keys = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^${source}/?$`), keys };
}

const routes = [];
function route(method, pattern, handler) {
  routes.push({ method, ...compileRoute(pattern), handler });
}

function clientIp(req) {
  return req.socket?.remoteAddress || 'unknown';
}

function queryOf(req) {
  return new URL(req.url, 'http://localhost');
}

function noticeFrom(req) {
  return noticeFor(queryOf(req).searchParams);
}

function renderApp(req, res, view, status = 200) {
  const notice = view.notice !== undefined ? view.notice : noticeFrom(req);
  const { notice: _ignored, ...rest } = view;
  sendHtml(
    res,
    status,
    appLayout({
      user: req.auth.user,
      csrf: req.csrf,
      notice,
      ...rest,
    }),
  );
}

function renderError(res, status, title, message, user = null) {
  sendHtml(res, status, errorPage({ status, title, message, user }));
}

function requireAuth(req, res) {
  if (req.auth) return true;
  const next = req.url && req.url.startsWith('/') ? req.url : '/dashboard';
  redirect(res, `/login?next=${encodeURIComponent(next)}`);
  return false;
}

function checkCsrf(req, res, body) {
  const provided = req.headers['x-csrf-token'] || body?._csrf || '';
  const expected = req.auth?.csrfToken || req.cookies[CSRF_COOKIE] || '';
  if (!verifyCsrf(expected, provided)) {
    renderError(res, 403, 'Request expired', 'Your security token was missing or stale. Go back, refresh the page, and try again.', req.auth?.user || null);
    return false;
  }
  return true;
}

function startSession(userId, res) {
  const session = createSession(db, userId);
  setCookie(res, SESSION_COOKIE, session.token, { maxAge: SESSION_MAX_AGE_SECONDS });
  return session;
}

function withQuery(url, key, value) {
  const parsed = new URL(url, 'http://local');
  parsed.searchParams.set(key, value);
  return `${parsed.pathname}${parsed.search}`;
}

function parseId(value) {
  const id = Number.parseInt(String(value || ''), 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function renderLogin(req, res, { status = 200, error = null, email = '', next = '/dashboard' } = {}) {
  const page = loginPage({ csrf: req.csrf, next, email, error, demoMode: config.demoMode });
  sendHtml(res, status, page);
}

function renderRegister(req, res, { status = 200, error = null, name = '', email = '' } = {}) {
  const page = registerPage({ csrf: req.csrf, name, email, error, demoMode: config.demoMode });
  sendHtml(res, status, page);
}

function categoriesView(req, { error = null } = {}) {
  const user = req.auth.user;
  return categoriesPage({
    user,
    csrf: req.csrf,
    categories: listCategories(db, user.id),
    rules: listRules(db, user.id),
    error,
  });
}

function importView(req, { error = null, batch = null } = {}) {
  return importPage({
    user: req.auth.user,
    csrf: req.csrf,
    samples: SAMPLE_FILES,
    batch,
    error,
  });
}

function settingsView(req, { error = null } = {}) {
  const user = req.auth.user;
  const stats = transactionCounts(db, user.id);
  let dbSize = 'local SQLite file';
  try {
    const bytes = fs.statSync(config.dbPath).size;
    dbSize = bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  } catch {
    // Ignore.
  }
  return settingsPage({
    user,
    csrf: req.csrf,
    stats,
    uncategorizedCount: getUncategorizedCount(db, user.id),
    error,
    meta: { nodeVersion: process.version, dbSize },
  });
}

// --- Public pages -----------------------------------------------------------

route('GET', '/', (req, res) => {
  if (req.auth) {
    redirect(res, '/dashboard');
    return;
  }
  sendHtml(res, 200, landingPage({ csrf: req.csrf, demoMode: config.demoMode }));
});

route('GET', '/login', (req, res) => {
  if (req.auth) {
    redirect(res, '/dashboard');
    return;
  }
  const next = isSafeRedirect(queryOf(req).searchParams.get('next') || '/dashboard');
  renderLogin(req, res, { next });
});

route('POST', '/login', (req, res) => {
  const body = req.body || {};
  if (!checkCsrf(req, res, body)) return;
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const next = isSafeRedirect(body.next || '/dashboard');
  const key = loginThrottleKey(clientIp(req), email);
  if (isLoginBlocked(key)) {
    const seconds = retryAfterSeconds(key);
    renderLogin(req, res, {
      status: 429,
      error: `Too many attempts. Try again in ${Math.max(1, Math.ceil(seconds / 60))} minute${seconds > 60 ? 's' : ''}.`,
      email,
      next,
    });
    return;
  }
  if (!isValidEmail(email) || !password) {
    renderLogin(req, res, { status: 400, error: 'Enter your email and password.', email, next });
    return;
  }
  const user = findUserByEmail(db, email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    recordLoginFailure(key);
    renderLogin(req, res, { status: 401, error: 'That email and password combination did not work.', email, next });
    return;
  }
  clearLoginFailures(key);
  startSession(user.id, res);
  redirect(res, next);
});

route('GET', '/register', (req, res) => {
  if (req.auth) {
    redirect(res, '/dashboard');
    return;
  }
  renderRegister(req, res);
});

route('POST', '/register', (req, res) => {
  const body = req.body || {};
  if (!checkCsrf(req, res, body)) return;
  const name = String(body.name || '').trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const confirm = String(body.confirm || '');
  const nameError = validateName(name);
  if (nameError) {
    renderRegister(req, res, { status: 400, error: nameError, name, email });
    return;
  }
  if (!isValidEmail(email)) {
    renderRegister(req, res, { status: 400, error: 'Enter a valid email address.', name, email });
    return;
  }
  const passwordError = validatePassword(password);
  if (passwordError) {
    renderRegister(req, res, { status: 400, error: passwordError, name, email });
    return;
  }
  if (password !== confirm) {
    renderRegister(req, res, { status: 400, error: 'The passwords do not match.', name, email });
    return;
  }
  if (body.terms !== '1') {
    renderRegister(req, res, { status: 400, error: 'Please acknowledge the self-hosting note.', name, email });
    return;
  }
  if (findUserByEmail(db, email)) {
    renderRegister(req, res, { status: 409, error: 'An account with that email already exists.', name, email });
    return;
  }
  try {
    const user = createUser(db, { email, name, password });
    startSession(user.id, res);
    redirect(res, '/dashboard?welcome=1');
  } catch (error) {
    console.error('[register]', error);
    renderRegister(req, res, { status: 500, error: 'Could not create the account. Please try again.', name, email });
  }
});

route('POST', '/logout', (req, res) => {
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth) {
    destroySession(db, req.auth.sessionId);
  }
  clearCookie(res, SESSION_COOKIE);
  redirect(res, '/');
});

route('POST', '/demo', (req, res) => {
  if (!config.demoMode) {
    renderError(res, 404, 'Demo not enabled', 'This instance has the demo turned off.', req.auth?.user || null);
    return;
  }
  if (!checkCsrf(req, res, req.body)) return;
  try {
    const user = ensureDemoUser(db);
    startSession(user.id, res);
    redirect(res, '/dashboard');
  } catch (error) {
    console.error('[demo]', error);
    renderError(res, 500, 'Demo unavailable', 'The demo account could not be prepared.', req.auth?.user || null);
  }
});

// --- Dashboard & ledger -----------------------------------------------------

route('GET', '/dashboard', (req, res) => {
  if (!requireAuth(req, res)) return;
  const range = queryOf(req).searchParams.get('range') || 'month';
  const user = req.auth.user;
  const data = getDashboardData(db, user.id, range);
  const categories = listCategories(db, user.id);
  const uncategorizedCategory = categories.find((category) => category.name === 'Uncategorized');
  const view = dashboardPage({
    user,
    data,
    csrf: req.csrf,
    uncategorized: {
      id: uncategorizedCategory?.id || '',
      count: getUncategorizedCount(db, user.id),
    },
  });
  renderApp(req, res, view);
});

route('GET', '/transactions', (req, res) => {
  if (!requireAuth(req, res)) return;
  const query = queryOf(req).searchParams;
  const user = req.auth.user;
  const data = listTransactions(db, user.id, {
    month: query.get('month') || 'all',
    category: query.get('category') || 'all',
    q: query.get('q') || '',
    page: query.get('page') || 1,
    sort: query.get('sort') || 'date_desc',
  });
  const categories = listCategories(db, user.id);
  renderApp(req, res, transactionsPage({ user, data, categories, csrf: req.csrf }));
});

route('POST', '/transactions/:id/category', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  const id = parseId(req.params.id);
  const categoryId = parseId(req.body.category_id);
  const returnTo = isSafeRedirect(req.body.return_to, '/transactions');
  if (!id || !categoryId) {
    renderError(res, 400, 'Invalid request', 'That transaction or category could not be found.', req.auth.user);
    return;
  }
  const result = updateTransactionCategory(db, req.auth.user.id, id, categoryId);
  if (!result) {
    renderError(res, 404, 'Transaction not found', 'It may have been deleted already.', req.auth.user);
    return;
  }
  redirect(res, withQuery(returnTo, 'updated', '1'));
});

route('POST', '/transactions/:id/delete', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/transactions?demo_locked=1');
    return;
  }
  const id = parseId(req.params.id);
  const returnTo = isSafeRedirect(req.body.return_to, '/transactions');
  if (id) deleteTransaction(db, req.auth.user.id, id);
  redirect(res, withQuery(returnTo, 'deleted', '1'));
});

// --- Import -----------------------------------------------------------------

route('GET', '/import', (req, res) => {
  if (!requireAuth(req, res)) return;
  const query = queryOf(req).searchParams;
  const batchId = parseId(query.get('batch'));
  let batch = null;
  if (batchId) {
    batch = db
      .prepare('SELECT * FROM import_batches WHERE id = ? AND user_id = ?')
      .get(batchId, req.auth.user.id);
  }
  renderApp(req, res, importView(req, { batch }));
});

route('POST', '/import/preview', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  const file = req.body.file && Buffer.isBuffer(req.body.file.buffer) ? req.body.file : null;
  const csv = String(req.body.csv || '');
  const filename = String(file?.filename || req.body.filename || 'import.csv');
  if (!file && !csv.trim()) {
    renderApp(req, res, importView(req, { error: 'Paste a CSV or choose a file before previewing.' }), 400);
    return;
  }
  try {
    const buffer = file ? file.buffer : Buffer.from(csv, 'utf8');
    const prepared = prepareImport(buffer, filename);
    const token = saveDraft(db, req.auth.user.id, prepared, buffer);
    const preview = previewPayload(db, req.auth.user.id, prepared, token);
    renderApp(req, res, importPreviewPage({ user: req.auth.user, csrf: req.csrf, preview }));
  } catch (error) {
    if (error instanceof ImportError) {
      renderApp(req, res, importView(req, { error: error.message }), 400);
      return;
    }
    throw error;
  }
});

route('POST', '/import/commit', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  const token = String(req.body.draft || '');
  try {
    const summary = commitDraft(db, req.auth.user.id, token, req.body);
    redirect(res, `/import?batch=${summary.batchId}`);
  } catch (error) {
    if (error instanceof ImportError) {
      try {
        const preview = getDraftPreview(db, req.auth.user.id, token, req.body);
        renderApp(
          req,
          res,
          importPreviewPage({ user: req.auth.user, csrf: req.csrf, preview, error: error.message }),
          400,
        );
      } catch (previewError) {
        renderApp(
          req,
          res,
          importView(req, { error: previewError instanceof ImportError ? previewError.message : 'That import could not be completed.' }),
          400,
        );
      }
      return;
    }
    throw error;
  }
});

route('POST', '/sample-data', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  try {
    const summary = importSample(db, req.auth.user.id, 'us-bank', { account: 'Sample data' });
    redirect(res, `/import?batch=${summary.batchId}`);
  } catch (error) {
    console.error('[sample]', error);
    renderApp(req, res, importView(req, { error: 'The sample data could not be loaded.' }), 500);
  }
});

// --- Categories & rules -----------------------------------------------------

route('GET', '/categories', (req, res) => {
  if (!requireAuth(req, res)) return;
  renderApp(req, res, categoriesView(req));
});

route('POST', '/categories', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  try {
    createCategory(db, req.auth.user.id, { name: req.body.name, color: req.body.color });
    redirect(res, '/categories?category_added=1');
  } catch (error) {
    if (error instanceof CategoryError) {
      renderApp(req, res, categoriesView(req, { error: error.message }), 400);
      return;
    }
    throw error;
  }
});

route('POST', '/categories/:id/delete', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/categories?demo_locked=1');
    return;
  }
  const id = parseId(req.params.id);
  try {
    if (id) deleteCategory(db, req.auth.user.id, id);
    redirect(res, '/categories?category_deleted=1');
  } catch (error) {
    if (error instanceof CategoryError) {
      renderApp(req, res, categoriesView(req, { error: error.message }), 400);
      return;
    }
    throw error;
  }
});

route('POST', '/rules', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  try {
    createRule(db, req.auth.user.id, {
      pattern: req.body.pattern,
      categoryId: parseId(req.body.category_id),
    });
    redirect(res, '/categories?rule_added=1');
  } catch (error) {
    if (error instanceof CategoryError) {
      renderApp(req, res, categoriesView(req, { error: error.message }), 400);
      return;
    }
    throw error;
  }
});

route('POST', '/rules/:id/delete', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/categories?demo_locked=1');
    return;
  }
  const id = parseId(req.params.id);
  try {
    if (id) deleteRule(db, req.auth.user.id, id);
    redirect(res, '/categories?rule_deleted=1');
  } catch (error) {
    if (error instanceof CategoryError) {
      renderApp(req, res, categoriesView(req, { error: error.message }), 400);
      return;
    }
    throw error;
  }
});

// --- Settings ---------------------------------------------------------------

route('GET', '/settings', (req, res) => {
  if (!requireAuth(req, res)) return;
  renderApp(req, res, settingsView(req));
});

route('POST', '/settings/profile', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/settings?demo_locked=1');
    return;
  }
  const user = req.auth.user;
  const name = String(req.body.name || '').trim();
  const email = normalizeEmail(req.body.email);
  const nameError = validateName(name);
  if (nameError) {
    renderApp(req, res, settingsView(req, { error: nameError }), 400);
    return;
  }
  if (!isValidEmail(email)) {
    renderApp(req, res, settingsView(req, { error: 'Enter a valid email address.' }), 400);
    return;
  }
  const existing = findUserByEmail(db, email);
  if (existing && existing.id !== user.id) {
    renderApp(req, res, settingsView(req, { error: 'That email is already in use.' }), 409);
    return;
  }
  db.prepare('UPDATE users SET name = ?, email = ? WHERE id = ?').run(name, email, user.id);
  redirect(res, '/settings?saved=profile');
});

route('POST', '/settings/password', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/settings?demo_locked=1');
    return;
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.user.id);
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  const confirm = String(req.body.confirm_password || '');
  if (!verifyPassword(current, userRow.password_hash)) {
    renderApp(req, res, settingsView(req, { error: 'Your current password is incorrect.' }), 400);
    return;
  }
  const passwordError = validatePassword(next);
  if (passwordError) {
    renderApp(req, res, settingsView(req, { error: passwordError }), 400);
    return;
  }
  if (next !== confirm) {
    renderApp(req, res, settingsView(req, { error: 'The new passwords do not match.' }), 400);
    return;
  }
  updatePassword(db, req.auth.user.id, next);
  destroyUserSessions(db, req.auth.user.id, { exceptSessionId: req.auth.sessionId });
  redirect(res, '/settings?saved=password');
});

route('POST', '/settings/recategorize', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  const count = recategorizeUncategorized(db, req.auth.user.id);
  redirect(res, `/settings?recategorized=${count}`);
});

route('POST', '/settings/delete-transactions', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/settings?demo_locked=1');
    return;
  }
  if (String(req.body.confirm || '').trim() !== 'DELETE') {
    renderApp(req, res, settingsView(req, { error: 'Type DELETE to confirm deleting all transactions.' }), 400);
    return;
  }
  deleteAllTransactions(db, req.auth.user.id);
  redirect(res, '/settings?data_deleted=1');
});

route('POST', '/settings/delete-account', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (req.auth.user.isDemo) {
    redirect(res, '/settings?demo_locked=1');
    return;
  }
  const user = req.auth.user;
  if (normalizeEmail(req.body.confirm_email) !== normalizeEmail(user.email)) {
    renderApp(req, res, settingsView(req, { error: 'Enter your account email exactly to confirm deletion.' }), 400);
    return;
  }
  const drafts = db.prepare('SELECT file_path FROM import_drafts WHERE user_id = ?').all(user.id);
  for (const draft of drafts) {
    try {
      fs.rmSync(draft.file_path, { force: true });
    } catch {
      // Best effort.
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM import_drafts WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM transactions WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM import_batches WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM category_rules WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM categories WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  clearCookie(res, SESSION_COOKIE);
  redirect(res, '/');
});

route('POST', '/demo/reset', (req, res) => {
  if (!requireAuth(req, res)) return;
  if (!checkCsrf(req, res, req.body)) return;
  if (!req.auth.user.isDemo) {
    renderError(res, 403, 'Not available', 'Only the demo account can be reset.', req.auth.user);
    return;
  }
  try {
    resetDemoData(db, req.auth.user);
    redirect(res, '/dashboard?demo_reset=1');
  } catch (error) {
    console.error('[demo-reset]', error);
    renderError(res, 500, 'Could not reset demo', 'The sample data could not be restored.', req.auth.user);
  }
});

route('GET', '/export.csv', (req, res) => {
  if (!requireAuth(req, res)) return;
  const csv = exportTransactionsCsv(db, req.auth.user.id);
  res.setHeader('Content-Disposition', `attachment; filename="ledgerly-transactions-${todayIso()}.csv"`);
  sendText(res, 200, csv, 'text/csv; charset=utf-8');
});

route('GET', '/healthz', (req, res) => {
  try {
    db.prepare('SELECT 1 AS ok').get();
    sendJson(res, 200, { status: 'ok', app: config.appName, uptime: Math.round(process.uptime()) });
  } catch (error) {
    sendJson(res, 503, { status: 'error' });
  }
});

// --- Static files & samples -------------------------------------------------

function serveStatic(req, res, pathname) {
  if (pathname === '/favicon.ico') {
    return serveFile(res, path.join(config.publicDir, 'favicon.svg'), {
      cache: config.isProduction ? 'public, max-age=86400' : 'no-cache',
    });
  }
  if (pathname.startsWith('/assets/')) {
    const relative = pathname.slice('/assets/'.length);
    const filePath = safeJoin(config.publicDir, relative);
    if (!filePath) return false;
    return serveFile(res, filePath, {
      cache: config.isProduction ? 'public, max-age=3600' : 'no-cache',
    });
  }
  if (pathname.startsWith('/sample-data/')) {
    const filename = path.basename(pathname.slice('/sample-data/'.length));
    const sample = getSample(filename);
    if (!sample) return false;
    const filePath = samplePath(sample.id);
    if (!filePath) return false;
    return serveFile(res, filePath, { download: sample.filename, cache: 'no-cache' });
  }
  return false;
}

// --- Request handler --------------------------------------------------------

async function handleRequest(req, res) {
  const started = Date.now();
  res.on('finish', () => {
    if (!config.isProduction || res.statusCode >= 400) {
      console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started}ms`);
    }
  });

  securityHeaders(res);
  const url = queryOf(req);
  req.urlObj = url;

  if (serveStatic(req, res, url.pathname)) return;

  const cookies = parseCookies(req.headers.cookie);
  req.cookies = cookies;
  let anonCsrf = cookies[CSRF_COOKIE];
  if (!anonCsrf) {
    anonCsrf = randomToken(24);
    setCookie(res, CSRF_COOKIE, anonCsrf, { maxAge: SESSION_MAX_AGE_SECONDS });
  }
  const auth = getAuth(db, cookies[SESSION_COOKIE]);
  req.auth = auth;
  req.csrf = auth ? auth.csrfToken : anonCsrf;

  if (req.method === 'POST') {
    req.body = await parseBody(req, 16 * 1024 * 1024);
  }

  let pathMatched = false;
  const allowed = new Set();
  for (const candidate of routes) {
    const match = candidate.regex.exec(url.pathname);
    if (!match) continue;
    pathMatched = true;
    allowed.add(candidate.method);
    if (candidate.method !== req.method) continue;
    const params = {};
    candidate.keys.forEach((key, index) => {
      params[key] = decodeURIComponent(match[index + 1]);
    });
    req.params = params;
    await candidate.handler(req, res, params);
    return;
  }

  if (pathMatched) {
    res.setHeader('Allow', [...allowed].join(', '));
    renderError(res, 405, 'Method not allowed', 'That action is not supported by this route.', auth?.user || null);
    return;
  }
  renderError(res, 404, 'Page not found', 'The page you’re looking for does not exist or has moved.', auth?.user || null);
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    if (error instanceof HttpError) {
      renderError(res, error.status, error.status === 413 ? 'File too large' : 'Request error', error.message, req.auth?.user || null);
      return;
    }
    console.error('[server]', error);
    if (!res.headersSent) {
      renderError(res, 500, 'Something went wrong', 'An unexpected error occurred. Please try again.', req.auth?.user || null);
    } else {
      res.end();
    }
  });
});

server.on('error', (error) => {
  console.error('[server]', error.message);
  process.exitCode = 1;
});

server.listen(config.port, config.host, () => {
  console.log(`${config.appName} listening on http://localhost:${config.port}`);
  console.log(`Data: ${config.dbPath}`);
  if (config.demoMode) {
    try {
      ensureDemoUser(db);
      console.log(`Demo enabled: ${config.demoEmail} / ${config.demoPassword}`);
    } catch (error) {
      console.error('[demo] Could not initialize demo account:', error.message);
    }
  }
});

const cleanupTimer = setInterval(() => cleanup(db), 60 * 60 * 1000);
cleanupTimer.unref();

function shutdown() {
  clearInterval(cleanupTimer);
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

import { config } from '../config.js';
import { brand, html, icon, raw } from '../html.js';
import { formatDateLong, initials } from '../utils.js';

export function csrfInput(token) {
  return html`<input type="hidden" name="_csrf" value="${token}">`;
}

export function noticeBanner(notice) {
  if (!notice) return '';
  const type = notice.type === 'error' ? 'error' : notice.type === 'warning' ? 'warning' : 'success';
  const iconName = type === 'error' || type === 'warning' ? 'alert' : 'check';
  return html`<div class="notice notice-${type}" role="${type === 'error' ? 'alert' : 'status'}">
    <span class="notice-icon">${icon(iconName, 18)}</span>
    <div class="notice-copy">
      <strong>${notice.title}</strong>
      ${notice.message ? html`<span>${notice.message}</span>` : ''}
    </div>
    <button class="notice-close" type="button" data-dismiss-notice aria-label="Dismiss">${icon('close', 16)}</button>
  </div>`;
}

function navItem(active, key, href, label, iconName, extra = '') {
  return html`<a class="nav-link ${active === key ? 'is-active' : ''}" href="${href}" ${active === key ? raw('aria-current="page"') : ''}>
    <span class="nav-icon">${icon(iconName, 19)}</span>
    <span class="nav-label">${label}</span>
    ${extra}
  </a>`;
}

function demoBanner(csrf) {
  return html`<div class="demo-banner">
    <span class="demo-pill">Demo</span>
    <p>You’re exploring a shared demo account. Feel free to edit categories, but destructive actions are disabled.</p>
    <form method="post" action="/demo/reset" data-confirm="Reset the demo account back to the sample data?">
      ${csrfInput(csrf)}
      <button class="btn btn-small btn-ghost-light" type="submit">${icon('refresh', 15)} Reset demo</button>
    </form>
  </div>`;
}

export function appLayout({
  user,
  title,
  active = '',
  content,
  csrf,
  notice = null,
  bodyClass = '',
  wide = false,
}) {
  return html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="${csrf}">
  <title>${title} · ${config.appName}</title>
  <meta name="description" content="Personal finance dashboard with bank CSV import, automatic categorization, and cashflow charts.">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/styles.css">
  <script src="/assets/app.js" defer></script>
</head>
<body class="app-body ${bodyClass}" data-page="${active}">
  <a class="skip-link" href="#main">Skip to content</a>
  <div class="app-shell">
    <aside class="sidebar" id="sidebar" aria-label="Sidebar">
      <div class="sidebar-brand">${brand({ href: '/dashboard' })}</div>
      <nav class="nav" aria-label="Main navigation">
        ${navItem(active, 'dashboard', '/dashboard', 'Dashboard', 'dashboard')}
        ${navItem(active, 'transactions', '/transactions', 'Transactions', 'transactions')}
        ${navItem(active, 'import', '/import', 'Import CSV', 'upload', html`<span class="nav-badge">CSV</span>`)}
        ${navItem(active, 'categories', '/categories', 'Categories', 'tags')}
        ${navItem(active, 'settings', '/settings', 'Settings', 'settings')}
      </nav>
      <div class="sidebar-spacer"></div>
      <div class="sidebar-note">
        <span class="sidebar-note-icon">${icon('shield', 18)}</span>
        <div>
          <strong>Private by design</strong>
          <p>Your transactions live in a local SQLite file — no third-party analytics.</p>
        </div>
      </div>
      <div class="sidebar-user">
        <span class="avatar avatar-small">${initials(user.name)}</span>
        <div class="sidebar-user-copy">
          <strong>${user.name}</strong>
          <span>${user.email}</span>
        </div>
        <form method="post" action="/logout" class="logout-form">
          ${csrfInput(csrf)}
          <button class="icon-button icon-button-light" type="submit" title="Sign out" aria-label="Sign out">${icon('logout', 18)}</button>
        </form>
      </div>
    </aside>
    <button class="sidebar-scrim" type="button" data-nav-close aria-label="Close menu"></button>
    <div class="app-main">
      <header class="topbar">
        <button class="icon-button nav-toggle" type="button" data-nav-toggle aria-label="Open menu" aria-controls="sidebar">${icon('menu', 20)}</button>
        <div class="topbar-title">
          <h1>${title}</h1>
          <p>${formatDateLong()}</p>
        </div>
        <div class="topbar-actions">
          <a class="btn btn-ghost hide-sm" href="/transactions">${icon('search', 17)} Transactions</a>
          <a class="btn btn-primary" href="/import">${icon('upload', 17)} Import CSV</a>
        </div>
      </header>
      ${user.isDemo ? demoBanner(csrf) : ''}
      ${notice ? html`<div class="page-notice-wrap">${noticeBanner(notice)}</div>` : ''}
      <main id="main" class="page ${wide ? 'page-wide' : ''}">
        ${content}
      </main>
      <footer class="app-footer">
        <span>${config.appName} · Personal finance dashboard</span>
        <span>Node.js + SQLite · zero runtime dependencies</span>
      </footer>
    </div>
  </div>
</body>
</html>`;
}

export function marketingLayout({ title = 'Personal finance dashboard', content, csrf, demoMode = false, active = '' }) {
  return html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · ${config.appName}</title>
  <meta name="description" content="Upload a bank CSV, auto-categorize every transaction, and see where your money actually goes. Self-hosted, private, open source.">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/styles.css">
  <script src="/assets/app.js" defer></script>
</head>
<body class="marketing-body" data-page="marketing">
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="marketing-header">
    <div class="container header-inner">
      ${brand({ href: '/' })}
      <nav class="marketing-nav" aria-label="Main">
        <a href="/#features" class="${active === 'features' ? 'is-active' : ''}">Features</a>
        <a href="/#import">CSV import</a>
        <a href="/#how-it-works">How it works</a>
        ${config.githubUrl ? html`<a href="${config.githubUrl}" rel="noopener">GitHub</a>` : ''}
      </nav>
      <div class="header-actions">
        <a class="btn btn-ghost" href="/login">Sign in</a>
        <a class="btn btn-primary" href="/register">Get started</a>
      </div>
    </div>
  </header>
  <main id="main">${content}</main>
  <footer class="marketing-footer">
    <div class="container footer-inner">
      <div class="footer-brand">
        ${brand({ href: '/', compact: true })}
        <p>A private, self-hosted finance dashboard built around real bank CSV exports.</p>
      </div>
      <div class="footer-links">
        <a href="/login">Sign in</a>
        <a href="/register">Create account</a>
        <a href="/#features">Features</a>
        <a href="/#import">CSV import</a>
        ${config.githubUrl ? html`<a href="${config.githubUrl}" rel="noopener">GitHub</a>` : ''}
      </div>
      <div class="footer-meta">
        <span>© ${new Date().getFullYear()} ${config.appName}</span>
        <span>MIT licensed · Node.js + SQLite</span>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

export function authLayout({ title, content, csrf, mode = 'login', demoMode = false, error = null }) {
  return html`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · ${config.appName}</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/styles.css">
  <script src="/assets/app.js" defer></script>
</head>
<body class="auth-body">
  <a class="skip-link" href="#main">Skip to content</a>
  <main class="auth-shell" id="main">
    <section class="auth-aside">
      <div class="auth-aside-inner">
        ${brand({ href: '/' })}
        <div class="auth-aside-copy">
          <p class="eyebrow eyebrow-light">Personal finance, decoded</p>
          <h1>Every dollar,<br>finally accounted for.</h1>
          <p class="auth-aside-lede">Drop in a bank CSV. Ledgerly parses it, categorizes it, and turns it into a clear picture of your month.</p>
          <ul class="auth-benefits">
            <li>${icon('check', 18)} Handles messy real-bank exports</li>
            <li>${icon('check', 18)} Rules that learn from your corrections</li>
            <li>${icon('check', 18)} Private SQLite storage, no trackers</li>
          </ul>
        </div>
        <div class="auth-preview" aria-hidden="true">
          <div class="auth-preview-top">
            <span>November cashflow</span>
            <span class="mini-pill">Live</span>
          </div>
          <div class="auth-preview-bars">
            <span class="ap-bar ap-bar-income h-42"></span>
            <span class="ap-bar ap-bar-expense h-28"></span>
            <span class="ap-bar ap-bar-income h-58"></span>
            <span class="ap-bar ap-bar-expense h-36"></span>
            <span class="ap-bar ap-bar-income h-70"></span>
            <span class="ap-bar ap-bar-expense h-48"></span>
            <span class="ap-bar ap-bar-income h-64"></span>
            <span class="ap-bar ap-bar-expense h-40"></span>
            <span class="ap-bar ap-bar-income h-82"></span>
            <span class="ap-bar ap-bar-expense h-52"></span>
          </div>
          <div class="auth-preview-stats">
            <div><span>Income</span><strong>$6,500</strong></div>
            <div><span>Spent</span><strong>$4,120</strong></div>
            <div><span>Saved</span><strong class="positive">$2,380</strong></div>
          </div>
        </div>
        <p class="auth-aside-foot">Self-hosted · MIT licensed · <a href="/">Back to home</a></p>
      </div>
    </section>
    <section class="auth-main">
      <div class="auth-main-inner">
        <div class="auth-mobile-brand">${brand({ href: '/' })}</div>
        <p class="eyebrow">${mode === 'register' ? 'Create your account' : 'Welcome back'}</p>
        <h2>${title}</h2>
        <p class="auth-sub">${mode === 'register' ? 'Start with a clean view of your money in under a minute.' : 'Sign in to pick up where you left off.'}</p>
        ${error ? html`<div class="alert alert-error" role="alert">${icon('alert', 18)}<span>${error}</span></div>` : ''}
        ${content}
        ${demoMode ? html`<div class="auth-demo">
          <div class="auth-divider"><span>or</span></div>
          <form method="post" action="/demo">
            ${csrfInput(csrf)}
            <button class="btn btn-outline btn-block" type="submit">${icon('play', 17)} Explore the live demo</button>
          </form>
          <p class="auth-demo-hint">No signup required. Sample data is preloaded.</p>
        </div>` : ''}
      </div>
    </section>
  </main>
</body>
</html>`;
}

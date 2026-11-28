import { html, icon } from '../html.js';
import { formatDate, formatMoney } from '../utils.js';
import { csrfInput } from './layout.js';

export function settingsPage({
  user,
  csrf,
  stats,
  uncategorizedCount,
  notice = null,
  error = null,
  meta = {},
}) {
  const demo = user.isDemo;
  const content = html`
    <div class="page-head">
      <div>
        <p class="eyebrow">Account</p>
        <h2>Settings</h2>
        <p class="page-sub">Manage your profile, security, and the data Ledgerly stores.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-outline" href="/export.csv">${icon('download', 17)} Export CSV</a>
      </div>
    </div>

    ${error ? html`<div class="alert alert-error" role="alert">${icon('alert', 18)}<span>${error}</span></div>` : ''}
    ${demo ? html`<div class="alert alert-info" role="status">${icon('info', 18)}<span>This is the shared demo account. Profile, password, and destructive actions are disabled. Use “Reset demo” to restore the sample data.</span></div>` : ''}

    <div class="settings-grid">
      <section class="card settings-card">
        <div class="card-head">
          <div><h3>Profile</h3><p>How your account appears in Ledgerly.</p></div>
          <span class="settings-icon">${icon('user', 18)}</span>
        </div>
        <form method="post" action="/settings/profile" class="settings-form">
          ${csrfInput(csrf)}
          <div class="field">
            <label for="settings-name">Name</label>
            <input id="settings-name" name="name" type="text" value="${user.name}" maxlength="80" required ${demo ? html`disabled` : ''}>
          </div>
          <div class="field">
            <label for="settings-email">Email</label>
            <input id="settings-email" name="email" type="email" value="${user.email}" required ${demo ? html`disabled` : ''}>
          </div>
          ${demo ? '' : html`<button class="btn btn-primary" type="submit">Save profile</button>`}
        </form>
      </section>

      <section class="card settings-card">
        <div class="card-head">
          <div><h3>Password</h3><p>Use at least 8 characters with a letter and a number.</p></div>
          <span class="settings-icon">${icon('lock', 18)}</span>
        </div>
        ${demo ? html`<p class="settings-disabled">Password changes are disabled for the shared demo account.</p>` : html`<form method="post" action="/settings/password" class="settings-form">
          ${csrfInput(csrf)}
          <div class="field">
            <label for="current-password">Current password</label>
            <input id="current-password" name="current_password" type="password" autocomplete="current-password" required>
          </div>
          <div class="field">
            <label for="new-password">New password</label>
            <input id="new-password" name="new_password" type="password" autocomplete="new-password" minlength="8" required>
          </div>
          <div class="field">
            <label for="confirm-password">Confirm new password</label>
            <input id="confirm-password" name="confirm_password" type="password" autocomplete="new-password" minlength="8" required>
          </div>
          <button class="btn btn-primary" type="submit">Update password</button>
        </form>`}
      </section>
    </div>

    <section class="card data-card">
      <div class="card-head">
        <div><h3>Your data</h3><p>Everything Ledgerly knows about your money, in one place.</p></div>
        <span class="settings-icon">${icon('wallet', 18)}</span>
      </div>
      <div class="data-stats">
        <div><span>Transactions</span><strong>${stats.count.toLocaleString('en-US')}</strong></div>
        <div><span>Imports</span><strong>${stats.batches.toLocaleString('en-US')}</strong></div>
        <div><span>First transaction</span><strong>${stats.first_date ? formatDate(stats.first_date) : '—'}</strong></div>
        <div><span>Last transaction</span><strong>${stats.last_date ? formatDate(stats.last_date) : '—'}</strong></div>
        <div><span>All-time net</span><strong class="${stats.net >= 0 ? 'positive' : 'negative'}">${formatMoney(stats.net, { signed: true })}</strong></div>
        <div><span>Uncategorized</span><strong>${uncategorizedCount}</strong></div>
      </div>
      <div class="data-actions">
        <a class="btn btn-outline" href="/export.csv">${icon('download', 16)} Download CSV</a>
        <form method="post" action="/settings/recategorize" class="inline-form">
          ${csrfInput(csrf)}
          <button class="btn btn-outline" type="submit">${icon('sparkles', 16)} Categorize ${uncategorizedCount} uncategorized</button>
        </form>
      </div>
    </section>

    <section class="card danger-card">
      <div class="card-head">
        <div><h3>Danger zone</h3><p>These actions cannot be undone.</p></div>
        <span class="settings-icon settings-icon-danger">${icon('alert', 18)}</span>
      </div>
      ${demo ? html`<div class="danger-row">
        <div><strong>Reset demo data</strong><p>Restore the sample transactions and remove changes made in this demo.</p></div>
        <form method="post" action="/demo/reset" data-confirm="Reset the demo account back to the sample data?">
          ${csrfInput(csrf)}
          <button class="btn btn-outline" type="submit">${icon('refresh', 16)} Reset demo</button>
        </form>
      </div>` : html`
        <div class="danger-row">
          <div><strong>Delete all transactions</strong><p>Keep your account, categories, and rules, but remove every transaction and import.</p></div>
          <form method="post" action="/settings/delete-transactions" class="danger-form" data-confirm="Delete every transaction? This cannot be undone.">
            ${csrfInput(csrf)}
            <input type="text" name="confirm" placeholder="Type DELETE" autocomplete="off" required>
            <button class="btn btn-danger" type="submit">${icon('trash', 16)} Delete data</button>
          </form>
        </div>
        <div class="danger-row">
          <div><strong>Delete account</strong><p>Remove your account, sessions, rules, categories, and all transactions.</p></div>
          <form method="post" action="/settings/delete-account" class="danger-form" data-confirm="Delete your account and all data? This cannot be undone.">
            ${csrfInput(csrf)}
            <input type="email" name="confirm_email" placeholder="${user.email}" autocomplete="off" required>
            <button class="btn btn-danger" type="submit">${icon('trash', 16)} Delete account</button>
          </form>
        </div>`}
    </section>

    <section class="card about-card">
      <div class="card-head">
        <div><h3>About this instance</h3><p>Small by design, inspectable by default.</p></div>
        <span class="settings-icon">${icon('info', 18)}</span>
      </div>
      <dl class="about-list">
        <div><dt>Application</dt><dd>Ledgerly 1.0.0</dd></div>
        <div><dt>Runtime</dt><dd>Node.js ${meta.nodeVersion || '24.x'} · zero runtime dependencies</dd></div>
        <div><dt>Storage</dt><dd>SQLite · ${meta.dbSize || 'local file'}</dd></div>
        <div><dt>Session</dt><dd>Server-side, hashed token · 30-day expiry</dd></div>
        <div><dt>Security</dt><dd>scrypt passwords · CSRF tokens · strict CSP</dd></div>
      </dl>
    </section>
  `;
  return {
    title: 'Settings',
    active: 'settings',
    content,
    notice,
    wide: true,
  };
}

import { config } from '../config.js';
import { html, icon, raw } from '../html.js';
import { marketingLayout } from './layout.js';
import { csrfInput } from './layout.js';

function heroMockup() {
  return html`<div class="mock-window" aria-hidden="true">
    <div class="mock-titlebar">
      <span class="mock-dots"><i></i><i></i><i></i></span>
      <span class="mock-url">ledgerly.app/dashboard</span>
      <span class="mock-live"><span class="live-dot"></span> Live</span>
    </div>
    <div class="mock-body">
      <div class="mock-head">
        <div>
          <span class="mock-eyebrow">Overview</span>
          <strong>November 2026</strong>
        </div>
        <span class="mock-pill">This month</span>
      </div>
      <div class="mock-stats">
        <div class="mock-stat">
          <span>Income</span>
          <strong>$6,500.00</strong>
          <small class="positive">+12.4%</small>
        </div>
        <div class="mock-stat">
          <span>Spent</span>
          <strong>$4,120.45</strong>
          <small class="negative">−3.1%</small>
        </div>
        <div class="mock-stat">
          <span>Saved</span>
          <strong>$2,379.55</strong>
          <small class="positive">+18.6%</small>
        </div>
      </div>
      <div class="mock-chart-card">
        <div class="mock-chart-head">
          <span>Cashflow</span>
          <span class="mock-legend"><i class="legend-income"></i> In <i class="legend-expense"></i> Out</span>
        </div>
        <svg class="mock-chart" viewBox="0 0 420 160" role="img" aria-label="Sample monthly cashflow chart">
          <g class="mock-grid">
            <line x1="0" y1="20" x2="420" y2="20"></line>
            <line x1="0" y1="60" x2="420" y2="60"></line>
            <line x1="0" y1="100" x2="420" y2="100"></line>
            <line x1="0" y1="140" x2="420" y2="140"></line>
          </g>
          <g class="mock-bars">
            <rect class="mock-bar-income" x="26" y="78" width="17" height="62" rx="4"></rect>
            <rect class="mock-bar-expense" x="47" y="99" width="17" height="41" rx="4"></rect>
            <rect class="mock-bar-income" x="89" y="66" width="17" height="74" rx="4"></rect>
            <rect class="mock-bar-expense" x="110" y="91" width="17" height="49" rx="4"></rect>
            <rect class="mock-bar-income" x="152" y="52" width="17" height="88" rx="4"></rect>
            <rect class="mock-bar-expense" x="173" y="83" width="17" height="57" rx="4"></rect>
            <rect class="mock-bar-income" x="215" y="70" width="17" height="70" rx="4"></rect>
            <rect class="mock-bar-expense" x="236" y="95" width="17" height="45" rx="4"></rect>
            <rect class="mock-bar-income" x="278" y="44" width="17" height="96" rx="4"></rect>
            <rect class="mock-bar-expense" x="299" y="76" width="17" height="64" rx="4"></rect>
            <rect class="mock-bar-income" x="341" y="58" width="17" height="82" rx="4"></rect>
            <rect class="mock-bar-expense" x="362" y="88" width="17" height="52" rx="4"></rect>
          </g>
          <g class="mock-axis">
            <text x="35" y="156">Jun</text>
            <text x="98" y="156">Jul</text>
            <text x="161" y="156">Aug</text>
            <text x="224" y="156">Sep</text>
            <text x="287" y="156">Oct</text>
            <text x="350" y="156">Nov</text>
          </g>
        </svg>
      </div>
      <div class="mock-bottom">
        <div class="mock-categories">
          <span class="mock-section-label">Spending by category</span>
          <div class="mock-cat"><span class="cat-dot c-blue"></span><span>Groceries</span><span class="mock-cat-val">$842</span></div>
          <div class="mock-cat"><span class="cat-dot c-amber"></span><span>Dining</span><span class="mock-cat-val">$612</span></div>
          <div class="mock-cat"><span class="cat-dot c-violet"></span><span>Transport</span><span class="mock-cat-val">$388</span></div>
        </div>
        <div class="mock-recent">
          <span class="mock-section-label">Recent</span>
          <div class="mock-tx"><span class="cat-dot c-blue"></span><div><strong>Whole Foods Market</strong><small>Nov 24 · Groceries</small></div><b>−$84.32</b></div>
          <div class="mock-tx"><span class="cat-dot c-amber"></span><div><strong>Chipotle</strong><small>Nov 23 · Dining</small></div><b>−$14.75</b></div>
        </div>
      </div>
    </div>
  </div>`;
}

export function landingPage({ csrf, demoMode }) {
  const demoButton = demoMode
    ? html`<form method="post" action="/demo" class="inline-form">
        ${csrfInput(csrf)}
        <button class="btn btn-outline btn-large" type="submit">${icon('play', 18)} View live demo</button>
      </form>`
    : '';

  const content = html`
    <section class="hero">
      <div class="hero-glow" aria-hidden="true"></div>
      <div class="container hero-grid">
        <div class="hero-copy">
          <span class="hero-badge">${icon('sparkles', 16)} Open-source finance dashboard</span>
          <h1>Know where your money <span class="accent-underline">actually</span> goes.</h1>
          <p class="hero-lede">Upload a bank CSV. Ledgerly parses the mess, categorizes every transaction, and shows you the trends hiding in your statements.</p>
          <div class="hero-actions">
            <a class="btn btn-primary btn-large" href="/register">Start for free ${icon('arrowUpRight', 18)}</a>
            ${demoButton}
          </div>
          <div class="hero-trust">
            <span>${icon('check', 16)} No spreadsheet formulas</span>
            <span>${icon('check', 16)} No bank connection required</span>
            <span>${icon('check', 16)} Your data stays yours</span>
          </div>
          <p class="hero-formats">Works with exports from Chase, Amex, Monzo, Revolut, N26, and more.</p>
        </div>
        <div class="hero-visual">
          ${heroMockup()}
          <div class="floating-card floating-card-import" aria-hidden="true">
            <span class="floating-icon">${icon('check', 16)}</span>
            <div><strong>CSV parsed</strong><span>128 rows · 0 duplicates</span></div>
          </div>
          <div class="floating-card floating-card-rule" aria-hidden="true">
            <span class="floating-icon floating-icon-amber">${icon('sparkles', 16)}</span>
            <div><strong>Rule learned</strong><span>“whole foods” → Groceries</span></div>
          </div>
        </div>
      </div>
    </section>

    <section class="format-strip">
      <div class="container format-inner">
        <span class="format-label">Built for real exports</span>
        <span>Chase</span><span>American Express</span><span>Monzo</span><span>Revolut</span><span>N26</span><span>Wise</span><span>Capital One</span>
      </div>
    </section>

    <section class="section" id="features">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Everything in one place</p>
          <h2>A finance app that respects your time — and your data.</h2>
          <p>No bank credentials, no subscription, no mystery. Just a clean pipeline from CSV to clarity.</p>
        </div>
        <div class="feature-grid">
          <article class="feature-card feature-card-wide">
            <span class="feature-icon">${icon('file', 22)}</span>
            <h3>CSV parsing that handles the real world</h3>
            <p>Quoted commas, semicolons, tabs, BOMs, Windows-1252, US and EU dates, currency symbols, parentheses, debit/credit columns — all handled before you see a preview.</p>
            <div class="feature-tags"><span>RFC 4180</span><span>Auto-detect</span><span>Column mapping</span></div>
          </article>
          <article class="feature-card">
            <span class="feature-icon">${icon('sparkles', 22)}</span>
            <h3>Rules that learn</h3>
            <p>Correct a transaction once. Ledgerly remembers the merchant pattern and applies it to future imports.</p>
          </article>
          <article class="feature-card">
            <span class="feature-icon">${icon('chart', 22)}</span>
            <h3>Charts with context</h3>
            <p>Monthly cashflow, category breakdowns, top merchants, and comparisons against the previous period.</p>
          </article>
          <article class="feature-card">
            <span class="feature-icon">${icon('shield', 22)}</span>
            <h3>Duplicate protection</h3>
            <p>Every row gets a fingerprint. Re-importing the same statement is safe and reported clearly.</p>
          </article>
          <article class="feature-card">
            <span class="feature-icon">${icon('lock', 22)}</span>
            <h3>Private by default</h3>
            <p>Self-hosted SQLite, scrypt password hashes, server-side sessions, CSRF protection, and prepared statements.</p>
          </article>
          <article class="feature-card">
            <span class="feature-icon">${icon('download', 22)}</span>
            <h3>Portable, always</h3>
            <p>Export every transaction back to CSV. Your data is yours; there is no vendor lock-in.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="section section-import" id="import">
      <div class="container import-grid">
        <div class="import-copy">
          <p class="eyebrow">CSV import, done right</p>
          <h2>The hard part is the parsing. We sweat it so you don’t.</h2>
          <p class="section-lede">Most finance apps ask for bank credentials. Ledgerly starts with the file you already have — and treats it like a real engineering problem.</p>
          <ul class="check-list">
            <li>${icon('check', 18)} Detects delimiters and header rows automatically</li>
            <li>${icon('check', 18)} Parses quoted fields, escaped quotes, and multi-line values</li>
            <li>${icon('check', 18)} Understands ISO, US, EU, month-name, and Excel dates</li>
            <li>${icon('check', 18)} Handles signed amounts or separate debit/credit columns</li>
            <li>${icon('check', 18)} Flags ambiguous columns before importing</li>
            <li>${icon('check', 18)} Deduplicates by date, amount, account, and description</li>
          </ul>
          <a class="text-link" href="/register">Try it with your own file ${icon('arrowUpRight', 16)}</a>
        </div>
        <div class="import-demo">
          <div class="code-card">
            <div class="code-card-head">
              <span class="code-dots"><i></i><i></i><i></i></span>
              <span>november-statement.csv</span>
              <span class="code-badge">Detected</span>
            </div>
            <pre class="code-block"><code>Date,Description,Amount
11/02/2026,"WHOLE FOODS MKT, #10234",-84.32
11/03/2026,SQ *CHIPOTLE 1029,-14.75
11/15/2026,ACME CORP PAYROLL,3250.00</code></pre>
            <div class="code-arrow">${icon('chevronDown', 18)}</div>
            <div class="parsed-list">
              <div class="parsed-row">
                <span class="parsed-date">Nov 2</span>
                <span class="parsed-merchant"><strong>Whole Foods Market</strong><small>WHOLE FOODS MKT, #10234</small></span>
                <span class="parsed-cat"><span class="cat-dot c-blue"></span> Groceries</span>
                <span class="parsed-amount negative">−$84.32</span>
              </div>
              <div class="parsed-row">
                <span class="parsed-date">Nov 3</span>
                <span class="parsed-merchant"><strong>Chipotle</strong><small>SQ *CHIPOTLE 1029</small></span>
                <span class="parsed-cat"><span class="cat-dot c-amber"></span> Dining</span>
                <span class="parsed-amount negative">−$14.75</span>
              </div>
              <div class="parsed-row">
                <span class="parsed-date">Nov 15</span>
                <span class="parsed-merchant"><strong>Acme Corp</strong><small>ACME CORP PAYROLL</small></span>
                <span class="parsed-cat"><span class="cat-dot c-emerald"></span> Income</span>
                <span class="parsed-amount positive">+$3,250.00</span>
              </div>
            </div>
          </div>
          <p class="import-demo-note">${icon('info', 15)} Preview every row before it touches your database.</p>
        </div>
      </div>
    </section>

    <section class="section" id="how-it-works">
      <div class="container">
        <div class="section-head section-head-center">
          <p class="eyebrow">Three steps</p>
          <h2>From statement to insight in a minute.</h2>
        </div>
        <div class="steps-grid">
          <article class="step-card">
            <span class="step-number">01</span>
            <span class="step-icon">${icon('upload', 24)}</span>
            <h3>Upload your CSV</h3>
            <p>Drop in a bank export. We detect the delimiter, header row, date format, and amount columns.</p>
          </article>
          <article class="step-card">
            <span class="step-number">02</span>
            <span class="step-icon">${icon('filter', 24)}</span>
            <h3>Review the mapping</h3>
            <p>Check the preview. Adjust a column if needed. Duplicates and invalid rows are flagged, not silently dropped.</p>
          </article>
          <article class="step-card">
            <span class="step-number">03</span>
            <span class="step-icon">${icon('chart', 24)}</span>
            <h3>See the story</h3>
            <p>Your dashboard fills in: cashflow, category trends, top merchants, and a running savings rate.</p>
          </article>
        </div>
      </div>
    </section>

    <section class="section section-security">
      <div class="container security-grid">
        <div>
          <p class="eyebrow eyebrow-light">Security by default</p>
          <h2>Your finances are not a growth metric.</h2>
          <p class="section-lede">Ledgerly is self-hosted and deliberately small. There is no third-party analytics script, no bank aggregator, and no hidden sync.</p>
          <ul class="security-list">
            <li>${icon('check', 17)} scrypt password hashing with per-user salts</li>
            <li>${icon('check', 17)} Session tokens stored as SHA-256 hashes</li>
            <li>${icon('check', 17)} CSRF tokens on every state-changing request</li>
            <li>${icon('check', 17)} Strict Content Security Policy and prepared SQL statements</li>
          </ul>
        </div>
        <div class="security-card">
          <span class="security-card-icon">${icon('shield', 30)}</span>
          <h3>Local-first storage</h3>
          <p>One SQLite file. Back it up, move it, inspect it. You own the database.</p>
          <div class="security-file">
            <span>${icon('file', 16)} data/ledgerly.db</span>
            <span class="badge badge-green">SQLite</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section section-cta">
      <div class="container cta-card">
        <div>
          <p class="eyebrow">Ready when you are</p>
          <h2>Your statements are trying to tell you something.</h2>
          <p>Create an account, import a sample file, and see the last six months in one view.</p>
        </div>
        <div class="cta-actions">
          <a class="btn btn-primary btn-large" href="/register">Create your account ${icon('arrowUpRight', 18)}</a>
          ${demoMode ? html`<form method="post" action="/demo" class="inline-form">${csrfInput(csrf)}<button class="btn btn-outline btn-large" type="submit">${icon('play', 18)} Try the demo</button></form>` : html`<a class="btn btn-outline btn-large" href="/login">Sign in</a>`}
        </div>
      </div>
    </section>
  `;

  return marketingLayout({
    title: 'Personal finance dashboard with CSV import',
    content,
    csrf,
    demoMode,
  });
}

import { html, icon, raw } from '../html.js';
import { formatDate, formatMoney, formatPercent, monthLabel } from '../utils.js';
import { colorClass } from '../palette.js';
import {
  amountHtml,
  categoryDot,
  emptyState,
  meter,
  statCard,
  trendBadge,
} from './components.js';
import { csrfInput } from './layout.js';

function rangeTabs(active) {
  const ranges = [
    { key: 'month', label: 'This month' },
    { key: '3m', label: '3 months' },
    { key: '6m', label: '6 months' },
    { key: 'ytd', label: 'Year to date' },
  ];
  return html`<div class="segmented" role="group" aria-label="Date range">
    ${ranges.map((range) => html`<a class="segment ${active === range.key ? 'is-active' : ''}" href="/dashboard?range=${range.key}" ${active === range.key ? raw('aria-current="page"') : ''}>${range.label}</a>`)}
  </div>`;
}

function dashboardHead({ user, data }) {
  const firstName = String(user.name).split(/\s+/)[0] || 'there';
  return html`<div class="dash-head">
    <div class="dash-head-copy">
      <p class="eyebrow">${data.rangeLabel} · ${data.rangePeriod}</p>
      <h2 class="dash-title">Good to see you, ${firstName}.</h2>
      <p class="dash-sub">Compared with ${data.previousPeriod}.</p>
    </div>
    ${rangeTabs(data.range.key)}
  </div>`;
}

function emptyDashboard({ user, csrf }) {
  const firstName = String(user.name).split(/\s+/)[0] || 'there';
  return html`<div class="dash-head">
    <div class="dash-head-copy">
      <p class="eyebrow">Your dashboard</p>
      <h2 class="dash-title">Welcome, ${firstName}.</h2>
      <p class="dash-sub">Import a statement or load six months of sample data to see Ledgerly in action.</p>
    </div>
  </div>
  <section class="onboarding-card">
    <div class="onboarding-copy">
      <span class="onboarding-icon">${icon('sparkles', 26)}</span>
      <p class="eyebrow">Start here</p>
      <h3>Your first import is the only hard part.</h3>
      <p>Drop in a bank CSV. Ledgerly detects the format, previews every row, and builds your dashboard from there. No bank login, no aggregator.</p>
      <div class="onboarding-actions">
        <a class="btn btn-primary btn-large" href="/import">${icon('upload', 18)} Import a CSV</a>
        <form method="post" action="/sample-data" class="inline-form">
          ${csrfInput(csrf)}
          <button class="btn btn-outline btn-large" type="submit">${icon('play', 18)} Load sample data</button>
        </form>
      </div>
      <p class="onboarding-note">${icon('info', 15)} Sample data is seven months of realistic transactions and can be removed anytime.</p>
    </div>
    <div class="onboarding-steps">
      <div class="onboarding-step"><span>1</span><div><strong>Upload</strong><p>CSV, TSV, semicolon, or pasted text.</p></div></div>
      <div class="onboarding-step"><span>2</span><div><strong>Review</strong><p>Confirm columns and see the preview.</p></div></div>
      <div class="onboarding-step"><span>3</span><div><strong>Understand</strong><p>Cashflow, categories, and merchants.</p></div></div>
    </div>
  </section>
  <div class="onboarding-grid">
    <article class="info-card"><span class="info-card-icon">${icon('file', 20)}</span><h3>Real CSV parsing</h3><p>Quoted fields, date formats, debit/credit columns, and duplicate detection.</p></article>
    <article class="info-card"><span class="info-card-icon">${icon('sparkles', 20)}</span><h3>Learning rules</h3><p>Correct a category once and future imports follow your lead.</p></article>
    <article class="info-card"><span class="info-card-icon">${icon('shield', 20)}</span><h3>Private storage</h3><p>A local SQLite file with hashed sessions and CSRF protection.</p></article>
  </div>`;
}

function cashflowCard(data) {
  const series = data.trend.map((bucket) => ({
    label: bucket.shortLabel,
    fullLabel: bucket.label,
    income: bucket.income,
    expenses: bucket.expenses,
  }));
  return html`<section class="card chart-card cashflow-card">
    <div class="card-head">
      <div>
        <h3>Cashflow</h3>
        <p>Last six months</p>
      </div>
      <div class="chart-legend">
        <span><i class="legend-dot c-emerald"></i> Income</span>
        <span><i class="legend-dot c-rose"></i> Expenses</span>
      </div>
    </div>
    <div class="chart-canvas-wrap chart-canvas-cashflow">
      <canvas data-chart="cashflow" data-series="${JSON.stringify(series)}" role="img" aria-label="Grouped bar chart of monthly income and expenses for the last six months"></canvas>
    </div>
    <p class="chart-readout" data-chart-readout>Hover a bar to see the exact numbers.</p>
  </section>`;
}

function categoryCard(data) {
  const slices = data.categories.map((slice) => ({
    name: slice.name,
    value: slice.total,
    color: slice.color,
  }));
  return html`<section class="card chart-card category-card">
    <div class="card-head">
      <div>
        <h3>Spending by category</h3>
        <p>${data.rangePeriod}</p>
      </div>
      <a class="card-link" href="/categories">Manage ${icon('chevronRight', 14)}</a>
    </div>
    ${slices.length ? html`
      <div class="donut-layout">
        <div class="donut-wrap">
          <canvas data-chart="donut" data-slices="${JSON.stringify(slices)}" data-total="${data.categoryTotal}" role="img" aria-label="Donut chart of spending by category"></canvas>
          <div class="donut-center" aria-hidden="true">
            <span>Total spent</span>
            <strong>${formatMoney(data.categoryTotal)}</strong>
          </div>
        </div>
        <div class="cat-legend">
          ${data.categories.map((slice) => html`<div class="cat-legend-row">
            <span class="cat-legend-name">${categoryDot(slice.color)} ${slice.name}</span>
            <span class="cat-legend-value">${formatMoney(slice.total)} <small>${slice.share.toFixed(0)}%</small></span>
          </div>`)}
        </div>
      </div>` : emptyState({
        iconName: 'chart',
        title: 'No spending yet',
        message: 'Expenses in this period will appear here once you import transactions.',
      })}
    <p class="chart-readout" data-chart-readout>Hover the ring to inspect a category.</p>
  </section>`;
}

function merchantsCard(data) {
  return html`<section class="card merchants-card">
    <div class="card-head">
      <div>
        <h3>Top merchants</h3>
        <p>Where the money went</p>
      </div>
    </div>
    ${data.merchants.length ? html`<div class="merchant-list">
      ${data.merchants.map((merchant, index) => html`<div class="merchant-row">
        <span class="merchant-rank">${index + 1}</span>
        <div class="merchant-main">
          <div class="merchant-top"><strong>${merchant.merchant}</strong><span>${formatMoney(merchant.total)}</span></div>
          <div class="merchant-bottom"><span>${merchant.count} ${merchant.count === 1 ? 'transaction' : 'transactions'}</span><span>${merchant.share.toFixed(0)}% of spend</span></div>
          ${meter(merchant.share, '#94a3b8')}
        </div>
      </div>`)}
    </div>` : emptyState({
      iconName: 'search',
      title: 'No merchants yet',
      message: 'Top merchants will show up after your first import.',
    })}
  </section>`;
}

function recentCard(data) {
  return html`<section class="card recent-card">
    <div class="card-head">
      <div>
        <h3>Recent transactions</h3>
        <p>Latest activity across all accounts</p>
      </div>
      <a class="card-link" href="/transactions">View all ${icon('chevronRight', 14)}</a>
    </div>
    ${data.recent.length ? html`<div class="recent-list">
      ${data.recent.map((transaction) => html`<a class="recent-row" href="/transactions?q=${encodeURIComponent(transaction.merchant)}">
        <span class="recent-avatar ${colorClass(transaction.category_color)}">${transaction.merchant.slice(0, 1).toUpperCase()}</span>
        <span class="recent-copy">
          <strong>${transaction.merchant}</strong>
          <small>${formatDate(transaction.posted_on)} · ${transaction.category_name}</small>
        </span>
        ${amountHtml(transaction.amount_cents, { signed: true })}
      </a>`)}
    </div>` : emptyState({
      iconName: 'transactions',
      title: 'No transactions yet',
      message: 'Your latest transactions will appear here.',
    })}
  </section>`;
}

function insightStrip(data, uncategorized) {
  return html`<section class="insight-strip">
    ${data.largest ? html`<article class="insight-card">
      <span class="insight-icon">${icon('trendDown', 18)}</span>
      <div>
        <span class="insight-label">Largest expense</span>
        <strong>${data.largest.merchant}</strong>
        <small>${formatDate(data.largest.posted_on)} · ${data.largest.category_name}</small>
      </div>
      <span class="insight-value">${formatMoney(data.largest.amount_cents)}</span>
    </article>` : ''}
    <article class="insight-card">
      <span class="insight-icon">${icon('calendar', 18)}</span>
      <div>
        <span class="insight-label">Average daily spend</span>
        <strong>${formatMoney(Math.round(data.averageDailySpend))}</strong>
        <small>Across ${data.range.days} days</small>
      </div>
    </article>
    <article class="insight-card">
      <span class="insight-icon">${icon('tags', 18)}</span>
      <div>
        <span class="insight-label">Needs a category</span>
        <strong>${uncategorized.count} ${uncategorized.count === 1 ? 'transaction' : 'transactions'}</strong>
        <small>${uncategorized.count ? 'Fix them to improve your breakdown' : 'Everything is categorized'}</small>
      </div>
      ${uncategorized.count ? html`<a class="insight-link" href="/transactions?category=${uncategorized.id}">Review ${icon('chevronRight', 14)}</a>` : html`<span class="badge badge-green">All clear</span>`}
    </article>
  </section>`;
}

export function dashboardPage({ user, data, uncategorized, csrf, notice = null }) {
  const content = data.hasData ? html`
    ${dashboardHead({ user, data })}
    <section class="stat-grid">
      ${statCard({
        label: 'Income',
        value: formatMoney(data.kpis.income.value),
        change: data.kpis.income.change,
        goodWhenUp: true,
        iconName: 'arrowDownLeft',
        tone: 'emerald',
        note: `vs ${data.previousPeriod}`,
      })}
      ${statCard({
        label: 'Expenses',
        value: formatMoney(data.kpis.expenses.value),
        change: data.kpis.expenses.change,
        goodWhenUp: false,
        iconName: 'arrowUpRight',
        tone: 'rose',
        note: `vs ${data.previousPeriod}`,
      })}
      ${statCard({
        label: 'Net cashflow',
        value: formatMoney(data.kpis.net.value, { signed: true }),
        change: data.kpis.net.change,
        goodWhenUp: true,
        iconName: 'wallet',
        tone: 'blue',
        note: `vs ${data.previousPeriod}`,
        valueClass: data.kpis.net.value >= 0 ? 'is-positive' : 'is-negative',
      })}
      ${statCard({
        label: 'Savings rate',
        value: data.kpis.savings.value === null ? '—' : formatPercent(data.kpis.savings.value, 1),
        change: data.kpis.savings.change,
        changeUnit: ' pts',
        goodWhenUp: true,
        iconName: 'shield',
        tone: 'violet',
        note: data.kpis.savings.value === null ? 'Add income to calculate' : 'of income kept',
      })}
    </section>
    <div class="chart-grid">
      ${cashflowCard(data)}
      ${categoryCard(data)}
    </div>
    <div class="lower-grid">
      ${merchantsCard(data)}
      ${recentCard(data)}
    </div>
    ${insightStrip(data, uncategorized)}
  ` : emptyDashboard({ user, csrf });

  return {
    title: 'Dashboard',
    active: 'dashboard',
    content,
    notice,
    wide: true,
  };
}

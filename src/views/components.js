import { classNames, html, icon, raw } from '../html.js';
import { colorClass } from '../palette.js';
import { formatMoney, formatPercent } from '../utils.js';

export function categoryDot(color, className = '') {
  return html`<span class="cat-dot ${colorClass(color)} ${className}" aria-hidden="true"></span>`;
}

export function categoryPill(category) {
  if (!category) return html`<span class="cat-pill cat-pill-muted">Uncategorized</span>`;
  return html`<span class="cat-pill">${categoryDot(category.color)}<span>${category.name}</span></span>`;
}

export function meter(percent, color) {
  const width = Math.max(0, Math.min(100, Number(percent) || 0));
  return html`<svg class="meter ${colorClass(color)}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
    <rect x="0" y="0" width="${width}" height="6" rx="3"></rect>
  </svg>`;
}

export function amountHtml(cents, { signed = false, className = '' } = {}) {
  const value = Number(cents || 0);
  const tone = value > 0 ? 'amount-positive' : value < 0 ? 'amount-negative' : 'amount-zero';
  return html`<span class="amount ${tone} ${className}">${formatMoney(value, { signed })}</span>`;
}

export function trendMeta(change, { unit = '%', goodWhenUp = true } = {}) {
  if (change === null || change === undefined || !Number.isFinite(Number(change))) {
    return { text: 'No prior data', tone: 'neutral', direction: 'flat' };
  }
  const value = Number(change);
  if (Math.abs(value) < 0.05) return { text: `0${unit}`, tone: 'neutral', direction: 'flat' };
  const direction = value > 0 ? 'up' : 'down';
  const good = direction === 'up' ? goodWhenUp : !goodWhenUp;
  return {
    text: `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}${unit}`,
    tone: good ? 'good' : 'bad',
    direction,
  };
}

export function statCard({
  label,
  value,
  change = null,
  changeUnit = '%',
  goodWhenUp = true,
  iconName = 'wallet',
  tone = 'emerald',
  note = 'vs previous period',
  valueClass = '',
}) {
  const trend = trendMeta(change, { unit: changeUnit, goodWhenUp });
  const iconNameSafe = trend.direction === 'up' ? 'trendUp' : trend.direction === 'down' ? 'trendDown' : 'info';
  return html`<article class="stat-card stat-tone-${tone}">
    <div class="stat-top">
      <span class="stat-icon">${icon(iconName, 18)}</span>
      <span class="stat-label">${label}</span>
    </div>
    <div class="stat-value ${valueClass}">${value}</div>
    <div class="stat-foot">
      <span class="trend trend-${trend.tone}">${icon(iconNameSafe, 14)} ${trend.text}</span>
      <span class="stat-note">${note}</span>
    </div>
  </article>`;
}

export function emptyState({ iconName = 'sparkles', title, message, actions = '' }) {
  return html`<div class="empty-state">
    <span class="empty-icon">${icon(iconName, 26)}</span>
    <h3>${title}</h3>
    <p>${message}</p>
    ${actions ? html`<div class="empty-actions">${actions}</div>` : ''}
  </div>`;
}

export function categoryOptions(categories, selected, options = {}) {
  const {
    includeAll = false,
    allLabel = 'All categories',
    includeNone = false,
    noneLabel = 'Don’t use a category column',
  } = options;
  const system = categories.filter((category) => category.is_system);
  const custom = categories.filter((category) => !category.is_system);
  const isSelected = (id) => String(selected ?? '') === String(id);
  return html`
    ${includeAll ? html`<option value="all" ${selected === 'all' ? raw('selected') : ''}>${allLabel}</option>` : ''}
    ${includeNone ? html`<option value="-1" ${isSelected(-1) ? raw('selected') : ''}>${noneLabel}</option>` : ''}
    <optgroup label="System categories">
      ${system.map((category) => html`<option value="${category.id}" ${isSelected(category.id) ? raw('selected') : ''}>${category.name}</option>`)}
    </optgroup>
    ${custom.length ? html`<optgroup label="Your categories">
      ${custom.map((category) => html`<option value="${category.id}" ${isSelected(category.id) ? raw('selected') : ''}>${category.name}</option>`)}
    </optgroup>` : ''}
  `;
}

export function columnOptions(headers, selected, { includeNone = false, noneLabel = '—' } = {}) {
  return html`
    ${includeNone ? html`<option value="-1" ${Number(selected) === -1 ? raw('selected') : ''}>${noneLabel}</option>` : ''}
    ${headers.map((header, index) => html`<option value="${index}" ${Number(selected) === index ? raw('selected') : ''}>${header}</option>`)}
  `;
}

export function pagination({ page, pages, makeHref }) {
  if (pages <= 1) return '';
  const numbers = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, page + 2);
  for (let number = start; number <= end; number += 1) numbers.push(number);
  return html`<nav class="pagination" aria-label="Pagination">
    <a class="page-btn ${page <= 1 ? 'is-disabled' : ''}" href="${makeHref(Math.max(1, page - 1))}" ${page <= 1 ? raw('aria-disabled="true" tabindex="-1"') : ''}>${icon('chevronLeft', 16)} Prev</a>
    <div class="page-numbers">
      ${start > 1 ? html`<a class="page-num" href="${makeHref(1)}">1</a>${start > 2 ? html`<span class="page-gap">…</span>` : ''}` : ''}
      ${numbers.map((number) => html`<a class="page-num ${number === page ? 'is-active' : ''}" href="${makeHref(number)}" ${number === page ? raw('aria-current="page"') : ''}>${number}</a>`)}
      ${end < pages ? html`${end < pages - 1 ? html`<span class="page-gap">…</span>` : ''}<a class="page-num" href="${makeHref(pages)}">${pages}</a>` : ''}
    </div>
    <a class="page-btn ${page >= pages ? 'is-disabled' : ''}" href="${makeHref(Math.min(pages, page + 1))}" ${page >= pages ? raw('aria-disabled="true" tabindex="-1"') : ''}>Next ${icon('chevronRight', 16)}</a>
  </nav>`;
}

export function filterChips({ total, income, expenses }) {
  const net = income - expenses;
  return html`<div class="filter-summary">
    <span class="summary-chip"><strong>${total.toLocaleString('en-US')}</strong> transactions</span>
    <span class="summary-chip"><span class="dot dot-income"></span> In <strong>${formatMoney(income)}</strong></span>
    <span class="summary-chip"><span class="dot dot-expense"></span> Out <strong>${formatMoney(expenses)}</strong></span>
    <span class="summary-chip summary-chip-net ${net >= 0 ? 'is-positive' : 'is-negative'}">Net <strong>${formatMoney(net, { signed: true })}</strong></span>
  </div>`;
}

export function trendBadge(change, options = {}) {
  const meta = trendMeta(change, options);
  const iconName = meta.direction === 'up' ? 'trendUp' : meta.direction === 'down' ? 'trendDown' : 'info';
  return html`<span class="trend trend-${meta.tone}">${icon(iconName, 14)} ${meta.text}</span>`;
}

export function progressRow({ label, value, share, color, meta = '' }) {
  return html`<div class="progress-row">
    <div class="progress-top">
      <span class="progress-label">${categoryDot(color)} ${label}</span>
      <span class="progress-value">${value} ${meta ? html`<span class="progress-meta">${meta}</span>` : ''}</span>
    </div>
    ${meter(share, color)}
  </div>`;
}

export function badge(text, tone = 'neutral') {
  return html`<span class="badge badge-${tone}">${text}</span>`;
}

export function initialsAvatar(name, className = '') {
  const value = String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return html`<span class="avatar ${className}">${value || '?'}</span>`;
}

export function percentLabel(value) {
  return formatPercent(value, 1);
}

export function classList(...values) {
  return classNames(...values);
}

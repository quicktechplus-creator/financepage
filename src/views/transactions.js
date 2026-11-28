import { html, icon, raw } from '../html.js';
import { formatDate, formatMoney, monthLabel } from '../utils.js';
import {
  amountHtml,
  categoryOptions,
  emptyState,
  filterChips,
  pagination,
} from './components.js';
import { csrfInput } from './layout.js';

function filterHref(filters, page = 1) {
  const params = new URLSearchParams();
  if (filters.month && filters.month !== 'all') params.set('month', filters.month);
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.q) params.set('q', filters.q);
  if (filters.sort && filters.sort !== 'date_desc') params.set('sort', filters.sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return `/transactions${query ? `?${query}` : ''}`;
}

function currentUrl(filters, page = 1) {
  return filterHref(filters, page);
}

function transactionRow(transaction, { categories, csrf, returnTo, isDemo }) {
  return html`<tr>
    <td data-label="Date"><time datetime="${transaction.posted_on}">${formatDate(transaction.posted_on)}</time></td>
    <td data-label="Description" class="txn-desc-cell">
      <div class="txn-desc">
        <strong>${transaction.merchant}</strong>
        <span title="${transaction.description}">${transaction.description}</span>
      </div>
    </td>
    <td data-label="Category">
      <form method="post" action="/transactions/${transaction.id}/category" class="inline-category">
        ${csrfInput(csrf)}
        <input type="hidden" name="return_to" value="${returnTo}">
        <label class="sr-only" for="category-${transaction.id}">Category for ${transaction.merchant}</label>
        <select id="category-${transaction.id}" name="category_id" data-autosubmit>
          ${categoryOptions(categories, transaction.category_id)}
        </select>
        <button class="inline-save" type="submit" aria-label="Save category">${icon('check', 14)}</button>
      </form>
    </td>
    <td data-label="Account"><span class="account-tag">${transaction.account}</span></td>
    <td data-label="Amount" class="txn-amount-cell">${amountHtml(transaction.amount_cents, { signed: true })}</td>
    <td class="txn-actions">
      ${isDemo ? '' : html`<form method="post" action="/transactions/${transaction.id}/delete" data-confirm="Delete this transaction? This cannot be undone.">
        ${csrfInput(csrf)}
        <input type="hidden" name="return_to" value="${returnTo}">
        <button class="icon-button icon-button-danger" type="submit" title="Delete transaction" aria-label="Delete transaction">${icon('trash', 16)}</button>
      </form>`}
    </td>
  </tr>`;
}

export function transactionsPage({ user, data, categories, csrf, notice = null }) {
  const filters = data.filters;
  const hasFilters = filters.month !== 'all' || filters.category !== 'all' || Boolean(filters.q);
  const returnTo = currentUrl(filters, data.page);
  const content = html`
    <div class="page-head">
      <div>
        <p class="eyebrow">Ledger</p>
        <h2>Transactions</h2>
        <p class="page-sub">Search, filter, and correct categories. Changes teach the auto-categorizer.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-outline" href="/export.csv">${icon('download', 17)} Export CSV</a>
        <a class="btn btn-primary" href="/import">${icon('upload', 17)} Import CSV</a>
      </div>
    </div>

    <form class="filter-bar card" method="get" action="/transactions" role="search">
      <div class="search-field">
        <span class="search-icon">${icon('search', 17)}</span>
        <label class="sr-only" for="q">Search transactions</label>
        <input id="q" name="q" type="search" value="${filters.q}" placeholder="Search merchant or description…" maxlength="80">
      </div>
      <div class="filter-field">
        <label for="month">Month</label>
        <select id="month" name="month">
          <option value="all" ${filters.month === 'all' ? raw('selected') : ''}>All months</option>
          ${data.months.map((month) => html`<option value="${month}" ${filters.month === month ? raw('selected') : ''}>${monthLabel(month)}</option>`)}
        </select>
      </div>
      <div class="filter-field">
        <label for="category">Category</label>
        <select id="category" name="category">
          ${categoryOptions(categories, filters.category, { includeAll: true, allLabel: 'All categories' })}
        </select>
      </div>
      <div class="filter-field">
        <label for="sort">Sort</label>
        <select id="sort" name="sort">
          <option value="date_desc" ${filters.sort === 'date_desc' ? raw('selected') : ''}>Newest first</option>
          <option value="date_asc" ${filters.sort === 'date_asc' ? raw('selected') : ''}>Oldest first</option>
          <option value="amount_desc" ${filters.sort === 'amount_desc' ? raw('selected') : ''}>Largest amount</option>
          <option value="amount_asc" ${filters.sort === 'amount_asc' ? raw('selected') : ''}>Smallest amount</option>
        </select>
      </div>
      <div class="filter-actions">
        <button class="btn btn-primary" type="submit">${icon('filter', 16)} Apply</button>
        ${hasFilters ? html`<a class="btn btn-ghost" href="/transactions">Clear</a>` : ''}
      </div>
    </form>

    ${filterChips({ total: data.total, income: data.income, expenses: data.expenses })}

    <section class="card table-card">
      ${data.rows.length ? html`
        <div class="table-scroll">
          <table class="txn-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Category</th>
                <th scope="col">Account</th>
                <th scope="col" class="align-right">Amount</th>
                <th scope="col"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              ${data.rows.map((transaction) => transactionRow(transaction, { categories, csrf, returnTo, isDemo: user.isDemo }))}
            </tbody>
          </table>
        </div>
        ${pagination({ page: data.page, pages: data.pages, makeHref: (page) => filterHref(filters, page) })}
        <p class="table-foot">Showing ${data.rows.length.toLocaleString('en-US')} of ${data.total.toLocaleString('en-US')} transactions · ${formatMoney(data.income)} in · ${formatMoney(data.expenses)} out</p>
      ` : emptyState({
        iconName: hasFilters ? 'search' : 'transactions',
        title: hasFilters ? 'No matching transactions' : 'No transactions yet',
        message: hasFilters
          ? 'Try a different search, month, or category.'
          : 'Import a bank CSV or load sample data to build your ledger.',
        actions: hasFilters
          ? html`<a class="btn btn-outline" href="/transactions">Clear filters</a>`
          : html`<a class="btn btn-primary" href="/import">${icon('upload', 17)} Import a CSV</a>`,
      })}
    </section>
  `;

  return {
    title: 'Transactions',
    active: 'transactions',
    content,
    notice,
    wide: true,
  };
}

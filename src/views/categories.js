import { html, icon, raw } from '../html.js';
import { PALETTE } from '../palette.js';
import { colorClass } from '../palette.js';
import { formatMoney } from '../utils.js';
import { categoryDot, emptyState, meter } from './components.js';
import { csrfInput } from './layout.js';

function categoryCard(category, { user, csrf }) {
  return html`<article class="category-card">
    <div class="category-card-top">
      <span class="category-swatch ${colorClass(category.color)}">${icon('tags', 18)}</span>
      <div class="category-card-title">
        <strong>${category.name}</strong>
        <span>${category.is_system ? 'System category' : 'Your category'}</span>
      </div>
      ${category.is_system ? html`<span class="badge badge-neutral">Built in</span>` : (user.isDemo ? '' : html`<form method="post" action="/categories/${category.id}/delete" data-confirm="Delete this category? Its transactions will move to Uncategorized.">
        ${csrfInput(csrf)}
        <button class="icon-button icon-button-danger" type="submit" aria-label="Delete ${category.name}">${icon('trash', 15)}</button>
      </form>`)}
    </div>
    <div class="category-stats">
      <div><span>This month</span><strong>${formatMoney(category.month_spent)}</strong></div>
      <div><span>Transactions</span><strong>${category.tx_count}</strong></div>
      <div><span>Rules</span><strong>${category.rule_count}</strong></div>
    </div>
  </article>`;
}

function ruleRow(rule, { csrf, isDemo }) {
  const source = rule.user_id === 0 ? 'Built-in' : rule.is_learned ? 'Learned' : 'Custom';
  const tone = rule.user_id === 0 ? 'neutral' : rule.is_learned ? 'violet' : 'green';
  return html`<tr>
    <td><code class="rule-pattern">${rule.pattern}</code></td>
    <td><span class="cat-pill">${categoryDot(rule.category_color)} ${rule.category_name}</span></td>
    <td><span class="badge badge-${tone}">${source}</span></td>
    <td class="align-right">${rule.priority}</td>
    <td class="txn-actions">
      ${rule.user_id !== 0 && !isDemo ? html`<form method="post" action="/rules/${rule.id}/delete" data-confirm="Delete this rule?">
        ${csrfInput(csrf)}
        <button class="icon-button icon-button-danger" type="submit" aria-label="Delete rule ${rule.pattern}">${icon('trash', 15)}</button>
      </form>` : ''}
    </td>
  </tr>`;
}

export function categoriesPage({ user, csrf, categories, rules, notice = null, error = null }) {
  const customCount = categories.filter((category) => !category.is_system).length;
  const learnedCount = rules.filter((rule) => rule.is_learned).length;
  const content = html`
    <div class="page-head">
      <div>
        <p class="eyebrow">Organization</p>
        <h2>Categories & rules</h2>
        <p class="page-sub">Correct a category once and Ledgerly learns the merchant for next time.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="/transactions?category=${categories.find((c) => c.name === 'Uncategorized')?.id || ''}">${icon('tags', 17)} Review uncategorized</a>
      </div>
    </div>

    ${error ? html`<div class="alert alert-error" role="alert">${icon('alert', 18)}<span>${error}</span></div>` : ''}

    <div class="mini-stat-row">
      <div class="mini-stat"><span>Total categories</span><strong>${categories.length}</strong></div>
      <div class="mini-stat"><span>Your categories</span><strong>${customCount}</strong></div>
      <div class="mini-stat"><span>Auto-rules</span><strong>${rules.length}</strong></div>
      <div class="mini-stat"><span>Learned rules</span><strong>${learnedCount}</strong></div>
    </div>

    <div class="category-grid">
      ${categories.map((category) => categoryCard(category, { user, csrf }))}
      <article class="category-card category-add-card">
        <div class="category-card-top">
          <span class="category-swatch c-gray">${icon('plus', 18)}</span>
          <div class="category-card-title"><strong>Add a category</strong><span>Make it yours</span></div>
        </div>
        <form method="post" action="/categories" class="category-add-form">
          ${csrfInput(csrf)}
          <div class="field">
            <label class="sr-only" for="category-name">Category name</label>
            <input id="category-name" name="name" type="text" maxlength="40" placeholder="e.g. Pets, Side project" required>
          </div>
          <fieldset class="color-field">
            <legend class="sr-only">Color</legend>
            ${PALETTE.slice(0, 12).map((color, index) => html`<label class="color-option" title="${color.label}">
              <input type="radio" name="color" value="${color.hex}" ${index === 0 ? raw('checked') : ''}>
              <span class="swatch ${colorClass(color.hex)}"></span>
            </label>`)}
          </fieldset>
          <button class="btn btn-outline btn-block" type="submit">${icon('plus', 16)} Create category</button>
        </form>
      </article>
    </div>

    <section class="card rules-card">
      <div class="card-head">
        <div>
          <h3>Auto-categorization rules</h3>
          <p>Rules are matched against the raw description. Longer patterns win at the same priority.</p>
        </div>
        <span class="badge badge-green">${rules.length} active</span>
      </div>
      <form method="post" action="/rules" class="rule-add-form">
        ${csrfInput(csrf)}
        <div class="field">
          <label for="rule-pattern">When the description contains…</label>
          <input id="rule-pattern" name="pattern" type="text" maxlength="60" placeholder="e.g. trader joe" required>
        </div>
        <div class="field">
          <label for="rule-category">Categorize as</label>
          <select id="rule-category" name="category_id" required>
            ${categories.map((category) => html`<option value="${category.id}">${category.name}</option>`)}
          </select>
        </div>
        <button class="btn btn-primary" type="submit">${icon('plus', 16)} Add rule</button>
      </form>
      ${rules.length ? html`<div class="table-scroll">
        <table class="rules-table">
          <thead><tr><th>Pattern</th><th>Category</th><th>Source</th><th class="align-right">Priority</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${rules.map((rule) => ruleRow(rule, { csrf, isDemo: user.isDemo }))}</tbody>
        </table>
      </div>` : emptyState({
        iconName: 'tags',
        title: 'No rules yet',
        message: 'Add a pattern above or correct a transaction to create one automatically.',
      })}
      <p class="rules-note">${icon('info', 15)} Built-in rules cover common merchants and billers. Your learned rules take precedence and can be deleted at any time.</p>
    </section>
  `;
  return {
    title: 'Categories',
    active: 'categories',
    content,
    notice,
    wide: true,
  };
}

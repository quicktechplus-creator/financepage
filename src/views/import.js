import { html, icon, raw } from '../html.js';
import { formatDate, formatMoney } from '../utils.js';
import { amountHtml, categoryDot, columnOptions, emptyState } from './components.js';
import { csrfInput } from './layout.js';

function batchSummary(batch) {
  if (!batch) return '';
  const total = Number(batch.row_count || 0);
  return html`<section class="import-result card">
    <div class="import-result-head">
      <span class="import-result-icon">${icon('check', 28)}</span>
      <div>
        <p class="eyebrow">Import complete</p>
        <h3>${batch.filename}</h3>
        <p>${formatDate(batch.created_at.slice(0, 10))} · ${total.toLocaleString('en-US')} rows processed</p>
      </div>
      <a class="btn btn-primary" href="/transactions">View transactions ${icon('arrowUpRight', 16)}</a>
    </div>
    <div class="import-result-stats">
      <div><span>Imported</span><strong class="positive">${batch.imported_count}</strong></div>
      <div><span>Duplicates skipped</span><strong>${batch.duplicate_count}</strong></div>
      <div><span>Rows skipped</span><strong class="${batch.skipped_count ? 'negative' : ''}">${batch.skipped_count}</strong></div>
    </div>
    ${batch.duplicate_count ? html`<p class="import-result-note">${icon('info', 15)} Duplicates were detected by date, amount, account, and description — importing the same statement twice is safe.</p>` : ''}
    ${batch.skipped_count ? html`<p class="import-result-note">${icon('alert', 15)} Skipped rows had an invalid date or amount. Check the original CSV if the count looks high.</p>` : ''}
  </section>`;
}

function sampleCard(samples, csrf) {
  return html`<section class="card side-card">
    <div class="side-card-head">
      <span class="side-icon">${icon('file', 18)}</span>
      <h3>Sample files</h3>
    </div>
    <p class="side-copy">Not ready to use your own statement? Download one of these or load sample data directly into your account.</p>
    <div class="sample-list">
      ${samples.map((sample) => html`<a class="sample-row" href="/sample-data/${sample.filename}" download>
        <span class="sample-icon">${icon('download', 16)}</span>
        <span class="sample-copy"><strong>${sample.title}</strong><small>${sample.description}</small></span>
        <span class="badge badge-neutral">${sample.tag}</span>
      </a>`)}
    </div>
    <form method="post" action="/sample-data" class="sample-load">
      ${csrfInput(csrf)}
      <button class="btn btn-outline btn-block" type="submit">${icon('play', 16)} Load sample data</button>
    </form>
    <p class="side-hint">${icon('info', 14)} Sample data is added as a normal import and can be removed in Settings.</p>
  </section>`;
}

export function importPage({ user, csrf, notice = null, batch = null, error = null, samples = [] }) {
  const content = html`
    <div class="page-head">
      <div>
        <p class="eyebrow">Import</p>
        <h2>Bring in a bank statement.</h2>
        <p class="page-sub">Upload a CSV, review the detected columns, then import. Nothing is saved until you confirm.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="/transactions">${icon('transactions', 17)} View ledger</a>
      </div>
    </div>

    ${error ? html`<div class="alert alert-error" role="alert">${icon('alert', 18)}<span>${error}</span></div>` : ''}
    ${batchSummary(batch)}

    <div class="import-layout" id="upload">
      <section class="card upload-card">
        <div class="card-head">
          <div>
            <h3>Upload CSV</h3>
            <p>Comma, semicolon, tab, or pasted text. Up to 5 MB.</p>
          </div>
          <span class="badge badge-green">${icon('shield', 13)} Private</span>
        </div>
        <form method="post" action="/import/preview" id="upload-form" class="upload-form" enctype="multipart/form-data" data-upload-form>
          ${csrfInput(csrf)}
          <label class="dropzone" for="csv-file" data-dropzone>
            <input class="sr-only" id="csv-file" name="file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" data-file-input>
            <span class="dropzone-icon">${icon('upload', 28)}</span>
            <span class="dropzone-title">Drop your bank CSV here</span>
            <span class="dropzone-sub">or <strong>click to browse</strong> · .csv, .tsv, .txt</span>
            <span class="dropzone-status" data-file-status hidden></span>
          </label>
          <div class="upload-divider"><span>or paste CSV</span></div>
          <div class="field">
            <label class="sr-only" for="csv-input">Paste CSV content</label>
            <textarea id="csv-input" name="csv" rows="8" placeholder="Date,Description,Amount&#10;2026-11-02,WHOLE FOODS MKT #10234,-84.32&#10;2026-11-03,SQ *CHIPOTLE 1029,-14.75" data-csv-input spellcheck="false"></textarea>
          </div>
          <input type="hidden" name="filename" value="pasted-import.csv" data-filename-input>
          <div class="upload-actions">
            <p class="upload-note">${icon('info', 15)} You’ll review the column mapping before anything is imported.</p>
            <button class="btn btn-primary btn-large" type="submit" data-upload-submit>${icon('sparkles', 18)} Preview import</button>
          </div>
          <p class="upload-error" data-upload-error role="alert" hidden></p>
        </form>
      </section>
      <aside class="import-side">
        <section class="card side-card">
          <div class="side-card-head">
            <span class="side-icon">${icon('file', 18)}</span>
            <h3>What works</h3>
          </div>
          <ul class="check-list check-list-compact">
            <li>${icon('check', 16)} Quoted fields and escaped quotes</li>
            <li>${icon('check', 16)} Comma, semicolon, tab, pipe</li>
            <li>${icon('check', 16)} US, EU, ISO, and named dates</li>
            <li>${icon('check', 16)} Signed amounts or debit/credit</li>
            <li>${icon('check', 16)} Currency symbols and parentheses</li>
            <li>${icon('check', 16)} Duplicate fingerprinting</li>
          </ul>
          <div class="side-divider"></div>
          <p class="side-copy">Descriptions are kept exactly as the bank wrote them; Ledgerly adds a cleaned merchant name for charts and grouping.</p>
        </section>
        ${sampleCard(samples, csrf)}
        <section class="side-privacy">
          ${icon('lock', 18)}
          <p>Files are parsed on this server. Drafts expire after two hours and are deleted after import.</p>
        </section>
      </aside>
    </div>
  `;
  return {
    title: 'Import CSV',
    active: 'import',
    content,
    notice,
    wide: true,
  };
}

function mappingSelect(label, name, optionsHtml, hint = '') {
  return html`<div class="field">
    <label for="map-${name}">${label}</label>
    <select id="map-${name}" name="${name}">${optionsHtml}</select>
    ${hint ? html`<p class="field-hint">${hint}</p>` : ''}
  </div>`;
}

export function importPreviewPage({ user, csrf, preview, error = null, notice = null }) {
  const mapping = preview.mapping;
  const content = html`
    <div class="page-head">
      <div>
        <p class="eyebrow">Step 2 of 2</p>
        <h2>Review your import.</h2>
        <p class="page-sub">Check the detected mapping and the first few rows. Adjust anything that looks off.</p>
      </div>
      <div class="page-actions">
        <a class="btn btn-ghost" href="/import">${icon('chevronLeft', 17)} Start over</a>
      </div>
    </div>

    ${error ? html`<div class="alert alert-error" role="alert">${icon('alert', 18)}<span>${error}</span></div>` : ''}

    <section class="import-summary card">
      <div class="import-summary-file">
        <span class="file-icon">${icon('file', 20)}</span>
        <div><strong>${preview.filename}</strong><span>${preview.rowCount.toLocaleString('en-US')} transaction rows · ${preview.delimiterLabel} delimiter · ${preview.encoding}</span></div>
      </div>
      <div class="import-summary-tags">
        <span class="badge ${preview.hasHeader ? 'badge-green' : 'badge-amber'}">${preview.hasHeader ? 'Header detected' : 'No header row'}</span>
        <span class="badge badge-neutral">${preview.columnCount} columns</span>
      </div>
    </section>

    ${preview.warnings.length ? html`<div class="alert alert-warning" role="status">
      ${icon('alert', 18)}
      <div><strong>Review these before importing</strong><ul>${preview.warnings.map((warning) => html`<li>${warning}</li>`)}</ul></div>
    </div>` : ''}

    <form method="post" action="/import/commit" class="mapping-form">
      ${csrfInput(csrf)}
      <input type="hidden" name="draft" value="${preview.token}">

      <section class="card mapping-card">
        <div class="card-head">
          <div>
            <h3>Map columns</h3>
            <p>We’ve filled these in from the header row and sample values.</p>
          </div>
          <span class="badge badge-neutral">${mapping.confidence === 'high' ? 'High confidence' : mapping.confidence === 'medium' ? 'Medium confidence' : 'Check mapping'}</span>
        </div>
        <div class="mapping-grid">
          ${mappingSelect('Date column', 'date_col', columnOptions(preview.headers, mapping.dateCol), 'Required.')}
          ${mappingSelect('Date format', 'date_order', html`
            <option value="auto" ${mapping.dateOrderMode === 'auto' ? raw('selected') : ''}>Auto-detect (${mapping.dateOrder === 'dmy' ? 'day-first' : 'month-first'})</option>
            <option value="mdy" ${mapping.dateOrderMode === 'mdy' ? raw('selected') : ''}>Month first (US)</option>
            <option value="dmy" ${mapping.dateOrderMode === 'dmy' ? raw('selected') : ''}>Day first (EU)</option>
          `, 'Ambiguous dates default to the detected order.')}
          ${mappingSelect('Description column', 'desc_col', columnOptions(preview.headers, mapping.descCol), 'Required. The raw bank description is kept.')}
          ${mappingSelect('Amount format', 'amount_mode', html`
            <option value="single" ${mapping.amountMode === 'single' ? raw('selected') : ''}>One signed amount column</option>
            <option value="debitcredit" ${mapping.amountMode === 'debitcredit' ? raw('selected') : ''}>Separate debit and credit columns</option>
          `)}
          <div data-amount-single class="${mapping.amountMode === 'single' ? '' : 'is-hidden'}">
            ${mappingSelect('Amount column', 'amount_col', columnOptions(preview.headers, mapping.amountCol), 'Negative values are expenses; positive values are income.')}
          </div>
          <div data-amount-split class="mapping-split ${mapping.amountMode === 'debitcredit' ? '' : 'is-hidden'}">
            ${mappingSelect('Debit column', 'debit_col', columnOptions(preview.headers, mapping.debitCol, { includeNone: true }), 'Money out.')}
            ${mappingSelect('Credit column', 'credit_col', columnOptions(preview.headers, mapping.creditCol, { includeNone: true }), 'Money in.')}
          </div>
          <div class="field">
            <label for="map-account">Account label</label>
            <input id="map-account" name="account" type="text" value="Imported" maxlength="60" placeholder="Everyday Checking">
            <p class="field-hint">Used when the CSV has no account column.</p>
          </div>
          ${mappingSelect('Category column (optional)', 'category_col', columnOptions(preview.headers, mapping.categoryCol, { includeNone: true, noneLabel: 'Don’t use a category column' }), 'If present, matching category names are used; otherwise rules apply.')}
        </div>
        <div class="mapping-checks">
          <label class="checkbox-label"><input type="hidden" name="respect_category" value="0"><input type="checkbox" name="respect_category" value="1" ${mapping.respectCategory ? raw('checked') : ''}> <span>Use the CSV category column when it matches an existing category</span></label>
          <label class="checkbox-label"><input type="checkbox" name="flip_sign" value="1"> <span>Flip the sign of every amount (for exports that invert income/expenses)</span></label>
        </div>
      </section>

      <section class="card preview-card">
        <div class="card-head">
          <div>
            <h3>Row preview</h3>
            <p>First ${preview.sampleRows.length} rows after parsing. Invalid rows will be skipped.</p>
          </div>
          <span class="badge badge-neutral">${preview.rulesCount} rules ready</span>
        </div>
        <div class="table-scroll">
          <table class="preview-table">
            <thead><tr><th>Date</th><th>Merchant</th><th>Raw description</th><th class="align-right">Amount</th><th>Guessed category</th></tr></thead>
            <tbody>
              ${preview.sampleRows.map((row) => html`<tr class="${row.valid ? '' : 'row-invalid'}">
                <td>${row.date ? formatDate(row.date) : html`<span class="invalid-value">${row.rawDate || 'Missing'}</span>`}</td>
                <td><strong>${row.merchant || '—'}</strong></td>
                <td class="preview-desc">${row.description || '—'}</td>
                <td class="align-right">${row.amount === null ? html`<span class="invalid-value">Invalid</span>` : amountHtml(row.amount, { signed: true })}</td>
                <td>${row.category ? html`<span class="cat-pill">${categoryDot(row.category.color)} ${row.category.name}</span>` : html`<span class="cat-pill cat-pill-muted">Uncategorized</span>`}</td>
              </tr>`)}
            </tbody>
          </table>
        </div>
        <div class="mapping-actions">
          <a class="btn btn-ghost" href="/import">Cancel</a>
          <button class="btn btn-primary btn-large" type="submit">${icon('upload', 18)} Import ${preview.rowCount.toLocaleString('en-US')} transactions</button>
        </div>
        <p class="mapping-note">${icon('shield', 15)} Rows are inserted in a single database transaction. Duplicates are skipped automatically.</p>
      </section>
    </form>
  `;
  return {
    title: 'Review import',
    active: 'import',
    content,
    notice,
    wide: true,
  };
}

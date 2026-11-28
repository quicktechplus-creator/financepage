import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { nowIso, randomToken, sha256Hex } from '../utils.js';
import { parseCsv, detectDelimiter, delimiterLabel } from '../csv/parser.js';
import { detectHeader, sniffMapping } from '../csv/detect.js';
import { parseDate } from '../csv/dates.js';
import { parseAmount } from '../csv/amounts.js';
import { cleanMerchant, normalizeText } from '../csv/merchant.js';
import { categorize, suggestCategory } from '../csv/categorize.js';
import {
  categoriesById,
  categoriesByName,
  fallbackCategoryId,
  getRulesForUser,
  listCategories,
} from './categories.js';

export class ImportError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ImportError';
    this.status = 400;
  }
}

export function decodeBuffer(buffer) {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(buffer), encoding: 'Windows-1252' };
  }
}

export function sanitizeFilename(value) {
  const base = path.basename(String(value || 'import.csv')).replace(/[^\w.\- ()]+/g, '_');
  return (base || 'import.csv').slice(0, 120);
}

export function prepareImport(buffer, filename = 'import.csv', options = {}) {
  const maxBytes = options.maxBytes || config.maxUploadBytes;
  if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(String(buffer ?? ''), 'utf8');
  if (!buffer.length) throw new ImportError('That file is empty.');
  if (buffer.length > maxBytes) {
    throw new ImportError(`Files need to be smaller than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }

  const { text, encoding } = decodeBuffer(buffer);
  const detection = detectDelimiter(text);
  const parsed = parseCsv(text, {
    delimiter: detection.delimiter,
    maxRows: options.maxRows || config.maxImportRows,
  });
  if (!parsed.rows.length) throw new ImportError('No rows were found in that CSV.');

  const hasHeader = detectHeader(parsed.rows);
  let headers;
  let dataRows;
  if (hasHeader) {
    headers = parsed.rows[0].map((value, index) => {
      const clean = String(value ?? '').trim();
      return clean || `Column ${index + 1}`;
    });
    dataRows = parsed.rows.slice(1);
  } else {
    headers = parsed.rows[0].map((_, index) => `Column ${index + 1}`);
    dataRows = parsed.rows;
  }

  if (!dataRows.length) {
    throw new ImportError('The CSV has a header row but no transaction rows.');
  }

  const mapping = sniffMapping(headers, dataRows);
  const warnings = [...parsed.warnings, ...mapping.warnings];
  if (encoding !== 'UTF-8') {
    warnings.push(`Decoded as ${encoding}; check accents and special characters.`);
  }
  const columnCount = headers.length;
  const inconsistent = dataRows.filter((row) => row.length !== columnCount).length;
  if (inconsistent > 0) {
    warnings.push(
      `${inconsistent.toLocaleString('en-US')} row${inconsistent === 1 ? '' : 's'} had a different number of columns; missing values will be treated as blank.`,
    );
  }
  if (!hasHeader) {
    warnings.push('No header row was detected. Map the columns below before importing.');
  }
  if (mapping.confidence === 'low') {
    warnings.push('Column detection is unsure — review the mapping before importing.');
  }

  return {
    filename: sanitizeFilename(filename),
    encoding,
    delimiter: parsed.delimiter,
    delimiterLabel: delimiterLabel(parsed.delimiter),
    hasHeader,
    headers,
    dataRows,
    rowCount: dataRows.length,
    columnCount,
    mapping,
    warnings: [...new Set(warnings)],
    truncated: parsed.truncated,
  };
}

function toColumnIndex(value, fallback, headers) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number >= headers.length) return fallback;
  return number;
}

export function resolveMapping(prepared, options = {}, { strict = true } = {}) {
  const { headers, mapping } = prepared;
  const dateCol = toColumnIndex(options.date_col, mapping.date, headers);
  const descCol = toColumnIndex(options.desc_col, mapping.description, headers);
  let amountMode = options.amount_mode === 'debitcredit' ? 'debitcredit' : options.amount_mode === 'single' ? 'single' : mapping.amountMode;
  if (amountMode !== 'debitcredit' && amountMode !== 'single') amountMode = 'single';

  const amountCol = toColumnIndex(options.amount_col, mapping.amount, headers);
  const debitCol = toColumnIndex(options.debit_col, mapping.debit, headers);
  const creditCol = toColumnIndex(options.credit_col, mapping.credit, headers);
  const categoryCol = toColumnIndex(options.category_col, mapping.category, headers);
  const dateOrderRaw = String(options.date_order || 'auto');
  const dateOrderMode = ['mdy', 'dmy'].includes(dateOrderRaw) ? dateOrderRaw : 'auto';
  const dateOrder = dateOrderMode === 'auto' ? mapping.dateOrder : dateOrderMode;
  const respectCategory =
    options.respect_category === '1' ||
    options.respect_category === true ||
    (options.respect_category === undefined && mapping.category >= 0);

  if (strict && dateCol < 0) throw new ImportError('Choose the column that contains the transaction date.');
  if (strict && descCol < 0) throw new ImportError('Choose the column that contains the description.');
  if (strict && amountMode === 'single' && amountCol < 0) {
    throw new ImportError('Choose the amount column, or switch to separate debit/credit columns.');
  }
  if (strict && amountMode === 'debitcredit' && debitCol < 0 && creditCol < 0) {
    throw new ImportError('Choose at least one debit or credit column.');
  }

  return {
    dateCol,
    descCol,
    amountMode,
    amountCol,
    debitCol,
    creditCol,
    categoryCol: respectCategory ? categoryCol : -1,
    dateOrder,
    dateOrderMode,
    respectCategory,
    flipSign: options.flip_sign === '1' || options.flip_sign === true,
    account: String(options.account || 'Imported').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Imported',
  };
}

function amountFromRow(row, resolved) {
  if (resolved.amountMode === 'single') {
    return parseAmount(row[resolved.amountCol]);
  }
  const debit = resolved.debitCol >= 0 ? parseAmount(row[resolved.debitCol]) : null;
  const credit = resolved.creditCol >= 0 ? parseAmount(row[resolved.creditCol]) : null;
  if (debit === null && credit === null) return null;
  const debitValue = debit !== null ? Math.abs(debit) : 0;
  const creditValue = credit !== null ? Math.abs(credit) : 0;
  return creditValue - debitValue;
}

export function previewPayload(db, userId, prepared, token = null, overrideOptions = null) {
  const categories = listCategories(db, userId);
  const categoryMap = categoriesById(categories);
  const categoryNameMap = categoriesByName(categories);
  const rules = getRulesForUser(db, userId);
  const fallback = fallbackCategoryId(db);
  const resolved = resolveMapping(prepared, overrideOptions || {}, { strict: false });

  const sampleRows = prepared.dataRows.slice(0, 8).map((row, index) => {
    const date = parseDate(row[resolved.dateCol], { order: resolved.dateOrder });
    let amount = amountFromRow(row, resolved);
    if (amount !== null && resolved.flipSign) amount = -amount;
    const description = String(row[resolved.descCol] ?? '').trim();
    const merchant = description ? cleanMerchant(description) : '';
    let category = null;
    if (resolved.respectCategory && resolved.categoryCol >= 0) {
      const rawCategory = String(row[resolved.categoryCol] ?? '').trim().toLowerCase();
      category = rawCategory ? categoryNameMap.get(rawCategory) || null : null;
    }
    if (!category) {
      category = suggestCategory(description, rules, categoryMap);
    }
    if (!category) category = categoryMap.get(fallback) || null;
    return {
      index: index + 1,
      date,
      description,
      merchant,
      amount,
      category,
      rawDate: row[resolved.dateCol],
      valid: Boolean(date) && amount !== null && amount !== 0,
    };
  });

  return {
    token,
    filename: prepared.filename,
    encoding: prepared.encoding,
    delimiter: prepared.delimiter,
    delimiterLabel: prepared.delimiterLabel,
    hasHeader: prepared.hasHeader,
    headers: prepared.headers,
    rowCount: prepared.rowCount,
    columnCount: prepared.columnCount,
    mapping: { ...prepared.mapping, ...resolved, dateOrder: resolved.dateOrder },
    warnings: prepared.warnings,
    sampleRows,
    categories,
    rulesCount: rules.length,
  };
}

export function saveDraft(db, userId, prepared, buffer) {
  fs.mkdirSync(config.tmpDir, { recursive: true });
  const token = randomToken(24);
  const filePath = path.join(config.tmpDir, `${token}.csv`);
  fs.writeFileSync(filePath, buffer);
  db.prepare(
    `INSERT INTO import_drafts (user_id, token, filename, file_path, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(userId, token, prepared.filename, filePath, nowIso());
  return token;
}

export function loadDraft(db, userId, token) {
  const draft = db
    .prepare('SELECT * FROM import_drafts WHERE token = ? AND user_id = ?')
    .get(String(token || ''), userId);
  if (!draft) throw new ImportError('That import preview expired. Please upload the file again.');
  const age = Date.now() - new Date(draft.created_at).getTime();
  if (age > 2 * 60 * 60 * 1000) {
    removeDraft(db, draft);
    throw new ImportError('That import preview expired. Please upload the file again.');
  }
  if (!fs.existsSync(draft.file_path)) {
    db.prepare('DELETE FROM import_drafts WHERE id = ?').run(draft.id);
    throw new ImportError('The uploaded file is no longer available. Please upload it again.');
  }
  return draft;
}

export function readDraftBuffer(draft) {
  return fs.readFileSync(draft.file_path);
}

function removeDraft(db, draft) {
  try {
    fs.rmSync(draft.file_path, { force: true });
  } catch {
    // Best effort.
  }
  db.prepare('DELETE FROM import_drafts WHERE id = ?').run(draft.id);
}

export function deleteDraft(db, userId, token) {
  const draft = db
    .prepare('SELECT * FROM import_drafts WHERE token = ? AND user_id = ?')
    .get(token, userId);
  if (draft) removeDraft(db, draft);
}

export function commitPrepared(db, userId, prepared, options = {}) {
  const resolved = resolveMapping(prepared, options);
  const categories = listCategories(db, userId);
  const categoryMap = categoriesById(categories);
  const categoryNameMap = categoriesByName(categories);
  const fallback = fallbackCategoryId(db);
  if (!fallback) throw new ImportError('The Uncategorized system category is missing.');
  const rules = getRulesForUser(db, userId);
  const accountColumn = prepared.mapping.account;

  const insertBatch = db.prepare(
    `INSERT INTO import_batches
      (user_id, filename, row_count, imported_count, duplicate_count, skipped_count, created_at)
     VALUES (?, ?, ?, 0, 0, 0, ?)`,
  );
  const insertTransaction = db.prepare(
    `INSERT OR IGNORE INTO transactions
      (user_id, batch_id, posted_on, description, merchant, amount_cents, category_id,
       account, source_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  let batchId = null;
  let imported = 0;
  let duplicates = 0;
  let skipped = 0;
  const skipDetails = [];

  db.exec('BEGIN IMMEDIATE');
  try {
    const batchResult = insertBatch.run(userId, prepared.filename, prepared.rowCount, nowIso());
    batchId = Number(batchResult.lastInsertRowid);

    for (let index = 0; index < prepared.dataRows.length; index += 1) {
      const row = prepared.dataRows[index];
      if (!row || !row.some((value) => String(value ?? '').trim() !== '')) {
        skipped += 1;
        continue;
      }

      const date = parseDate(row[resolved.dateCol], { order: resolved.dateOrder });
      if (!date) {
        skipped += 1;
        if (skipDetails.length < 12) {
          skipDetails.push({
            row: index + (prepared.hasHeader ? 2 : 1),
            reason: `Invalid date "${String(row[resolved.dateCol] ?? '').slice(0, 30)}"`,
          });
        }
        continue;
      }

      let amount = amountFromRow(row, resolved);
      if (amount === null) {
        skipped += 1;
        if (skipDetails.length < 12) {
          skipDetails.push({ row: index + (prepared.hasHeader ? 2 : 1), reason: 'Missing or invalid amount' });
        }
        continue;
      }
      if (resolved.flipSign) amount = -amount;
      if (amount === 0) {
        skipped += 1;
        if (skipDetails.length < 12) {
          skipDetails.push({ row: index + (prepared.hasHeader ? 2 : 1), reason: 'Zero amount' });
        }
        continue;
      }

      let description = String(row[resolved.descCol] ?? '').replace(/\s+/g, ' ').trim();
      if (!description) description = 'Imported transaction';
      description = description.slice(0, 500);
      const merchant = cleanMerchant(description);

      let category = null;
      if (resolved.respectCategory && resolved.categoryCol >= 0) {
        const rawCategory = String(row[resolved.categoryCol] ?? '').trim().toLowerCase();
        if (rawCategory) category = categoryNameMap.get(rawCategory) || null;
      }
      if (!category) {
        category = categoryMap.get(categorize(description, rules, { fallbackId: fallback }));
      }
      if (!category) category = categoryMap.get(fallback);

      const rowAccount =
        accountColumn >= 0 && String(row[accountColumn] ?? '').trim()
          ? String(row[accountColumn]).replace(/\s+/g, ' ').trim().slice(0, 60)
          : resolved.account;
      const account = rowAccount || 'Imported';
      const sourceHash = sha256Hex(
        `${date}|${amount}|${account}|${normalizeText(description)}`,
      ).slice(0, 40);

      const result = insertTransaction.run(
        userId,
        batchId,
        date,
        description,
        merchant,
        amount,
        category.id,
        account,
        sourceHash,
        nowIso(),
      );
      if (result.changes) imported += 1;
      else duplicates += 1;
    }

    db.prepare(
      `UPDATE import_batches
       SET imported_count = ?, duplicate_count = ?, skipped_count = ?
       WHERE id = ?`,
    ).run(imported, duplicates, skipped, batchId);

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  return {
    batchId,
    filename: prepared.filename,
    imported,
    duplicates,
    skipped,
    total: prepared.rowCount,
    skipDetails,
    account: resolved.account,
  };
}

export function commitDraft(db, userId, token, options = {}) {
  const draft = loadDraft(db, userId, token);
  const buffer = readDraftBuffer(draft);
  const prepared = prepareImport(buffer, draft.filename);
  const summary = commitPrepared(db, userId, prepared, options);
  removeDraft(db, draft);
  return summary;
}

export function getDraftPreview(db, userId, token, overrideOptions = null) {
  const draft = loadDraft(db, userId, token);
  const buffer = readDraftBuffer(draft);
  const prepared = prepareImport(buffer, draft.filename);
  return previewPayload(db, userId, prepared, token, overrideOptions);
}

export function importBuffer(db, userId, filename, buffer, options = {}) {
  const prepared = prepareImport(buffer, filename);
  return commitPrepared(db, userId, prepared, options);
}

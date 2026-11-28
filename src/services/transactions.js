import { config } from '../config.js';
import { csvEscape, escapeLike } from '../utils.js';
import { formatCentsPlain } from '../csv/amounts.js';
import { fallbackCategoryId, learnRule } from './categories.js';

const SORTS = {
  date_desc: 't.posted_on DESC, t.id DESC',
  date_asc: 't.posted_on ASC, t.id ASC',
  amount_desc: 't.amount_cents DESC, t.id DESC',
  amount_asc: 't.amount_cents ASC, t.id ASC',
};

function buildFilters(userId, { month, category, q }) {
  const conditions = ['t.user_id = ?'];
  const params = [userId];
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    conditions.push('substr(t.posted_on, 1, 7) = ?');
    params.push(month);
  }
  if (category && Number.isInteger(Number(category)) && Number(category) > 0) {
    conditions.push('t.category_id = ?');
    params.push(Number(category));
  }
  if (q) {
    conditions.push("(t.description LIKE ? ESCAPE '\\' OR t.merchant LIKE ? ESCAPE '\\')");
    const like = `%${escapeLike(String(q).slice(0, 80))}%`;
    params.push(like, like);
  }
  return { where: conditions.join(' AND '), params };
}

export function listTransactions(db, userId, filters = {}) {
  const month = filters.month || 'all';
  const category = filters.category || 'all';
  const q = String(filters.q || '').trim();
  const sort = SORTS[filters.sort] ? filters.sort : 'date_desc';
  const pageSize = config.pageSize;
  const requestedPage = Math.max(1, Number(filters.page) || 1);

  const { where, params } = buildFilters(userId, { month, category, q });

  const totals = db
    .prepare(
      `SELECT COUNT(*) AS count,
        COALESCE(SUM(CASE WHEN t.amount_cents > 0 THEN t.amount_cents ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN t.amount_cents < 0 THEN -t.amount_cents ELSE 0 END), 0) AS expenses
       FROM transactions t WHERE ${where}`,
    )
    .get(...params);

  const pages = Math.max(1, Math.ceil(totals.count / pageSize));
  const page = Math.min(requestedPage, pages);
  const offset = (page - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT t.*, c.name AS category_name, c.color AS category_color
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE ${where}
       ORDER BY ${SORTS[sort]}
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset);

  const months = db
    .prepare(
      `SELECT DISTINCT substr(posted_on, 1, 7) AS month
       FROM transactions WHERE user_id = ? ORDER BY month DESC`,
    )
    .all(userId)
    .map((row) => row.month);

  return {
    rows,
    months,
    total: totals.count,
    income: totals.income,
    expenses: totals.expenses,
    page,
    pages,
    pageSize,
    filters: { month, category, q, sort },
  };
}

export function getTransaction(db, userId, id) {
  return db
    .prepare(
      `SELECT t.*, c.name AS category_name, c.color AS category_color
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.id = ? AND t.user_id = ?`,
    )
    .get(id, userId);
}

export function updateTransactionCategory(db, userId, id, categoryId) {
  const transaction = getTransaction(db, userId, id);
  if (!transaction) return null;
  const category = db
    .prepare('SELECT * FROM categories WHERE id = ? AND user_id IN (0, ?)')
    .get(categoryId, userId);
  if (!category) return null;
  db.prepare('UPDATE transactions SET category_id = ? WHERE id = ? AND user_id = ?')
    .run(categoryId, id, userId);
  let learned = null;
  if (category.name.toLowerCase() !== 'uncategorized') {
    learned = learnRule(db, userId, transaction.description, categoryId);
  }
  return { transaction: getTransaction(db, userId, id), category, learned };
}

export function deleteTransaction(db, userId, id) {
  return db
    .prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?')
    .run(id, userId).changes > 0;
}

export function transactionCounts(db, userId) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count,
        MIN(posted_on) AS first_date,
        MAX(posted_on) AS last_date,
        COALESCE(SUM(amount_cents), 0) AS net
       FROM transactions WHERE user_id = ?`,
    )
    .get(userId);
  const batches = db
    .prepare('SELECT COUNT(*) AS count FROM import_batches WHERE user_id = ?')
    .get(userId);
  return { ...row, batches: batches.count };
}

export function deleteAllTransactions(db, userId) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM import_drafts WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM transactions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM import_batches WHERE user_id = ?').run(userId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function exportTransactionsCsv(db, userId) {
  const rows = db
    .prepare(
      `SELECT t.posted_on, t.description, t.merchant, c.name AS category,
              t.amount_cents, t.account
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ?
       ORDER BY t.posted_on DESC, t.id DESC`,
    )
    .all(userId);
  const lines = [['Date', 'Description', 'Merchant', 'Category', 'Amount', 'Account'].join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.posted_on,
        csvEscape(row.description),
        csvEscape(row.merchant),
        csvEscape(row.category),
        formatCentsPlain(row.amount_cents),
        csvEscape(row.account),
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function getUncategorizedCount(db, userId) {
  const fallback = fallbackCategoryId(db);
  return db
    .prepare('SELECT COUNT(*) AS count FROM transactions WHERE user_id = ? AND category_id = ?')
    .get(userId, fallback).count;
}

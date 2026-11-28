import { nowIso, monthKey } from '../utils.js';
import { cleanMerchant, merchantKey } from '../csv/merchant.js';
import { matchRule, prepareRules } from '../csv/categorize.js';
import { isValidColor } from '../palette.js';

export class CategoryError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CategoryError';
  }
}

export function listCategories(db, userId) {
  const monthStart = `${monthKey()}-01`;
  return db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM transactions t
          WHERE t.user_id = ? AND t.category_id = c.id) AS tx_count,
        (SELECT COALESCE(SUM(-t.amount_cents), 0) FROM transactions t
          WHERE t.user_id = ? AND t.category_id = c.id
            AND t.amount_cents < 0 AND t.posted_on >= ?) AS month_spent,
        (SELECT COUNT(*) FROM category_rules r
          WHERE r.user_id IN (0, ?) AND r.category_id = c.id) AS rule_count
       FROM categories c
       WHERE c.user_id IN (0, ?)
       ORDER BY c.is_system DESC, c.name COLLATE NOCASE`,
    )
    .all(userId, userId, monthStart, userId, userId);
}

export function categoriesById(categories) {
  return new Map(categories.map((category) => [category.id, category]));
}

export function categoriesByName(categories) {
  return new Map(categories.map((category) => [category.name.toLowerCase(), category]));
}

export function fallbackCategoryId(db) {
  return db
    .prepare("SELECT id FROM categories WHERE user_id = 0 AND name = 'Uncategorized'")
    .get()?.id;
}

export function incomeCategoryId(db) {
  return db
    .prepare("SELECT id FROM categories WHERE user_id = 0 AND name = 'Income'")
    .get()?.id;
}

export function getRulesForUser(db, userId) {
  const rules = db
    .prepare(
      `SELECT r.* FROM category_rules r
       WHERE r.user_id IN (0, ?)
       ORDER BY r.priority DESC, length(r.pattern) DESC, r.pattern`,
    )
    .all(userId);
  return prepareRules(rules);
}

export function listRules(db, userId) {
  return db
    .prepare(
      `SELECT r.*, c.name AS category_name, c.color AS category_color
       FROM category_rules r
       JOIN categories c ON c.id = r.category_id
       WHERE r.user_id IN (0, ?)
       ORDER BY r.user_id DESC, r.priority DESC, length(r.pattern) DESC, r.pattern`,
    )
    .all(userId);
}

export function createCategory(db, userId, { name, color }) {
  const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
  if (cleanName.length < 2) throw new CategoryError('Category names need at least 2 characters.');
  if (cleanName.length > 40) throw new CategoryError('Keep category names under 40 characters.');
  if (!isValidColor(color)) throw new CategoryError('Choose one of the available colors.');
  const existing = db
    .prepare('SELECT id FROM categories WHERE user_id = ? AND name = ? COLLATE NOCASE')
    .get(userId, cleanName);
  if (existing) throw new CategoryError('You already have a category with that name.');
  const result = db
    .prepare(
      'INSERT INTO categories (user_id, name, color, is_system, created_at) VALUES (?, ?, ?, 0, ?)',
    )
    .run(userId, cleanName, String(color).toLowerCase(), nowIso());
  return Number(result.lastInsertRowid);
}

export function deleteCategory(db, userId, categoryId) {
  const category = db
    .prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?')
    .get(categoryId, userId);
  if (!category) throw new CategoryError('That category does not exist or is a system category.');
  if (category.is_system) throw new CategoryError('System categories cannot be deleted.');
  const fallback = fallbackCategoryId(db);
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('UPDATE transactions SET category_id = ? WHERE user_id = ? AND category_id = ?')
      .run(fallback, userId, categoryId);
    db.prepare('DELETE FROM category_rules WHERE category_id = ?').run(categoryId);
    db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?').run(categoryId, userId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function createRule(db, userId, { pattern, categoryId }) {
  const cleanPattern = String(pattern || '').replace(/\s+/g, ' ').trim();
  if (cleanPattern.length < 2) throw new CategoryError('Rules need at least 2 characters.');
  if (cleanPattern.length > 60) throw new CategoryError('Keep rule patterns under 60 characters.');
  const category = db
    .prepare('SELECT id FROM categories WHERE id = ? AND user_id IN (0, ?)')
    .get(categoryId, userId);
  if (!category) throw new CategoryError('Choose a valid category.');
  const existing = db
    .prepare('SELECT id FROM category_rules WHERE user_id = ? AND pattern = ? COLLATE NOCASE')
    .get(userId, cleanPattern);
  if (existing) throw new CategoryError('You already have a rule with that pattern.');
  db.prepare(
    `INSERT INTO category_rules (user_id, pattern, category_id, priority, is_learned, created_at)
     VALUES (?, ?, ?, 100, 0, ?)`,
  ).run(userId, cleanPattern.toLowerCase(), categoryId, nowIso());
}

export function deleteRule(db, userId, ruleId) {
  const result = db
    .prepare('DELETE FROM category_rules WHERE id = ? AND user_id = ?')
    .run(ruleId, userId);
  if (!result.changes) throw new CategoryError('That rule does not exist or is built in.');
}

export function learnRule(db, userId, description, categoryId) {
  // Learn from the cleaned merchant name rather than the raw bank line so a
  // reference number in the middle of a description cannot break matching.
  const merchant = cleanMerchant(description);
  if (!merchant || merchant === 'Unknown merchant') return null;
  const pattern = merchantKey(merchant);
  if (!pattern) return null;
  const category = db
    .prepare('SELECT id FROM categories WHERE id = ? AND user_id IN (0, ?)')
    .get(categoryId, userId);
  if (!category) return null;
  db.prepare(
    `INSERT INTO category_rules (user_id, pattern, category_id, priority, is_learned, created_at)
     VALUES (?, ?, ?, 100, 1, ?)
     ON CONFLICT DO UPDATE SET
       category_id = excluded.category_id,
       priority = excluded.priority,
       is_learned = 1`,
  ).run(userId, pattern, categoryId, nowIso());
  return pattern;
}

export function recategorizeUncategorized(db, userId) {
  const fallback = fallbackCategoryId(db);
  const rules = getRulesForUser(db, userId);
  const rows = db
    .prepare('SELECT id, description FROM transactions WHERE user_id = ? AND category_id = ?')
    .all(userId, fallback);
  const update = db.prepare('UPDATE transactions SET category_id = ? WHERE id = ?');
  let changed = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const row of rows) {
      const match = matchRule(row.description, rules);
      if (match && match.category_id !== fallback) {
        update.run(match.category_id, row.id);
        changed += 1;
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return changed;
}

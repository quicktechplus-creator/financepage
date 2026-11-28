import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.js';
import { createUser } from '../src/auth.js';
import { matchRule, categorize, prepareRules } from '../src/csv/categorize.js';
import {
  getRulesForUser,
  fallbackCategoryId,
  incomeCategoryId,
  createCategory,
  deleteCategory,
  createRule,
  learnRule,
  recategorizeUncategorized,
  CategoryError,
} from '../src/services/categories.js';

let hashSeq = 0;
function addTransaction(db, userId, { postedOn, description, amountCents, categoryId }) {
  hashSeq += 1;
  const result = db
    .prepare(
      `INSERT INTO transactions
         (user_id, posted_on, description, merchant, amount_cents, category_id, account, source_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Test', ?, ?)`,
    )
    .run(
      userId,
      postedOn,
      description,
      description,
      amountCents,
      categoryId,
      `test-hash-${hashSeq}`,
      new Date().toISOString(),
    );
  return { id: Number(result.lastInsertRowid) };
}

function setup() {
  const db = createDatabase(':memory:');
  const user = createUser(db, {
    email: `cat-${Math.random().toString(36).slice(2)}@example.com`,
    name: 'Category Tester',
    password: 'password1',
  });
  return { db, user };
}

const rules = prepareRules([
  { id: 1, pattern: 'coffee', category_id: 10, priority: 10 },
  { id: 2, pattern: 'coffee shop', category_id: 11, priority: 10 },
  { id: 3, pattern: 'shop', category_id: 12, priority: 10 },
  { id: 4, pattern: 'market', category_id: 13, priority: 100 },
]);

test('matching prefers priority, then the longest pattern', () => {
  assert.equal(matchRule('COFFEE SHOP #221', rules).id, 2);
  assert.equal(matchRule('COFFEE ROASTERS', rules).id, 1);
  assert.equal(matchRule('MARKET STREET SHOP', rules).id, 4);
  assert.equal(matchRule('nothing here', rules), null);
  assert.equal(matchRule('', rules), null);
});

test('categorize falls back when no rule matches', () => {
  assert.equal(categorize('COFFEE SHOP', rules, { fallbackId: 99 }), 11);
  assert.equal(categorize('unknown', rules, { fallbackId: 99 }), 99);
  assert.equal(categorize('unknown', rules), null);
});

test('seed rules categorize common merchants', () => {
  const { db, user } = setup();
  const userRules = getRulesForUser(db, user.id);
  const cases = [
    ['POS DEBIT WHOLE FOODS MKT #10234', 'Groceries'],
    ['SQ *CHIPOTLE 1029', 'Dining'],
    ['NETFLIX.COM MONTHLY', 'Subscriptions'],
    ['ACH DEPOSIT ACME CORP PAYROLL', 'Income'],
    ['SKYLINE APARTMENTS RENT', 'Housing'],
    ['UBER *TRIP', 'Transport'],
    ['AMZN Mktp US*2H4K9L0', 'Shopping'],
    ['CVS/PHARMACY #0412', 'Health'],
  ];
  for (const [description, expected] of cases) {
    const match = matchRule(description, userRules);
    assert.ok(match, `expected a rule for ${description}`);
    const category = db.prepare('SELECT name FROM categories WHERE id = ?').get(match.category_id);
    assert.equal(category.name, expected, description);
  }
});

test('system category helpers resolve seeded rows', () => {
  const { db } = setup();
  assert.ok(fallbackCategoryId(db));
  assert.ok(incomeCategoryId(db));
  const name = db.prepare('SELECT name FROM categories WHERE id = ?').get(incomeCategoryId(db)).name;
  assert.equal(name, 'Income');
});

test('custom categories validate input and cannot duplicate names', () => {
  const { db, user } = setup();
  assert.throws(() => createCategory(db, user.id, { name: 'A', color: '#3b82f6' }), CategoryError);
  assert.throws(() => createCategory(db, user.id, { name: 'Pets', color: 'neon' }), CategoryError);
  const id = createCategory(db, user.id, { name: 'Pets', color: '#3b82f6' });
  assert.ok(id);
  assert.throws(
    () => createCategory(db, user.id, { name: 'pets', color: '#3b82f6' }),
    /already have a category/,
  );
});

test('deleting a custom category moves transactions to Uncategorized', () => {
  const { db, user } = setup();
  const pets = createCategory(db, user.id, { name: 'Pets', color: '#f59e0b' });
  const fallback = fallbackCategoryId(db);
  const tx = addTransaction(db, user.id, {
    postedOn: '2026-11-02',
    description: 'PETCO #112',
    amountCents: -4200,
    categoryId: pets,
  });
  deleteCategory(db, user.id, pets);
  const row = db.prepare('SELECT category_id FROM transactions WHERE id = ?').get(tx.id);
  assert.equal(row.category_id, fallback);
});

test('learned rules recategorize matching uncategorized transactions', () => {
  const { db, user } = setup();
  const fallback = fallbackCategoryId(db);
  const pets = createCategory(db, user.id, { name: 'Pets', color: '#f59e0b' });
  addTransaction(db, user.id, {
    postedOn: '2026-11-03',
    description: 'PETCO #112 SEATTLE WA',
    amountCents: -4200,
    categoryId: fallback,
  });
  addTransaction(db, user.id, {
    postedOn: '2026-11-04',
    description: 'UNRELATED SHOP',
    amountCents: -900,
    categoryId: fallback,
  });

  const pattern = learnRule(db, user.id, 'PETCO #112 SEATTLE WA', pets);
  assert.equal(pattern, 'petco');
  const changed = recategorizeUncategorized(db, user.id);
  assert.equal(changed, 1);

  const rows = db
    .prepare(
      `SELECT t.description, c.name AS category
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ? ORDER BY t.posted_on`,
    )
    .all(user.id);
  assert.equal(rows[0].category, 'Pets');
  assert.equal(rows[1].category, 'Uncategorized');
});

test('custom rules take priority over system rules', () => {
  const { db, user } = setup();
  const pets = createCategory(db, user.id, { name: 'Pets', color: '#8b5cf6' });
  createRule(db, user.id, { pattern: 'whole foods', categoryId: pets });
  const userRules = getRulesForUser(db, user.id);
  const match = matchRule('POS DEBIT WHOLE FOODS MKT', userRules);
  assert.equal(match.category_id, pets);
});

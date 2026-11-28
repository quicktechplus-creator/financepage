import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createDatabase } from '../src/db.js';
import { createUser } from '../src/auth.js';
import {
  prepareImport,
  previewPayload,
  importBuffer,
  commitPrepared,
} from '../src/services/import.js';

function setup() {
  const db = createDatabase(':memory:');
  const user = createUser(db, {
    email: `import-${Math.random().toString(36).slice(2)}@example.com`,
    name: 'Import Tester',
    password: 'password1',
  });
  return { db, user };
}

test('sample bank CSV previews and imports cleanly', () => {
  const { db, user } = setup();
  const buffer = fs.readFileSync(new URL('../sample-data/sample-bank-transactions.csv', import.meta.url));
  const prepared = prepareImport(buffer, 'sample-bank-transactions.csv');
  assert.equal(prepared.hasHeader, true);
  assert.equal(prepared.delimiter, ',');
  assert.equal(prepared.mapping.amountMode, 'single');
  assert.equal(prepared.mapping.date, 0);
  assert.equal(prepared.mapping.description, 1);
  assert.equal(prepared.mapping.amount, 2);

  const preview = previewPayload(db, user.id, prepared);
  assert.equal(preview.rowCount, 270);
  assert.equal(preview.sampleRows.length, 8);
  assert.ok(preview.sampleRows.every((row) => row.valid));

  const summary = importBuffer(db, user.id, prepared.filename, buffer, {
    account: 'Everyday Checking',
  });
  assert.equal(summary.imported, 270);
  assert.equal(summary.duplicates, 0);
  assert.equal(summary.skipped, 0);
  assert.equal(summary.total, 270);
});

test('re-importing the same statement is idempotent', () => {
  const { db, user } = setup();
  const buffer = fs.readFileSync(new URL('../sample-data/sample-bank-transactions.csv', import.meta.url));
  importBuffer(db, user.id, 'statement.csv', buffer, { account: 'Everyday Checking' });
  const summary = importBuffer(db, user.id, 'statement.csv', buffer, { account: 'Everyday Checking' });
  assert.equal(summary.imported, 0);
  assert.equal(summary.duplicates, 270);
  const count = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE user_id = ?').get(user.id).count;
  assert.equal(count, 270);
});

test('debit and credit columns import with the right signs', () => {
  const { db, user } = setup();
  const buffer = fs.readFileSync(new URL('../sample-data/sample-debit-credit.csv', import.meta.url));
  const prepared = prepareImport(buffer, 'sample-debit-credit.csv');
  assert.equal(prepared.mapping.amountMode, 'debitcredit');
  const summary = commitPrepared(db, user.id, prepared, { account: 'Debit Credit' });
  assert.equal(summary.imported, 22);
  const rent = db
    .prepare('SELECT amount_cents FROM transactions WHERE user_id = ? AND description LIKE ?')
    .get(user.id, 'SKYLINE%');
  const payroll = db
    .prepare('SELECT amount_cents FROM transactions WHERE user_id = ? AND description LIKE ?')
    .get(user.id, 'ACH DEPOSIT%');
  assert.equal(rent.amount_cents, -185000);
  assert.equal(payroll.amount_cents, 325000);
});

test('European semicolon CSV detects day-first dates and comma decimals', () => {
  const { db, user } = setup();
  const buffer = fs.readFileSync(new URL('../sample-data/sample-european.csv', import.meta.url));
  const prepared = prepareImport(buffer, 'sample-european.csv');
  assert.equal(prepared.delimiter, ';');
  assert.equal(prepared.mapping.dateOrder, 'dmy');
  const preview = previewPayload(db, user.id, prepared);
  assert.equal(preview.sampleRows[0].date, '2026-11-02');
  assert.equal(preview.sampleRows[0].amount, -145000);
  const summary = commitPrepared(db, user.id, prepared, { account: 'Europe' });
  assert.equal(summary.imported, 23);
});

test('invalid rows are skipped with a useful reason', () => {
  const { db, user } = setup();
  const csv = [
    'Date,Description,Amount',
    '2026-11-01,Valid merchant,-10.00',
    'not-a-date,Broken date,-5.00',
    '2026-11-02,Broken amount,abc',
    '2026-11-03,Zero amount,0.00',
    '2026-11-04,,12.00',
  ].join('\n');
  const prepared = prepareImport(Buffer.from(csv, 'utf8'), 'messy.csv');
  const summary = commitPrepared(db, user.id, prepared, { account: 'Messy' });
  assert.equal(summary.imported, 2);
  assert.equal(summary.skipped, 3);
  assert.ok(summary.skipDetails.some((detail) => /Invalid date/.test(detail.reason)));
  assert.ok(summary.skipDetails.some((detail) => /Missing or invalid amount/.test(detail.reason)));
  assert.ok(summary.skipDetails.some((detail) => /Zero amount/.test(detail.reason)));
});

test('category column is respected when requested', () => {
  const { db, user } = setup();
  const csv = [
    'Date,Description,Amount,Category',
    '2026-11-01,Corner Store,-12.00,Groceries',
    '2026-11-02,Mystery Shop,-20.00,Pets',
  ].join('\n');
  const prepared = prepareImport(Buffer.from(csv, 'utf8'), 'categories.csv');
  const summary = commitPrepared(db, user.id, prepared, {
    account: 'Categorized',
    respect_category: '1',
  });
  assert.equal(summary.imported, 2);
  const rows = db
    .prepare(
      `SELECT t.description, c.name AS category
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ? ORDER BY t.posted_on`,
    )
    .all(user.id);
  assert.equal(rows[0].category, 'Groceries');
  assert.equal(rows[1].category, 'Uncategorized');
});

test('flip sign option inverts amounts for inverted exports', () => {
  const { db, user } = setup();
  const csv = [
    'Date,Description,Amount',
    '2026-11-01,Expense Export,10.00',
    '2026-11-02,Income Export,-500.00',
  ].join('\n');
  const prepared = prepareImport(Buffer.from(csv, 'utf8'), 'flipped.csv');
  commitPrepared(db, user.id, prepared, { account: 'Flipped', flip_sign: '1' });
  const rows = db
    .prepare('SELECT description, amount_cents FROM transactions WHERE user_id = ? ORDER BY posted_on')
    .all(user.id);
  assert.equal(rows[0].amount_cents, -1000);
  assert.equal(rows[1].amount_cents, 50000);
});

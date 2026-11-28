import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, formatCompactMoney } from '../src/utils.js';

test('formatMoney converts integer cents to a currency string', () => {
  assert.equal(formatMoney(123456), '$1,234.56');
  assert.equal(formatMoney(-6021), '-$60.21');
  assert.equal(formatMoney(0), '$0.00');
});

test('formatMoney supports signed and absolute display', () => {
  assert.equal(formatMoney(325000, { signed: true }), '+$3,250.00');
  assert.equal(formatMoney(-6021, { signed: true }), '-$60.21');
  assert.equal(formatMoney(-6021, { absolute: true }), '$60.21');
});

test('formatCompactMoney stays consistent with cents', () => {
  assert.equal(formatCompactMoney(123456), '$1.2k');
  assert.equal(formatCompactMoney(2500000), '$25k');
});

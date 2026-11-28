import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, detectDelimiter } from '../src/csv/parser.js';
import { detectHeader, sniffMapping } from '../src/csv/detect.js';
import { parseDate, detectDateOrder } from '../src/csv/dates.js';
import { parseAmount } from '../src/csv/amounts.js';
import { cleanMerchant, merchantKey, normalizeText } from '../src/csv/merchant.js';

test('CSV parser handles quoted fields, escaped quotes, CRLF, and BOM', () => {
  const csv = '\uFEFFDate,Description,Amount\r\n2026-01-02,"Coffee, Inc.",-4.50\r\n2026-01-03,"He said ""hi""",12.00\r\n';
  const result = parseCsv(csv);
  assert.equal(result.rows.length, 3);
  assert.deepEqual(result.rows[1], ['2026-01-02', 'Coffee, Inc.', '-4.50']);
  assert.deepEqual(result.rows[2], ['2026-01-03', 'He said "hi"', '12.00']);
  assert.equal(result.warnings.length, 0);
});

test('CSV parser supports multi-line quoted values', () => {
  const csv = 'Date,Description,Amount\n2026-01-02,"Line one\nline two",-4.50\n';
  const result = parseCsv(csv);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[1][1], 'Line one\nline two');
});

test('delimiter detection prefers semicolons when commas are quoted', () => {
  const csv = 'Datum;Beschreibung;Betrag\r\n02.11.2026;"REWE, MARKT";-84,37\r\n03.11.2026;NETFLIX;-12,99\r\n';
  const detection = detectDelimiter(csv);
  assert.equal(detection.delimiter, ';');
  assert.equal(detection.columns, 3);
});

test('header detection and column mapping work for US bank headers', () => {
  const rows = [
    ['Date', 'Description', 'Amount', 'Balance'],
    ['11/02/2026', 'WHOLE FOODS MKT', '-84.32', '1200.00'],
    ['11/03/2026', 'SQ *CHIPOTLE', '-14.75', '1185.25'],
  ];
  assert.equal(detectHeader(rows), true);
  const mapping = sniffMapping(rows[0], rows.slice(1));
  assert.equal(mapping.date, 0);
  assert.equal(mapping.description, 1);
  assert.equal(mapping.amount, 2);
  assert.equal(mapping.amountMode, 'single');
  assert.equal(mapping.confidence, 'high');
});

test('headerless data still gets a usable mapping', () => {
  const rows = [
    ['11/02/2026', 'WHOLE FOODS MKT', '-84.32'],
    ['11/03/2026', 'SQ *CHIPOTLE', '-14.75'],
  ];
  assert.equal(detectHeader(rows), false);
  const mapping = sniffMapping(['Column 1', 'Column 2', 'Column 3'], rows);
  assert.equal(mapping.date, 0);
  assert.equal(mapping.description, 1);
  assert.equal(mapping.amount, 2);
});

test('date parsing supports ISO, US, EU, named months, and Excel serials', () => {
  assert.equal(parseDate('2026-11-02'), '2026-11-02');
  assert.equal(parseDate('11/02/2026', { order: 'mdy' }), '2026-11-02');
  assert.equal(parseDate('02.11.2026', { order: 'dmy' }), '2026-11-02');
  assert.equal(parseDate('2 Nov 2026'), '2026-11-02');
  assert.equal(parseDate('November 2, 2026'), '2026-11-02');
  assert.equal(parseDate('2026-11-02T12:34:56Z'), '2026-11-02');
  assert.equal(parseDate('46000'), '2025-12-09');
  assert.equal(parseDate('not a date'), null);
  assert.equal(parseDate('2026-02-30'), null);
});

test('date order detection uses unambiguous values', () => {
  assert.equal(detectDateOrder(['02.11.2026', '15.11.2026']), 'dmy');
  assert.equal(detectDateOrder(['11/02/2026', '11/28/2026']), 'mdy');
  assert.equal(detectDateOrder(['2026-11-02', '2026-11-03']), 'ymd');
});

test('amount parsing handles currency formats and signs', () => {
  assert.equal(parseAmount('$1,234.56'), 123456);
  assert.equal(parseAmount('(45.00)'), -4500);
  assert.equal(parseAmount('1.234,56'), 123456);
  assert.equal(parseAmount('45.00 CR'), 4500);
  assert.equal(parseAmount('45.00 DR'), -4500);
  assert.equal(parseAmount('-12.50'), -1250);
  assert.equal(parseAmount('1 234,56'), 123456);
  assert.equal(parseAmount('n/a'), null);
  assert.equal(parseAmount('11/02/2026'), null);
  assert.equal(parseAmount(''), null);
});

test('merchant cleanup produces friendly names', () => {
  assert.equal(cleanMerchant('POS DEBIT WHOLE FOODS MKT #10234 SEATTLE WA'), 'Whole Foods Market');
  assert.equal(cleanMerchant('POS DEBIT STARBUCKS STORE 08841 SEATTLE WA'), 'Starbucks');
  assert.equal(cleanMerchant('SQ *CHIPOTLE 1029 SEATTLE WA'), 'Chipotle');
  assert.equal(cleanMerchant('AMZN Mktp US*2H4K9L0'), 'Amazon');
  assert.equal(cleanMerchant('HARBOR FREIGHT TOOLS #221'), 'Harbor Freight Tools');
  assert.equal(cleanMerchant(''), 'Unknown merchant');
});

test('merchant keys are compact and ignore noise words', () => {
  assert.equal(normalizeText('SQ *CHIPOTLE 1029'), 'sq chipotle 1029');
  assert.equal(merchantKey('POS DEBIT WHOLE FOODS MKT #10234'), 'whole foods');
  assert.equal(merchantKey('12345'), null);
});

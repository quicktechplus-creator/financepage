import { isDateLike, detectDateOrder } from './dates.js';
import { amountScore, parseAmount } from './amounts.js';

export const HEADER_SYNONYMS = {
  date: [
    'date', 'transactiondate', 'posteddate', 'postingdate', 'valuedate', 'bookingdate',
    'datum', 'buchungstag', 'wertstellung', 'fecha', 'fechaoperacion', 'dateoperation',
    'operationdate', 'completeddate',
  ],
  description: [
    'description', 'merchant', 'payee', 'name', 'memo', 'details', 'narrative',
    'transaction', 'transactiondescription', 'reference', 'particulars', 'beschreibung',
    'verwendungszweck', 'concepto', 'descripcion', 'libelle', 'label',
  ],
  amount: [
    'amount', 'transactionamount', 'value', 'betrag', 'umsatz', 'importe', 'montant',
    'amountusd', 'amountgbp', 'amounteur', 'netamount',
  ],
  debit: [
    'debit', 'debitamount', 'withdrawal', 'withdrawals', 'withdrawalamount', 'moneyout',
    'outflow', 'charged', 'ausgang', 'belastung', 'cargo', 'debitout',
  ],
  credit: [
    'credit', 'creditamount', 'deposit', 'deposits', 'depositamount', 'moneyin',
    'inflow', 'paidin', 'eingang', 'gutschrift', 'abono', 'creditin',
  ],
  category: ['category', 'cat', 'kategorie', 'categoria', 'categorie', 'type'],
  account: ['account', 'accountname', 'accountnumber', 'konto', 'cuenta', 'compte'],
  balance: ['balance', 'runningbalance', 'saldo', 'solde', 'closingbalance'],
  type: ['type', 'transactiontype', 'debitcredit', 'drcr', 'art', 'typ', 'tipo'],
};

const HEADER_LOOKUP = new Map();
for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS)) {
  for (const synonym of synonyms) {
    const key = normalizeHeader(synonym);
    if (!HEADER_LOOKUP.has(key)) HEADER_LOOKUP.set(key, field);
  }
}

export function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function looksLikeHeaderName(value) {
  return HEADER_LOOKUP.has(normalizeHeader(value));
}

function headerField(value) {
  return HEADER_LOOKUP.get(normalizeHeader(value)) || null;
}

export function detectHeader(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return false;
  const first = rows[0];
  const second = rows[1];
  const headerHits = first.filter((value) => looksLikeHeaderName(value)).length;
  if (headerHits >= 2) return true;

  const firstDates = first.filter((value) => isDateLike(value)).length;
  const secondDates = second.filter((value) => isDateLike(value)).length;
  const firstAmounts = first.filter((value) => parseAmount(value) !== null).length;
  const secondAmounts = second.filter((value) => parseAmount(value) !== null).length;

  if (headerHits >= 1 && firstDates === 0 && secondDates > 0) return true;
  if (firstDates === 0 && firstAmounts === 0 && (secondDates > 0 || secondAmounts > 0)) return true;
  if (firstDates > 0 || firstAmounts > 0) return false;
  return false;
}

function columnValues(rows, index, limit = 60) {
  return rows.slice(0, limit).map((row) => row[index]).filter((value) => String(value ?? '').trim() !== '');
}

function dateScore(values) {
  if (!values.length) return 0;
  return values.filter((value) => isDateLike(value)).length / values.length;
}

function textScore(values) {
  if (!values.length) return 0;
  let total = 0;
  let hits = 0;
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (!text) continue;
    total += 1;
    const letters = (text.match(/[A-Za-z]/g) || []).length;
    if (letters >= 3 && text.length >= 3 && text.length <= 120) hits += 1;
  }
  return total ? hits / total : 0;
}

function findBySynonym(headers, field, used = new Set()) {
  for (let index = 0; index < headers.length; index += 1) {
    if (used.has(index)) continue;
    if (headerField(headers[index]) === field) return index;
  }
  return -1;
}

function bestColumn(scores, used, threshold = 0.4) {
  let bestIndex = -1;
  let bestScore = threshold;
  for (let index = 0; index < scores.length; index += 1) {
    if (used.has(index)) continue;
    if (scores[index] > bestScore) {
      bestIndex = index;
      bestScore = scores[index];
    }
  }
  return bestIndex;
}

/**
 * Work out which CSV column is the date, description, amount, etc.
 * Header names are used first; then value sniffing handles headerless exports.
 */
export function sniffMapping(headers, dataRows) {
  const used = new Set();
  const mapping = {
    date: -1,
    description: -1,
    amount: -1,
    debit: -1,
    credit: -1,
    category: -1,
    account: -1,
    balance: -1,
    type: -1,
    amountMode: 'single',
    dateOrder: 'mdy',
    confidence: 'low',
  };

  const dateScores = headers.map((_, index) => dateScore(columnValues(dataRows, index)));
  const amountScores = headers.map((_, index) => amountScore(columnValues(dataRows, index)));
  const textScores = headers.map((_, index) => textScore(columnValues(dataRows, index)));

  mapping.date = findBySynonym(headers, 'date', used);
  if (mapping.date < 0) mapping.date = bestColumn(dateScores, used, 0.45);
  if (mapping.date >= 0) used.add(mapping.date);

  mapping.description = findBySynonym(headers, 'description', used);
  if (mapping.description < 0) mapping.description = bestColumn(textScores, used, 0.35);
  if (mapping.description < 0) {
    mapping.description = headers.findIndex((_, index) => !used.has(index));
  }
  if (mapping.description >= 0) used.add(mapping.description);

  mapping.amount = findBySynonym(headers, 'amount', used);
  mapping.debit = findBySynonym(headers, 'debit', used);
  mapping.credit = findBySynonym(headers, 'credit', used);

  if (mapping.amount < 0 && mapping.debit >= 0 && mapping.credit >= 0) {
    mapping.amountMode = 'debitcredit';
    used.add(mapping.debit);
    used.add(mapping.credit);
  } else {
    if (mapping.amount < 0) mapping.amount = bestColumn(amountScores, used, 0.35);
    if (mapping.amount >= 0) used.add(mapping.amount);
    if (mapping.amount < 0 && mapping.debit >= 0) {
      // A single debit column is still usable; show it as the amount column.
      mapping.amount = mapping.debit;
      used.add(mapping.debit);
      mapping.debit = -1;
    }
    if (mapping.amount < 0 && mapping.credit >= 0) {
      mapping.amount = mapping.credit;
      used.add(mapping.credit);
      mapping.credit = -1;
    }
    mapping.amountMode = 'single';
  }

  mapping.category = findBySynonym(headers, 'category', used);
  if (mapping.category >= 0) used.add(mapping.category);
  mapping.account = findBySynonym(headers, 'account', used);
  if (mapping.account >= 0) used.add(mapping.account);
  mapping.balance = findBySynonym(headers, 'balance', used);
  if (mapping.balance >= 0) used.add(mapping.balance);
  mapping.type = findBySynonym(headers, 'type', used);

  if (mapping.date >= 0) {
    mapping.dateOrder = detectDateOrder(columnValues(dataRows, mapping.date));
  }

  let score = 0;
  if (mapping.date >= 0) score += 0.4;
  if (mapping.description >= 0) score += 0.2;
  if (mapping.amount >= 0 || (mapping.debit >= 0 && mapping.credit >= 0)) score += 0.4;
  mapping.confidence = score >= 0.99 ? 'high' : score >= 0.6 ? 'medium' : 'low';

  const warnings = [];
  if (mapping.date < 0) warnings.push('Could not confidently detect the date column.');
  if (mapping.description < 0) warnings.push('Could not confidently detect the description column.');
  if (mapping.amount < 0 && !(mapping.debit >= 0 && mapping.credit >= 0)) {
    warnings.push('Could not confidently detect an amount, debit, or credit column.');
  }
  mapping.warnings = warnings;
  return mapping;
}

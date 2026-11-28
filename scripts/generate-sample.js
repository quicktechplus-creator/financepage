import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeText } from '../src/csv/merchant.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'sample-data');

/** Deterministic PRNG so regenerating the samples produces identical files. */
function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = mulberry32(20261128);
const pick = (items) => items[Math.floor(random() * items.length)];

function dollars(value) {
  return Math.round(value * 100);
}

function csvField(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function usDate(year, month, day) {
  return `${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
}

function isoDate(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const MONTHS = [
  { year: 2026, month: 5 },
  { year: 2026, month: 6 },
  { year: 2026, month: 7 },
  { year: 2026, month: 8 },
  { year: 2026, month: 9 },
  { year: 2026, month: 10 },
  { year: 2026, month: 11 },
];

const GROCERY_MERCHANTS = [
  'POS DEBIT WHOLE FOODS MKT #10234 SEATTLE WA',
  'POS DEBIT TRADER JOE S #130 SEATTLE WA',
  'POS DEBIT SAFEWAY STORE #1544 SEATTLE WA',
  'POS DEBIT COSTCO WHSE #1042 SEATTLE WA',
  'POS DEBIT WHOLE FOODS MKT #10871 BELLEVUE WA',
];

const DINING_MERCHANTS = [
  'SQ *CHIPOTLE 1029 SEATTLE WA',
  'POS DEBIT STARBUCKS STORE 08841 SEATTLE WA',
  'SQ *DOORDASH DD 8841 SEATTLE WA',
  'POS DEBIT MCDONALDS F1029 SEATTLE WA',
  'SQ *PIZZERIA BIANCO 221 SEATTLE WA',
  'POS DEBIT PANERA BREAD #2041 SEATTLE WA',
  'SQ *SWEETGREEN 884 SEATTLE WA',
];

const GAS_MERCHANTS = [
  'POS DEBIT SHELL OIL 574441 SEATTLE WA',
  'POS DEBIT CHEVRON 0092817 SEATTLE WA',
  'POS DEBIT ARCO AMPM 8842 SEATTLE WA',
];

function add(rows, month, day, description, amount) {
  rows.push({
    date: isoDate(month.year, month.month, day),
    description,
    amount,
  });
}

function buildBankSample() {
  const rows = [];
  let balance = dollars(7200);

  for (const month of MONTHS) {
    const { month: monthNumber } = month;

    // Recurring income
    add(rows, month, 1, 'ACH DEPOSIT ACME CORP PAYROLL PPD ID: 9928173', dollars(3250));
    add(rows, month, 15, 'ACH DEPOSIT ACME CORP PAYROLL PPD ID: 9928173', dollars(3250));
    add(rows, month, 25, 'INTEREST PAYMENT 2026', dollars(8.42 + random() * 5));

    // Recurring bills
    add(rows, month, 1, 'SKYLINE APARTMENTS RENT ONLINE PMT', -dollars(1850));
    add(rows, month, 3, 'NETFLIX.COM MONTHLY', -dollars(15.49));
    add(rows, month, 5, 'CITY POWER & LIGHT ONLINE PMT', -dollars(86 + random() * 54));
    add(rows, month, 7, 'COMCAST CABLE COMM', -dollars(79.99));
    add(rows, month, 8, 'SPOTIFY USA SUBSCRIPTION', -dollars(10.99));
    add(rows, month, 12, 'VERIZON WIRELESS PMT', -dollars(65));
    add(rows, month, 14, 'APPLE.COM/BILL ICLOUD 2TB', -dollars(2.99));
    add(rows, month, 20, 'FITLIFE GYM MEMBERSHIP', -dollars(45));
    add(rows, month, 22, 'OPENAI CHATGPT SUBSCRIPTION', -dollars(20));
    add(rows, month, 28, 'SERVICE CHARGE MONTHLY MAINTENANCE', -dollars(12));

    // Groceries
    const groceryDays = [2, 9, 16, 23, 28];
    groceryDays.forEach((day, index) => {
      const merchant = GROCERY_MERCHANTS[(index + monthNumber) % GROCERY_MERCHANTS.length];
      add(rows, month, day, merchant, -dollars(42 + random() * 138));
    });

    // Dining out
    const diningDays = [4, 6, 11, 13, 18, 21, 26];
    const diningCount = 5 + (monthNumber % 3 === 0 ? 1 : 0);
    diningDays.slice(0, diningCount).forEach((day, index) => {
      const merchant = DINING_MERCHANTS[(index + monthNumber) % DINING_MERCHANTS.length];
      add(rows, month, day, merchant, -dollars(9 + random() * 58));
    });

    // Transport
    add(rows, month, 6, GAS_MERCHANTS[monthNumber % GAS_MERCHANTS.length], -dollars(38 + random() * 22));
    add(rows, month, 10, 'UBER *TRIP HELP.UBER.COM', -dollars(14 + random() * 18));
    add(rows, month, 17, GAS_MERCHANTS[(monthNumber + 1) % GAS_MERCHANTS.length], -dollars(36 + random() * 24));
    add(rows, month, 19, 'PARKING METER SF', -dollars(6 + random() * 9));
    add(rows, month, 24, 'LYFT *RIDE THU 6PM', -dollars(12 + random() * 16));
    add(rows, month, 27, 'METRO TRANSIT MOBILE', -dollars(5.5));

    // Shopping
    add(rows, month, 9, 'AMZN Mktp US*2H4K9L0', -dollars(24 + random() * 96));
    add(rows, month, 19, 'TARGET T-2291 SEATTLE WA', -dollars(32 + random() * 74));
    if (monthNumber % 2 === 0) {
      add(rows, month, 21, 'BEST BUY #1477 SEATTLE WA', -dollars(89 + random() * 160));
    }

    // Health
    add(rows, month, 11, 'CVS/PHARMACY #0412 SEATTLE WA', -dollars(12 + random() * 38));
    if (monthNumber === 6 || monthNumber === 10) {
      add(rows, month, 16, 'SEATTLE DENTAL CARE PMT', -dollars(180));
    }

    // Entertainment
    add(rows, month, 23, pick(['STEAM GAMES PURCHASE', 'CINEMA 21 TICKETS', 'TICKETMASTER CONCERT']), -dollars(18 + random() * 64));

    // A little travel in July and September
    if (monthNumber === 7) {
      add(rows, month, 12, 'DELTA AIR LINES 0062345678', -dollars(420.8));
      add(rows, month, 13, 'AIRBNB * HMK8S2', -dollars(612.4));
      add(rows, month, 16, 'MARRIOTT HOTELS 8842', -dollars(238.75));
    }
    if (monthNumber === 9) {
      add(rows, month, 14, 'DELTA AIR LINES 0068812345', -dollars(289.6));
    }

    // Fees and transfers
    add(rows, month, 18, 'ATM FEE WITHDRAWAL', -dollars(3.5));
    add(rows, month, 17, 'VENMO PAYMENT 8842', -dollars(45 + random() * 70));
    add(rows, month, 26, 'ONLINE TRANSFER TO SAVINGS', -dollars(400));

    // A couple of uncategorized local merchants
    if (monthNumber === 6) add(rows, month, 21, 'HARBOR FREIGHT TOOLS #221', -dollars(74.2));
    if (monthNumber === 10) add(rows, month, 20, 'ZENITH WORKSHOP 8841', -dollars(120));

    // Seasonal extras
    if (monthNumber === 5) add(rows, month, 19, 'IRS TREAS 310 TAX REF', dollars(420));
    if (monthNumber === 8) add(rows, month, 18, 'VANGUARD DIVIDEND PAYMENT', dollars(35.18));
    if (monthNumber === 8) add(rows, month, 24, 'COURSERA ANNUAL PLAN', -dollars(49));
    if (monthNumber === 11) add(rows, month, 24, 'WHOLE FOODS MKT #10234 SEATTLE WA', -dollars(84.32));
    if (monthNumber === 11) add(rows, month, 26, 'SQ *CHIPOTLE 1029 SEATTLE WA', -dollars(14.75));

    // Keep the sample easy to scan in date order.
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  // Recompute a plausible running balance after sorting.
  const account = 'Everyday Checking';
  const seen = new Set();
  for (const row of rows) {
    const key = `${row.date}|${row.amount}|${account}|${normalizeText(row.description)}`;
    if (seen.has(key)) throw new Error(`Duplicate sample row: ${key}`);
    seen.add(key);
    balance += row.amount;
    row.balance = balance;
  }

  const header = 'Date,Description,Amount,Balance';
  const lines = [header];
  for (const row of rows) {
    const [year, month, day] = row.date.split('-').map(Number);
    lines.push(
      [
        usDate(year, month, day),
        csvField(row.description),
        (row.amount / 100).toFixed(2),
        (row.balance / 100).toFixed(2),
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

function buildDebitCreditSample() {
  const rows = [
    ['11/01/2026', 'SKYLINE APARTMENTS RENT ONLINE PMT', 1850, 0],
    ['11/01/2026', 'ACH DEPOSIT ACME CORP PAYROLL PPD ID: 9928173', 0, 3250],
    ['11/03/2026', 'NETFLIX.COM MONTHLY', 15.49, 0],
    ['11/05/2026', 'CITY POWER & LIGHT ONLINE PMT', 118.42, 0],
    ['11/07/2026', 'COMCAST CABLE COMM', 79.99, 0],
    ['11/09/2026', 'POS DEBIT WHOLE FOODS MKT #10234 SEATTLE WA', 128.37, 0],
    ['11/09/2026', 'AMZN Mktp US*2H4K9L0', 54.2, 0],
    ['11/11/2026', 'CVS/PHARMACY #0412 SEATTLE WA', 24.18, 0],
    ['11/12/2026', 'VERIZON WIRELESS PMT', 65, 0],
    ['11/15/2026', 'ACH DEPOSIT ACME CORP PAYROLL PPD ID: 9928173', 0, 3250],
    ['11/16/2026', 'POS DEBIT TRADER JOE S #130 SEATTLE WA', 76.54, 0],
    ['11/18/2026', 'ATM FEE WITHDRAWAL', 3.5, 0],
    ['11/19/2026', 'TARGET T-2291 SEATTLE WA', 88.21, 0],
    ['11/20/2026', 'FITLIFE GYM MEMBERSHIP', 45, 0],
    ['11/21/2026', 'SQ *DOORDASH DD 8841 SEATTLE WA', 31.75, 0],
    ['11/22/2026', 'OPENAI CHATGPT SUBSCRIPTION', 20, 0],
    ['11/24/2026', 'WHOLE FOODS MKT #10234 SEATTLE WA', 84.32, 0],
    ['11/25/2026', 'INTEREST PAYMENT 2026', 0, 12.16],
    ['11/26/2026', 'SQ *CHIPOTLE 1029 SEATTLE WA', 14.75, 0],
    ['11/26/2026', 'ONLINE TRANSFER TO SAVINGS', 400, 0],
    ['11/28/2026', 'SERVICE CHARGE MONTHLY MAINTENANCE', 12, 0],
    ['11/28/2026', 'IRS TREAS 310 TAX REF', 0, 420],
  ];

  let balance = dollars(9642.18);
  const lines = ['Date,Description,Debit,Credit,Balance'];
  for (const [date, description, debit, credit] of rows) {
    const amount = dollars(credit) - dollars(debit);
    balance += amount;
    lines.push(
      [
        date,
        csvField(description),
        debit ? debit.toFixed(2) : '',
        credit ? credit.toFixed(2) : '',
        (balance / 100).toFixed(2),
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

function buildEuropeanSample() {
  const rows = [
    ['02.11.2026', 'MIETE WOHNUNG NOVEMBER', '-1450,00'],
    ['02.11.2026', 'GEHALT NOVEMBER', '3.250,00'],
    ['03.11.2026', 'NETFLIX ABO', '-12,99'],
    ['04.11.2026', 'REWE MARKT SAGT DANKE', '-84,37'],
    ['05.11.2026', 'STADTWERKE STROM', '-96,40'],
    ['06.11.2026', 'DB FERNVERKEHR TICKET', '-49,90'],
    ['07.11.2026', 'SPOTIFY ABO', '-10,99'],
    ['09.11.2026', 'ALDI SUED FILIALE 8842', '-56,18'],
    ['10.11.2026', 'CAFE KLEIN PARIS', '-18,40'],
    ['12.11.2026', 'TELEKOM RECHNUNG', '-44,95'],
    ['13.11.2026', 'AMAZON EU S.A.R.L.', '-67,23'],
    ['15.11.2026', 'GEHALT NOVEMBER', '3.250,00'],
    ['16.11.2026', 'EDEKA CITY 8841', '-42,65'],
    ['17.11.2026', 'BVG MONATSKARTE', '-49,00'],
    ['18.11.2026', 'APOTHEKE AM MARKT', '-23,10'],
    ['19.11.2026', 'ZALANDO SE', '-89,90'],
    ['21.11.2026', 'RESTAURANT ZUR POST', '-64,80'],
    ['23.11.2026', 'AMAZON EU S.A.R.L.', '-31,49'],
    ['24.11.2026', 'LIDL DIENSTLEISTUNG', '-38,72'],
    ['25.11.2026', 'ZINSGUTSCHRIFT', '4,12'],
    ['26.11.2026', 'IKEA DEUTSCHLAND', '-124,00'],
    ['27.11.2026', 'FITNESS STUDIO MONAT', '-39,00'],
    ['28.11.2026', 'SPARBUCH TRANSFER', '-250,00'],
  ];
  const lines = ['Datum;Beschreibung;Betrag'];
  for (const [date, description, amount] of rows) {
    lines.push([date, description, amount].join(';'));
  }
  return `${lines.join('\r\n')}\r\n`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const files = {
  'sample-bank-transactions.csv': buildBankSample(),
  'sample-debit-credit.csv': buildDebitCreditSample(),
  'sample-european.csv': buildEuropeanSample(),
};

for (const [filename, content] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT_DIR, filename), content, 'utf8');
  const rows = content.trim().split(/\r?\n/).length - 1;
  console.log(`Wrote sample-data/${filename} (${rows} rows)`);
}

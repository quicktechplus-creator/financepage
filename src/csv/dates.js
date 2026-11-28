const MONTH_NAMES = new Map([
  ['jan', 1], ['january', 1],
  ['feb', 2], ['february', 2],
  ['mar', 3], ['march', 3],
  ['apr', 4], ['april', 4],
  ['may', 5],
  ['jun', 6], ['june', 6],
  ['jul', 7], ['july', 7],
  ['aug', 8], ['august', 8],
  ['sep', 9], ['sept', 9], ['september', 9],
  ['oct', 10], ['october', 10],
  ['nov', 11], ['november', 11],
  ['dec', 12], ['december', 12],
]);

function normalizeYear(year) {
  const value = Number(year);
  if (value >= 100) return value;
  return value >= 70 ? 1900 + value : 2000 + value;
}

function makeIso(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function cleanDateInput(value) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*,?\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Look at a column of values and infer whether ambiguous numeric dates are
 * day-first or month-first. Defaults to month-first (most US bank exports).
 */
export function detectDateOrder(values = []) {
  let dmy = 0;
  let mdy = 0;
  let iso = 0;
  for (const raw of values) {
    const text = cleanDateInput(raw);
    if (!text) continue;
    if (/^\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}/.test(text) || /^\d{8}$/.test(text)) {
      iso += 1;
      continue;
    }
    const match = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (!match) continue;
    const first = Number(match[1]);
    const second = Number(match[2]);
    if (first > 12 && second <= 12) dmy += 1;
    else if (second > 12 && first <= 12) mdy += 1;
  }
  if (dmy > mdy) return 'dmy';
  if (mdy > dmy) return 'mdy';
  if (iso > 0) return 'ymd';
  return 'mdy';
}

/**
 * Parse a bank date into an ISO YYYY-MM-DD string.
 * Supports ISO, US/EU numeric dates, month names, and Excel serial dates.
 */
export function parseDate(value, { order = 'mdy' } = {}) {
  let text = cleanDateInput(value);
  if (!text) return null;

  // Strip a trailing time component ("2026-01-02 12:34:56", ISO timestamps).
  text = text.replace(
    /[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:\s*[AaPp][Mm])?(?:\s*(?:Z|[+-]\d{2}:?\d{2}))?$/,
    '',
  ).trim();
  if (!text) return null;

  // Excel serial date (e.g. 46000) — the epoch is 1899-12-30.
  if (/^\d{5}(?:\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial >= 20000 && serial <= 80000) {
      const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
      return makeIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    }
  }

  let match = text.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (match) return makeIso(match[1], match[2], match[3]);

  match = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) return makeIso(match[1], match[2], match[3]);

  match = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = normalizeYear(match[3]);
    let day;
    let month;
    if (order === 'dmy') {
      day = first;
      month = second;
    } else if (order === 'mdy') {
      month = first;
      day = second;
    } else if (first > 12) {
      day = first;
      month = second;
    } else if (second > 12) {
      month = first;
      day = second;
    } else {
      month = first;
      day = second;
    }
    return makeIso(year, month, day);
  }

  // Month name formats: Jan 2, 2026 / 2 Jan 2026 / 02-Jan-2026.
  match = text.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/);
  if (match) {
    const month = MONTH_NAMES.get(match[1].toLowerCase());
    if (month) return makeIso(normalizeYear(match[3]), month, match[2]);
  }

  match = text.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-.]+([A-Za-z]{3,9})\.?,?[\s\-.]+(\d{2,4})$/);
  if (match) {
    const month = MONTH_NAMES.get(match[2].toLowerCase());
    if (month) return makeIso(normalizeYear(match[3]), month, match[1]);
  }

  return null;
}

export function isDateLike(value) {
  if (value === null || value === undefined || String(value).trim() === '') return false;
  return Boolean(parseDate(value, { order: 'mdy' }) || parseDate(value, { order: 'dmy' }));
}

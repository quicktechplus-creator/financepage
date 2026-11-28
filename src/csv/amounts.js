/**
 * Parse the many shapes bank exports use for money:
 *   1,234.56 | 1.234,56 | (45.00) | -12.50 | 45.00 CR | $99 | 1 234,56
 * Returns an integer number of cents, or null when the value is not money.
 */
export function parseAmount(value) {
  if (value === null || value === undefined) return null;
  let text = String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/\u2212/g, '-')
    .trim();
  if (!text) return null;
  if (/^(n\/?a|none|--?|—)$/i.test(text)) return null;

  // Don't mistake a date for an amount.
  if (
    /^\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}$/.test(text) ||
    /^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}$/.test(text)
  ) {
    return null;
  }

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/\b(CR|CREDIT)\b/i.test(text)) {
    text = text.replace(/\b(CR|CREDIT)\b/gi, '');
  }
  if (/\b(DR|DEBIT)\b/i.test(text)) {
    negative = true;
    text = text.replace(/\b(DR|DEBIT)\b/gi, '');
  }
  if (/-\s*$/.test(text)) {
    negative = true;
    text = text.replace(/-\s*$/, '');
  }

  // Keep digits and separators; strip currency symbols/codes and spaces.
  text = text.replace(/[^\d.,+\-]/g, '');
  if (!text || !/\d/.test(text)) return null;
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }
  text = text.replace(/^\+/, '');
  if (!text) return null;

  const comma = text.lastIndexOf(',');
  const dot = text.lastIndexOf('.');

  if (comma !== -1 && dot !== -1) {
    if (comma > dot) {
      // European: 1.234,56
      text = text.replace(/\./g, '').replace(/,/g, '.');
    } else {
      // US: 1,234.56
      text = text.replace(/,/g, '');
    }
  } else if (comma !== -1) {
    const parts = text.split(',');
    if (parts.length === 2 && parts[1].length === 2) {
      text = text.replace(',', '.');
    } else if (
      parts.length > 1 &&
      parts[0].length <= 3 &&
      parts.slice(1).every((part) => part.length === 3)
    ) {
      text = parts.join('');
    } else {
      text = text.replace(',', '.');
    }
  } else if (dot !== -1) {
    const parts = text.split('.');
    if (parts.length > 2) {
      if (parts[parts.length - 1].length === 2) {
        text = `${parts.slice(0, -1).join('')}.${parts[parts.length - 1]}`;
      } else {
        text = parts.join('');
      }
    } else if (parts[1].length === 3 && parts[0].length <= 3) {
      // Ambiguous 1.234 — bank amounts are overwhelmingly thousands here.
      text = parts.join('');
    }
  }

  const number = Number(text);
  if (!Number.isFinite(number)) return null;
  let cents = Math.round(number * 100);
  if (!Number.isSafeInteger(cents)) return null;
  if (negative) cents = -Math.abs(cents);
  return cents === 0 ? 0 : cents;
}

/** Confidence score used by column sniffing (0–1). */
export function amountScore(values) {
  let hits = 0;
  let strong = 0;
  let total = 0;
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (!text) continue;
    total += 1;
    const cents = parseAmount(text);
    if (cents === null) continue;
    hits += 1;
    if (/[$€£]|[.,]\d{2}\b|^\(.*\)$|\b(CR|DR)\b/i.test(text)) strong += 1;
  }
  if (!total) return 0;
  return (hits / total) * 0.6 + (strong / total) * 0.4;
}

export function formatCentsPlain(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

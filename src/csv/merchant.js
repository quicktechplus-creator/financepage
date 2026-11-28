const BRANDS = [
  [/whole\s*foods|wholefds/, 'Whole Foods Market'],
  [/trader\s*joe/, "Trader Joe's"],
  [/amazon\s*fresh/, 'Amazon Fresh'],
  [/amazon|amzn/, 'Amazon'],
  [/uber\s*eats/, 'Uber Eats'],
  [/uber/, 'Uber'],
  [/lyft/, 'Lyft'],
  [/doordash/, 'DoorDash'],
  [/grubhub/, 'Grubhub'],
  [/starbucks/, 'Starbucks'],
  [/chipotle/, 'Chipotle'],
  [/mcdonald/, "McDonald's"],
  [/safeway/, 'Safeway'],
  [/kroger/, 'Kroger'],
  [/costco/, 'Costco'],
  [/target/, 'Target'],
  [/best\s*buy/, 'Best Buy'],
  [/walmart/, 'Walmart'],
  [/netflix/, 'Netflix'],
  [/spotify/, 'Spotify'],
  [/hulu/, 'Hulu'],
  [/disney/, 'Disney+'],
  [/apple\s*store/, 'Apple Store'],
  [/apple/, 'Apple'],
  [/comcast|xfinity/, 'Xfinity'],
  [/at\s*&\s*t|at&t/, 'AT&T'],
  [/verizon/, 'Verizon'],
  [/t\s*-\s*mobile|t-mobile/, 'T-Mobile'],
  [/geico/, 'Geico'],
  [/cvs/, 'CVS'],
  [/walgreens/, 'Walgreens'],
  [/delta\s*air|delta/, 'Delta Air Lines'],
  [/united\s*air/, 'United Airlines'],
  [/southwest/, 'Southwest Airlines'],
  [/airbnb/, 'Airbnb'],
  [/marriott/, 'Marriott'],
  [/hilton/, 'Hilton'],
  [/shell/, 'Shell'],
  [/chevron/, 'Chevron'],
  [/exxon/, 'ExxonMobil'],
  [/arco/, 'ARCO'],
  [/venmo/, 'Venmo'],
  [/zelle/, 'Zelle'],
  [/cash\s*app/, 'Cash App'],
  [/acme/, 'Acme Corp'],
  [/city\s*power/, 'City Power & Light'],
  [/skyline/, 'Skyline Apartments'],
  [/fitlife/, 'FitLife Gym'],
  [/irs\s*treas|irs/, 'IRS'],
  [/paypal/, 'PayPal'],
  [/etsy/, 'Etsy'],
  [/ebay/, 'eBay'],
  [/nike/, 'Nike'],
  [/adidas/, 'Adidas'],
  [/ikea/, 'IKEA'],
  [/home\s*depot/, 'Home Depot'],
  [/lowes/, 'Lowe\u2019s'],
  [/sephora/, 'Sephora'],
  [/nordstrom/, 'Nordstrom'],
  [/macy/, "Macy's"],
];

const PREFIXES = [
  /^(?:pos\s+debit|pos\s+purchase|debit\s+card\s+purchase|debit\s+card|check\s+card|card\s+purchase|visa\s+purchase|ach\s+debit|ach\s+deposit|recurring\s+payment|purchase\s+authorized\s+on)\s+/i,
  /^(?:sq|tst|pp|paypal)\s*\*+\s*/i,
  /^(?:sq|tst)\s+/i,
];

const STOPWORDS = new Set([
  'pos', 'debit', 'credit', 'purchase', 'payment', 'pmt', 'card', 'visa',
  'mastercard', 'amex', 'ach', 'check', 'cheque', 'recurring', 'online',
  'transfer', 'the', 'inc', 'llc', 'co', 'corp', 'usa', 'us', 'ref',
  'reference', 'id', 'store', 'sq', 'tst', 'pp', 'paypal', 'pending',
  'authorization', 'authorized', 'on', 'to', 'from', 'of', 'and', 'for',
  'withdrawal', 'deposit', 'bill', 'autopay', 'external', 'web', 'id',
]);

const ABBREVIATIONS = new Map([
  ['mkt', 'Market'],
  ['mktp', 'Marketplace'],
  ['fd', 'Food'],
  ['comm', 'Communications'],
  ['purch', 'Purchase'],
  ['pmt', 'Payment'],
  ['svcs', 'Services'],
  ['svc', 'Service'],
  ['intl', 'International'],
  ['hq', 'HQ'],
]);

const US_STATES =
  'AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|PR';
const TRAILING_LOCATION = new RegExp(
  `\\s+[A-Z][A-Za-z.'-]{3,}\\s+(?:${US_STATES})\\s*$`,
);

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titleCase(value) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (ABBREVIATIONS.has(lower)) return ABBREVIATIONS.get(lower);
      if (lower === 'llc' || lower === 'inc' || lower === 'co') return lower.toUpperCase();
      if (lower === 'atm' || lower === 'irs' || lower === 'hoa' || lower === 'usa') {
        return lower.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1).replace(/'s$/, "'s");
    })
    .join(' ');
}

/**
 * Turn a noisy bank description into a human-friendly merchant name.
 * The raw description is kept in the database for auditing.
 */
export function cleanMerchant(description) {
  let text = String(description ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'Unknown merchant';

  for (const prefix of PREFIXES) {
    text = text.replace(prefix, '');
  }

  // Match known brands before the destructive cleanup below. Real bank
  // descriptions often append city/state and reference numbers.
  const brandHaystack = text.toLowerCase();
  for (const [pattern, brand] of BRANDS) {
    if (pattern.test(brandHaystack)) return brand;
  }

  text = text
    .replace(/\s+#?\d{3,}\b/g, '')
    .replace(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g, '')
    .replace(/\b(?=[A-Z0-9]*\d)[A-Z0-9]{9,}\b/g, '')
    .replace(/\s+US\*[A-Z0-9]+\b/gi, '')
    .replace(TRAILING_LOCATION, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-*#]+|[\s\-*#]+$/g, '')
    .trim();

  if (!text) return 'Unknown merchant';

  const lower = text.toLowerCase();
  for (const [pattern, brand] of BRANDS) {
    if (pattern.test(lower)) return brand;
  }

  const cleaned = titleCase(text);
  return cleaned.length > 80 ? `${cleaned.slice(0, 77)}...` : cleaned;
}

/**
 * Build a compact, stable matching key from the raw description. Used when a
 * user corrects a category so the app can learn a per-user rule.
 */
export function merchantKey(description) {
  const tokens = normalizeText(description)
    .split(' ')
    .filter((token) => {
      if (!token || STOPWORDS.has(token)) return false;
      if (!/[a-z]/.test(token)) return false;
      if (token.length < 3) return false;
      return true;
    });
  if (!tokens.length) return null;
  const key = tokens.slice(0, 2).join(' ');
  return key.length >= 3 ? key.slice(0, 60) : null;
}

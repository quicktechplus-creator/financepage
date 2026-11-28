import { nowIso } from './utils.js';

/**
 * System categories live under user_id = 0 and are shared by every account.
 * Custom categories are owned by a real user id.
 */
export const SYSTEM_CATEGORIES = [
  { name: 'Income', color: '#0f8a65' },
  { name: 'Groceries', color: '#3b82f6' },
  { name: 'Dining', color: '#f59e0b' },
  { name: 'Transport', color: '#8b5cf6' },
  { name: 'Shopping', color: '#ec4899' },
  { name: 'Subscriptions', color: '#06b6d4' },
  { name: 'Bills & Utilities', color: '#64748b' },
  { name: 'Housing', color: '#a16207' },
  { name: 'Entertainment', color: '#f43f5e' },
  { name: 'Health', color: '#14b8a6' },
  { name: 'Travel', color: '#0ea5e9' },
  { name: 'Education', color: '#6366f1' },
  { name: 'Fees', color: '#ef4444' },
  { name: 'Transfer', color: '#94a3b8' },
  { name: 'Uncategorized', color: '#9ca3af' },
];

export const FALLBACK_CATEGORY = 'Uncategorized';

/**
 * Rules are intentionally simple, explainable, and ordered by specificity.
 * A longer matching pattern wins at the same priority, which lets "uber eats"
 * beat "uber" and "amazon fresh" beat "amazon".
 */
export const SYSTEM_RULES = [
  // Income
  { pattern: 'payroll', category: 'Income' },
  { pattern: 'direct dep', category: 'Income' },
  { pattern: 'direct deposit', category: 'Income' },
  { pattern: 'salary', category: 'Income' },
  { pattern: 'interest payment', category: 'Income' },
  { pattern: 'interest earned', category: 'Income' },
  { pattern: 'dividend', category: 'Income' },
  { pattern: 'tax refund', category: 'Income' },
  { pattern: 'irs treas', category: 'Income' },
  { pattern: 'acme corp', category: 'Income' },
  { pattern: 'venmo cashout', category: 'Income', priority: 20 },

  // Groceries
  { pattern: 'whole foods', category: 'Groceries' },
  { pattern: 'wholefds', category: 'Groceries' },
  { pattern: 'trader joe', category: 'Groceries' },
  { pattern: 'safeway', category: 'Groceries' },
  { pattern: 'kroger', category: 'Groceries' },
  { pattern: 'aldi', category: 'Groceries' },
  { pattern: 'costco', category: 'Groceries' },
  { pattern: 'amazon fresh', category: 'Groceries' },
  { pattern: 'sprouts', category: 'Groceries' },
  { pattern: 'wegmans', category: 'Groceries' },
  { pattern: 'publix', category: 'Groceries' },
  { pattern: 'albertsons', category: 'Groceries' },
  { pattern: 'grocery', category: 'Groceries' },
  { pattern: 'supermarket', category: 'Groceries' },

  // Dining
  { pattern: 'starbucks', category: 'Dining' },
  { pattern: 'chipotle', category: 'Dining' },
  { pattern: 'mcdonald', category: 'Dining' },
  { pattern: 'doordash', category: 'Dining' },
  { pattern: 'grubhub', category: 'Dining' },
  { pattern: 'uber eats', category: 'Dining' },
  { pattern: 'postmates', category: 'Dining' },
  { pattern: 'restaurant', category: 'Dining' },
  { pattern: 'cafe', category: 'Dining' },
  { pattern: 'coffee', category: 'Dining' },
  { pattern: 'bistro', category: 'Dining' },
  { pattern: 'pizzeria', category: 'Dining' },
  { pattern: 'taco', category: 'Dining' },
  { pattern: 'sushi', category: 'Dining' },
  { pattern: 'bar & grill', category: 'Dining' },
  { pattern: 'bakery', category: 'Dining' },
  { pattern: 'dunkin', category: 'Dining' },
  { pattern: 'panera', category: 'Dining' },
  { pattern: 'sweetgreen', category: 'Dining' },
  { pattern: 'shake shack', category: 'Dining' },

  // Transport
  { pattern: 'uber trip', category: 'Transport' },
  { pattern: 'lyft', category: 'Transport' },
  { pattern: 'shell', category: 'Transport' },
  { pattern: 'chevron', category: 'Transport' },
  { pattern: 'exxon', category: 'Transport' },
  { pattern: 'arco', category: 'Transport' },
  { pattern: 'gas', category: 'Transport' },
  { pattern: 'fuel', category: 'Transport' },
  { pattern: 'metro', category: 'Transport' },
  { pattern: 'transit', category: 'Transport' },
  { pattern: 'parking', category: 'Transport' },
  { pattern: 'toll', category: 'Transport' },
  { pattern: 'amtrak', category: 'Transport' },
  { pattern: 'geico', category: 'Transport', priority: 20 },

  // Shopping
  { pattern: 'amazon', category: 'Shopping' },
  { pattern: 'amzn', category: 'Shopping' },
  { pattern: 'target', category: 'Shopping' },
  { pattern: 'best buy', category: 'Shopping' },
  { pattern: 'walmart', category: 'Shopping' },
  { pattern: 'etsy', category: 'Shopping' },
  { pattern: 'ebay', category: 'Shopping' },
  { pattern: 'nike', category: 'Shopping' },
  { pattern: 'adidas', category: 'Shopping' },
  { pattern: 'ikea', category: 'Shopping' },
  { pattern: 'home depot', category: 'Shopping' },
  { pattern: 'lowes', category: 'Shopping' },
  { pattern: 'apple store', category: 'Shopping' },
  { pattern: 'wayfair', category: 'Shopping' },
  { pattern: 'macy', category: 'Shopping' },
  { pattern: 'nordstrom', category: 'Shopping' },
  { pattern: 'zara', category: 'Shopping' },
  { pattern: 'h&m', category: 'Shopping' },
  { pattern: 'sephora', category: 'Shopping' },

  // Subscriptions
  { pattern: 'netflix', category: 'Subscriptions' },
  { pattern: 'spotify', category: 'Subscriptions' },
  { pattern: 'hulu', category: 'Subscriptions' },
  { pattern: 'disney+', category: 'Subscriptions' },
  { pattern: 'disney plus', category: 'Subscriptions' },
  { pattern: 'apple.com/bill', category: 'Subscriptions' },
  { pattern: 'icloud', category: 'Subscriptions' },
  { pattern: 'youtube premium', category: 'Subscriptions' },
  { pattern: 'adobe', category: 'Subscriptions' },
  { pattern: 'notion', category: 'Subscriptions' },
  { pattern: 'github', category: 'Subscriptions' },
  { pattern: 'openai', category: 'Subscriptions' },
  { pattern: 'chatgpt', category: 'Subscriptions' },
  { pattern: 'audible', category: 'Subscriptions' },
  { pattern: 'dropbox', category: 'Subscriptions' },
  { pattern: '1password', category: 'Subscriptions' },

  // Bills & Utilities
  { pattern: 'city power', category: 'Bills & Utilities' },
  { pattern: 'power & light', category: 'Bills & Utilities' },
  { pattern: 'electric', category: 'Bills & Utilities' },
  { pattern: 'water', category: 'Bills & Utilities' },
  { pattern: 'utility', category: 'Bills & Utilities' },
  { pattern: 'comcast', category: 'Bills & Utilities' },
  { pattern: 'xfinity', category: 'Bills & Utilities' },
  { pattern: 'at&t', category: 'Bills & Utilities' },
  { pattern: 'verizon', category: 'Bills & Utilities' },
  { pattern: 't-mobile', category: 'Bills & Utilities' },
  { pattern: 'internet', category: 'Bills & Utilities' },
  { pattern: 'insurance', category: 'Bills & Utilities' },

  // Housing
  { pattern: 'rent', category: 'Housing' },
  { pattern: 'mortgage', category: 'Housing' },
  { pattern: 'apartments', category: 'Housing' },
  { pattern: 'landlord', category: 'Housing' },
  { pattern: 'property mgmt', category: 'Housing' },
  { pattern: 'hoa', category: 'Housing' },

  // Entertainment
  { pattern: 'cinema', category: 'Entertainment' },
  { pattern: 'theater', category: 'Entertainment' },
  { pattern: 'steam', category: 'Entertainment' },
  { pattern: 'playstation', category: 'Entertainment' },
  { pattern: 'xbox', category: 'Entertainment' },
  { pattern: 'nintendo', category: 'Entertainment' },
  { pattern: 'concert', category: 'Entertainment' },
  { pattern: 'ticketmaster', category: 'Entertainment' },
  { pattern: 'eventbrite', category: 'Entertainment' },

  // Health
  { pattern: 'cvs', category: 'Health' },
  { pattern: 'walgreens', category: 'Health' },
  { pattern: 'pharmacy', category: 'Health' },
  { pattern: 'clinic', category: 'Health' },
  { pattern: 'dental', category: 'Health' },
  { pattern: 'doctor', category: 'Health' },
  { pattern: 'hospital', category: 'Health' },
  { pattern: 'urgent care', category: 'Health' },
  { pattern: 'optical', category: 'Health' },
  { pattern: 'fitlife', category: 'Health' },
  { pattern: 'gym', category: 'Health' },

  // Travel
  { pattern: 'airline', category: 'Travel' },
  { pattern: 'delta air', category: 'Travel' },
  { pattern: 'united air', category: 'Travel' },
  { pattern: 'american airlines', category: 'Travel' },
  { pattern: 'southwest', category: 'Travel' },
  { pattern: 'hotel', category: 'Travel' },
  { pattern: 'airbnb', category: 'Travel' },
  { pattern: 'booking.com', category: 'Travel' },
  { pattern: 'expedia', category: 'Travel' },
  { pattern: 'marriott', category: 'Travel' },
  { pattern: 'hilton', category: 'Travel' },
  { pattern: 'flight', category: 'Travel' },

  // Education
  { pattern: 'tuition', category: 'Education' },
  { pattern: 'university', category: 'Education' },
  { pattern: 'college', category: 'Education' },
  { pattern: 'udemy', category: 'Education' },
  { pattern: 'coursera', category: 'Education' },
  { pattern: 'textbook', category: 'Education' },
  { pattern: 'school', category: 'Education' },

  // Fees
  { pattern: 'atm fee', category: 'Fees' },
  { pattern: 'service charge', category: 'Fees' },
  { pattern: 'interest charge', category: 'Fees' },
  { pattern: 'late fee', category: 'Fees' },
  { pattern: 'overdraft', category: 'Fees' },
  { pattern: 'fee', category: 'Fees' },

  // Transfers
  { pattern: 'payment thank you', category: 'Transfer' },
  { pattern: 'credit card payment', category: 'Transfer' },
  { pattern: 'autopay', category: 'Transfer' },
  { pattern: 'transfer', category: 'Transfer' },
  { pattern: 'venmo', category: 'Transfer' },
  { pattern: 'zelle', category: 'Transfer' },
  { pattern: 'cash app', category: 'Transfer' },
  { pattern: 'savings', category: 'Transfer' },
  { pattern: 'sparbuch', category: 'Transfer' },

  // A few common German/European export descriptions, so the semicolon
  // sample feels as polished as the US one.
  { pattern: 'gehalt', category: 'Income' },
  { pattern: 'zinsgutschrift', category: 'Income' },
  { pattern: 'miete', category: 'Housing' },
  { pattern: 'rewe', category: 'Groceries' },
  { pattern: 'edeka', category: 'Groceries' },
  { pattern: 'lidl', category: 'Groceries' },
  { pattern: 'aldi', category: 'Groceries' },
  { pattern: 'stadtwerke', category: 'Bills & Utilities' },
  { pattern: 'telekom', category: 'Bills & Utilities' },
  { pattern: 'bvg', category: 'Transport' },
  { pattern: 'db fernverkehr', category: 'Transport' },
  { pattern: 'apotheke', category: 'Health' },
  { pattern: 'zalando', category: 'Shopping' },
  { pattern: 'ikea', category: 'Shopping' },
  { pattern: 'restaurant', category: 'Dining' },
  { pattern: 'cafe', category: 'Dining' },
];

export function seedDatabase(db) {
  const now = nowIso();
  const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO categories (user_id, name, color, is_system, created_at)
    VALUES (0, ?, ?, 1, ?)
  `);
  for (const category of SYSTEM_CATEGORIES) {
    insertCategory.run(category.name, category.color, now);
  }

  const findCategory = db.prepare(
    'SELECT id FROM categories WHERE user_id = 0 AND name = ? COLLATE NOCASE',
  );
  const insertRule = db.prepare(`
    INSERT OR IGNORE INTO category_rules
      (user_id, pattern, category_id, priority, is_learned, created_at)
    VALUES (0, ?, ?, ?, 0, ?)
  `);
  for (const rule of SYSTEM_RULES) {
    const category = findCategory.get(rule.category);
    if (!category) continue;
    insertRule.run(rule.pattern.toLowerCase(), category.id, rule.priority ?? 10, now);
  }
}

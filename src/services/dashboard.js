import { daysBetween, formatDate, isoDate, monthLabel } from '../utils.js';

export const DASHBOARD_RANGES = [
  { key: 'month', label: 'This month' },
  { key: '3m', label: 'Last 3 months' },
  { key: '6m', label: 'Last 6 months' },
  { key: 'ytd', label: 'Year to date' },
];

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function shiftMonthsClamped(date, months) {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const day = Math.min(date.getDate(), lastDay);
  return new Date(target.getFullYear(), target.getMonth(), day);
}

export function resolveRange(key, now = new Date()) {
  const selected = DASHBOARD_RANGES.find((range) => range.key === key) || DASHBOARD_RANGES[0];
  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let startDate;
  let previousStart;
  let previousEnd;

  if (selected.key === 'month') {
    startDate = firstOfMonth(endDate);
    previousStart = shiftMonthsClamped(startDate, -1);
    previousEnd = shiftMonthsClamped(endDate, -1);
  } else if (selected.key === '3m') {
    startDate = new Date(endDate.getFullYear(), endDate.getMonth() - 2, 1);
    previousStart = shiftMonthsClamped(startDate, -3);
    previousEnd = shiftMonthsClamped(endDate, -3);
  } else if (selected.key === '6m') {
    startDate = new Date(endDate.getFullYear(), endDate.getMonth() - 5, 1);
    previousStart = shiftMonthsClamped(startDate, -6);
    previousEnd = shiftMonthsClamped(endDate, -6);
  } else {
    startDate = new Date(endDate.getFullYear(), 0, 1);
    previousStart = shiftMonthsClamped(startDate, -12);
    previousEnd = shiftMonthsClamped(endDate, -12);
  }

  const start = isoDate(startDate);
  const end = isoDate(endDate);
  const previousStartIso = isoDate(previousStart);
  const previousEndIso = isoDate(previousEnd);
  const days = daysBetween(start, end);
  const previousDays = daysBetween(previousStartIso, previousEndIso);

  return {
    key: selected.key,
    label: selected.label,
    start,
    end,
    previousStart: previousStartIso,
    previousEnd: previousEndIso,
    days,
    previousDays,
    periodLabel: periodLabel(startDate, endDate),
    previousLabel: periodLabel(previousStart, previousEnd),
  };
}

function periodLabel(startDate, endDate) {
  const sameYear = startDate.getFullYear() === endDate.getFullYear();
  const sameMonth = sameYear && startDate.getMonth() === endDate.getMonth();
  const start = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(startDate);
  const end = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(endDate);
  if (sameMonth) {
    const dayOnly = new Intl.DateTimeFormat('en-US', { day: 'numeric' }).format(endDate);
    return `${start} – ${dayOnly}, ${endDate.getFullYear()}`;
  }
  return `${start} – ${end}`;
}

function totalsFor(db, userId, start, end) {
  return db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN amount_cents > 0 THEN amount_cents ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END), 0) AS expenses,
        COALESCE(SUM(amount_cents), 0) AS net,
        COUNT(*) AS count
       FROM transactions
       WHERE user_id = ? AND posted_on >= ? AND posted_on <= ?`,
    )
    .get(userId, start, end);
}

function percentChange(current, previous) {
  if (!previous) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function savingsRate(income, net) {
  if (!income) return null;
  return (net / income) * 100;
}

function categoryBreakdown(db, userId, start, end) {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.color, SUM(-t.amount_cents) AS total, COUNT(*) AS count
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ? AND t.posted_on >= ? AND t.posted_on <= ?
         AND t.amount_cents < 0
       GROUP BY c.id
       ORDER BY total DESC`,
    )
    .all(userId, start, end);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const top = rows.slice(0, 6);
  const rest = rows.slice(6);
  const slices = top.map((row) => ({ ...row, share: total ? (row.total / total) * 100 : 0 }));
  if (rest.length) {
    const otherTotal = rest.reduce((sum, row) => sum + row.total, 0);
    slices.push({
      id: null,
      name: 'Other categories',
      color: '#9ca3af',
      total: otherTotal,
      count: rest.reduce((sum, row) => sum + row.count, 0),
      share: total ? (otherTotal / total) * 100 : 0,
    });
  }
  return { rows, slices, total };
}

function monthlyTrend(db, userId, now = new Date()) {
  const buckets = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    buckets.push({
      key,
      label: monthLabel(key),
      shortLabel: new Intl.DateTimeFormat('en-US', { month: 'short' }).format(date),
      income: 0,
      expenses: 0,
    });
  }
  const start = `${buckets[0].key}-01`;
  const end = isoDate(now);
  const rows = db
    .prepare(
      `SELECT substr(posted_on, 1, 7) AS month,
        COALESCE(SUM(CASE WHEN amount_cents > 0 THEN amount_cents ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN amount_cents < 0 THEN -amount_cents ELSE 0 END), 0) AS expenses
       FROM transactions
       WHERE user_id = ? AND posted_on >= ? AND posted_on <= ?
       GROUP BY month`,
    )
    .all(userId, start, end);
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  for (const bucket of buckets) {
    const row = byMonth.get(bucket.key);
    if (row) {
      bucket.income = row.income;
      bucket.expenses = row.expenses;
    }
  }
  return buckets;
}

function topMerchants(db, userId, start, end) {
  const rows = db
    .prepare(
      `SELECT merchant, SUM(-amount_cents) AS total, COUNT(*) AS count
       FROM transactions
       WHERE user_id = ? AND posted_on >= ? AND posted_on <= ? AND amount_cents < 0
       GROUP BY merchant
       ORDER BY total DESC
       LIMIT 5`,
    )
    .all(userId, start, end);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  return rows.map((row) => ({ ...row, share: total ? (row.total / total) * 100 : 0 }));
}

function largestExpense(db, userId, start, end) {
  return db
    .prepare(
      `SELECT t.id, t.posted_on, t.merchant, t.description, t.amount_cents,
              c.name AS category_name, c.color AS category_color
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ? AND t.posted_on >= ? AND t.posted_on <= ? AND t.amount_cents < 0
       ORDER BY t.amount_cents ASC
       LIMIT 1`,
    )
    .get(userId, start, end);
}

function recentTransactions(db, userId, limit = 8) {
  return db
    .prepare(
      `SELECT t.*, c.name AS category_name, c.color AS category_color
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ?
       ORDER BY t.posted_on DESC, t.id DESC
       LIMIT ?`,
    )
    .all(userId, limit);
}

export function getDashboardData(db, userId, rangeKey = 'month') {
  const now = new Date();
  const range = resolveRange(rangeKey, now);
  const current = totalsFor(db, userId, range.start, range.end);
  const previous = totalsFor(db, userId, range.previousStart, range.previousEnd);
  const categories = categoryBreakdown(db, userId, range.start, range.end);
  const trend = monthlyTrend(db, userId, now);
  const merchants = topMerchants(db, userId, range.start, range.end);
  const largest = largestExpense(db, userId, range.start, range.end);
  const recent = recentTransactions(db, userId, 8);
  const allTime = db
    .prepare('SELECT COUNT(*) AS count, MIN(posted_on) AS first_date, MAX(posted_on) AS last_date FROM transactions WHERE user_id = ?')
    .get(userId);

  const currentSavings = savingsRate(current.income, current.net);
  const previousSavings = savingsRate(previous.income, previous.net);

  return {
    range,
    current,
    previous,
    trend,
    categories: categories.slices,
    categoryRows: categories.rows,
    categoryTotal: categories.total,
    merchants,
    largest,
    recent,
    allTime,
    kpis: {
      income: {
        value: current.income,
        previous: previous.income,
        change: percentChange(current.income, previous.income),
      },
      expenses: {
        value: current.expenses,
        previous: previous.expenses,
        change: percentChange(current.expenses, previous.expenses),
      },
      net: {
        value: current.net,
        previous: previous.net,
        change: percentChange(current.net, previous.net),
      },
      savings: {
        value: currentSavings,
        previous: previousSavings,
        change:
          currentSavings !== null && previousSavings !== null
            ? currentSavings - previousSavings
            : null,
      },
    },
    averageDailySpend: range.days ? current.expenses / range.days : 0,
    hasData: allTime.count > 0,
    rangeLabel: range.label,
    rangePeriod: range.periodLabel,
    previousPeriod: range.previousLabel,
    generatedAt: new Date(),
    formattedStart: formatDate(range.start),
  };
}

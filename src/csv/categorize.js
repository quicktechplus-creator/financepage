import { normalizeText } from './merchant.js';

/**
 * Pick the most specific matching rule. User-learned rules have priority 100,
 * system rules 10; at equal priority the longer pattern wins.
 */
export function matchRule(description, rules = []) {
  const haystack = normalizeText(description);
  if (!haystack) return null;
  let best = null;
  for (const rule of rules) {
    const pattern = rule.normalizedPattern || normalizeText(rule.pattern);
    if (!pattern) continue;
    if (!haystack.includes(pattern)) continue;
    const priority = Number(rule.priority) || 0;
    if (
      !best ||
      priority > best.priority ||
      (priority === best.priority && pattern.length > best.pattern.length)
    ) {
      best = { rule, pattern, priority };
    }
  }
  return best ? best.rule : null;
}

export function categorize(description, rules = [], { fallbackId = null } = {}) {
  const match = matchRule(description, rules);
  return match ? match.category_id : fallbackId;
}

export function suggestCategory(description, rules = [], categoriesById = new Map()) {
  const match = matchRule(description, rules);
  return match ? categoriesById.get(match.category_id) || null : null;
}

export function prepareRules(rules = []) {
  return rules.map((rule) => ({
    ...rule,
    normalizedPattern: normalizeText(rule.pattern),
  }));
}

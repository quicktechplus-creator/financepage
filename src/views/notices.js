export function noticeFor(query) {
  const has = (key) => query.has(key);
  if (has('welcome')) {
    return {
      type: 'success',
      title: 'Welcome to Ledgerly',
      message: 'Import a bank CSV or load sample data to start building your dashboard.',
    };
  }
  if (has('saved')) {
    const what = query.get('saved');
    if (what === 'profile') return { type: 'success', title: 'Profile saved', message: 'Your account details have been updated.' };
    if (what === 'password') return { type: 'success', title: 'Password updated', message: 'Other sessions were signed out for safety.' };
  }
  if (has('updated')) {
    return {
      type: 'success',
      title: 'Category updated',
      message: 'Ledgerly learned this merchant and will use it for future imports.',
    };
  }
  if (has('deleted')) {
    return { type: 'success', title: 'Transaction deleted', message: 'The transaction was removed from your ledger.' };
  }
  if (has('category_added')) {
    return { type: 'success', title: 'Category created', message: 'Your new category is ready to use.' };
  }
  if (has('category_deleted')) {
    return { type: 'success', title: 'Category deleted', message: 'Its transactions were moved to Uncategorized.' };
  }
  if (has('rule_added')) {
    return { type: 'success', title: 'Rule added', message: 'It will apply the next time you import or recategorize.' };
  }
  if (has('rule_deleted')) {
    return { type: 'success', title: 'Rule deleted', message: 'The rule will no longer be applied.' };
  }
  if (has('recategorized')) {
    const count = Number(query.get('recategorized')) || 0;
    return {
      type: count ? 'success' : 'warning',
      title: count ? 'Rules applied' : 'Nothing to recategorize',
      message: count
        ? `${count} uncategorized transaction${count === 1 ? '' : 's'} updated.`
        : 'All of your transactions already have a category.',
    };
  }
  if (has('demo_reset')) {
    return { type: 'success', title: 'Demo restored', message: 'The sample transactions are back.' };
  }
  if (has('demo_locked')) {
    return {
      type: 'warning',
      title: 'Demo mode',
      message: 'Destructive actions are disabled in the shared demo. Reset the demo if you need a clean slate.',
    };
  }
  if (has('session_expired')) {
    return { type: 'warning', title: 'Session expired', message: 'Please sign in again to continue.' };
  }
  if (has('error')) {
    const message = query.get('error');
    const known = {
      session: 'Your session expired. Please sign in again.',
      demo_disabled: 'The demo is not enabled on this instance.',
      not_found: 'That item could not be found.',
    };
    return {
      type: 'error',
      title: 'Something went wrong',
      message: known[message] || 'Please try again.',
    };
  }
  return null;
}

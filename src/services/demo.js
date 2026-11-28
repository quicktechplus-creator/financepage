import fs from 'node:fs';
import { config } from '../config.js';
import { createUser, findUserByEmail } from '../auth.js';
import { importSample } from './samples.js';

export function ensureDemoUser(db) {
  let user = findUserByEmail(db, config.demoEmail);
  if (!user) {
    user = createUser(db, {
      email: config.demoEmail,
      name: 'Demo Explorer',
      password: config.demoPassword,
      isDemo: true,
    });
  } else if (!user.is_demo) {
    db.prepare('UPDATE users SET is_demo = 1 WHERE id = ?').run(user.id);
    user = findUserByEmail(db, config.demoEmail);
  }

  const count = db
    .prepare('SELECT COUNT(*) AS count FROM transactions WHERE user_id = ?')
    .get(user.id).count;
  if (count === 0) {
    try {
      importSample(db, user.id, 'us-bank', { account: 'Everyday Checking' });
    } catch (error) {
      console.error('[demo] Could not seed sample transactions:', error.message);
    }
  }
  return user;
}

export function resetDemoData(db, user) {
  const drafts = db.prepare('SELECT file_path FROM import_drafts WHERE user_id = ?').all(user.id);
  for (const draft of drafts) {
    try {
      fs.rmSync(draft.file_path, { force: true });
    } catch {
      // Best effort.
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM import_drafts WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM transactions WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM import_batches WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM category_rules WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM categories WHERE user_id = ?').run(user.id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return importSample(db, user.id, 'us-bank', { account: 'Everyday Checking' });
}

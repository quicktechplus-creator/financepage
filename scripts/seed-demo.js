import { getDb, closeDb } from '../src/db.js';
import { ensureDemoUser, resetDemoData } from '../src/services/demo.js';
import { config } from '../src/config.js';

const db = getDb();
const user = ensureDemoUser(db);
const reset = process.argv.includes('--reset');

if (reset) {
  resetDemoData(db, user);
  console.log('Demo data reset.');
}

const count = db
  .prepare('SELECT COUNT(*) AS count FROM transactions WHERE user_id = ?')
  .get(user.id).count;

console.log(`Demo account ready: ${user.email} / ${config.demoPassword}`);
console.log(`${count.toLocaleString('en-US')} demo transactions in ${config.dbPath}`);
closeDb();

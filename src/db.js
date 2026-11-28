import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { seedDatabase } from './seed.js';

let singleton = null;

export function createDatabase(filename) {
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);
  if (filename !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  const schema = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  db.exec(schema);
  seedDatabase(db);
  cleanup(db);
  return db;
}

export function getDb() {
  if (!singleton) singleton = createDatabase(config.dbPath);
  return singleton;
}

export function closeDb() {
  if (singleton) {
    singleton.close();
    singleton = null;
  }
}

export function cleanup(db) {
  const now = new Date().toISOString();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);

  const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const drafts = db.prepare('SELECT id, file_path FROM import_drafts WHERE created_at < ?').all(cutoff);
  for (const draft of drafts) {
    try {
      fs.rmSync(draft.file_path, { force: true });
    } catch {
      // Best effort cleanup.
    }
  }
  db.prepare('DELETE FROM import_drafts WHERE created_at < ?').run(cutoff);
}

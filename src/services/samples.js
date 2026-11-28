import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { importBuffer } from './import.js';

export const SAMPLE_FILES = [
  {
    id: 'us-bank',
    filename: 'sample-bank-transactions.csv',
    title: 'US bank export',
    description: 'Signed amounts, noisy merchant descriptions, seven months of activity.',
    tag: 'Recommended',
  },
  {
    id: 'debit-credit',
    filename: 'sample-debit-credit.csv',
    title: 'Debit / credit columns',
    description: 'Separate debit and credit columns, as used by many UK and US banks.',
    tag: 'Mapping demo',
  },
  {
    id: 'european',
    filename: 'sample-european.csv',
    title: 'European semicolon CSV',
    description: 'Semicolon delimiters, DD.MM.YYYY dates, and comma decimals.',
    tag: 'Parser demo',
  },
];

export function getSample(id) {
  return SAMPLE_FILES.find((sample) => sample.id === id || sample.filename === id) || null;
}

export function samplePath(id) {
  const sample = getSample(id);
  if (!sample) return null;
  const resolved = path.join(config.sampleDir, sample.filename);
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

export function readSample(id) {
  const file = samplePath(id);
  if (!file) return null;
  return { sample: getSample(id), buffer: fs.readFileSync(file) };
}

export function importSample(db, userId, id = 'us-bank', { account = 'Sample data' } = {}) {
  const loaded = readSample(id);
  if (!loaded) throw new Error(`Sample file "${id}" is missing.`);
  return importBuffer(db, userId, loaded.sample.filename, loaded.buffer, {
    account,
    respect_category: '0',
  });
}

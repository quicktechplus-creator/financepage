import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Tiny .env loader so the project needs zero runtime dependencies. */
function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const key = match[1];
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv(path.join(ROOT, '.env'));

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
}

function number(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const env = process.env.NODE_ENV || 'development';
const dataDir = process.env.DATA_DIR
  ? path.resolve(ROOT, process.env.DATA_DIR)
  : path.join(ROOT, 'data');

export const config = {
  root: ROOT,
  env,
  isProduction: env === 'production',
  port: number(process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',
  appName: process.env.APP_NAME || 'Ledgerly',
  dataDir,
  dbPath: process.env.DB_PATH
    ? path.resolve(ROOT, process.env.DB_PATH)
    : path.join(dataDir, 'ledgerly.db'),
  tmpDir: path.join(dataDir, 'tmp'),
  publicDir: path.join(ROOT, 'public'),
  sampleDir: path.join(ROOT, 'sample-data'),
  demoMode: bool(process.env.DEMO_MODE, env !== 'production'),
  demoEmail: (process.env.DEMO_EMAIL || 'demo@ledgerly.app').toLowerCase(),
  demoPassword: process.env.DEMO_PASSWORD || 'demo1234',
  sessionDays: Math.max(1, number(process.env.SESSION_DAYS, 30)),
  secureCookies: bool(process.env.SECURE_COOKIES, env === 'production'),
  maxUploadBytes: 5 * 1024 * 1024,
  maxImportRows: 20000,
  pageSize: 25,
  githubUrl: process.env.GITHUB_URL || '',
  currency: process.env.CURRENCY || 'USD',
};

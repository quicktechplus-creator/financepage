# Ledgerly — Personal Finance Dashboard with CSV Import

> **Live demo:** <https://ledgerly-1osr.onrender.com> — click **Try the demo** on the landing page. On Render's free plan the first request may take a few seconds to wake the service. Locally, the same one-click demo is at <http://localhost:3000/demo>.

A self-hosted web app that turns messy bank CSV exports into a clean ledger, automatic categories, and cashflow charts. Upload a statement, review the detected columns, and the dashboard fills itself in.

## What it is

Users upload a bank CSV, Ledgerly parses and normalizes it, guesses categories from rules, and visualizes spending over time. Everything runs in a single Node.js process with a local SQLite file — no external services, no API keys, no runtime dependencies.

## Why it impresses

- **Real CSV engineering** — quoted fields, escaped quotes, multi-line cells, BOM, four delimiters, US/EU/ISO/named dates, Excel serials, currency symbols, `(45.00)` negatives, and separate debit/credit columns.
- **Two-step import** — the server previews detected columns and rows before a single transaction writes to the database.
- **Idempotent ingestion** — a `UNIQUE(user_id, source_hash)` fingerprint means uploading the same statement twice never double-counts it.
- **Authentication that is actually implemented** — scrypt password hashes, hashed session tokens in SQLite, CSRF tokens on every POST, and per-IP/email login throttling.
- **Charting without libraries** — responsive canvas bar and donut charts with hover readouts, under a strict CSP with zero inline scripts or styles.
- **Deployment-ready** — `Dockerfile`, `render.yaml`, health check, environment configuration, and a runbook below.

**Skills demonstrated:** backend HTTP routing, database modeling, authentication, data parsing/normalization, data visualization, and deployment.

## Features

| Area | What you get |
| --- | --- |
| Import | Drag/drop or paste CSV; comma, semicolon, tab, and pipe delimiters; automatic encoding detection (UTF-8 / Windows-1252); column mapping preview; 5 MB / 20,000 row limits |
| Normalization | Integer cents (no floating-point money), ISO dates, cleaned merchant names, raw description retained for auditing |
| Categories | 15 seeded system categories, ~150 built-in rules, user rules, and learning from category corrections |
| Dashboard | Four KPIs with period-over-period deltas, six-month cashflow chart, spending donut, top merchants, recent activity, and insights |
| Ledger | Search, month/category filters, sorting, pagination, inline category edits, deletes, and CSV export |
| Accounts | Registration, login, profile/password settings, account/data deletion, demo mode with reset |
| Privacy | Local SQLite file, no analytics, no third-party requests, strict CSP, hashed sessions |

## Screenshots

| Landing page | Dashboard |
| --- | --- |
| ![Ledgerly landing page](docs/landing.png) | ![Ledgerly dashboard with cashflow and category charts](docs/dashboard.png) |

## Quick start

Requires **Node.js 24 or newer**. There is nothing to install — the app uses only Node built-ins, including `node:sqlite`.

```bash
cd finance/dashboard
npm start
```

Open <http://localhost:3000>. Register an account, or enter the one-click demo.

> **Using Apache / `htdocs`?** The legacy PHP site is the front door at `http://localhost/finance/`, and Ledgerly lives in `finance/dashboard/`. The dashboard's `index.html` redirects `http://localhost/finance/dashboard/` to the Node server at port 3000. Keep `npm start` running in `finance/dashboard/`, then click **Open Ledgerly dashboard** on the legacy finance page. If you open a folder as a `file://` path, use <http://localhost:3000> instead — browsers cannot run Node apps from local files.

For local development with auto-reload:

```bash
npm run dev
```

To pre-create the demo account and data from the command line:

```bash
npm run seed:demo
# reset it to the original sample data
npm run seed:demo -- --reset
```

### Demo account

| Email | Password |
| --- | --- |
| `demo@ledgerly.app` | `demo1234` |

Override both with `DEMO_EMAIL` and `DEMO_PASSWORD`. Set `DEMO_MODE=false` to remove the demo entirely (recommended for a private production instance).

## Sample CSVs included

All three files live in [`sample-data/`](sample-data) and are downloadable from the import page.

| File | Format | Why it is useful |
| --- | --- | --- |
| [`sample-bank-transactions.csv`](sample-data/sample-bank-transactions.csv) | `Date,Description,Amount,Balance` with signed amounts | 270 rows across May–November 2026; noisy real-world merchant strings |
| [`sample-debit-credit.csv`](sample-data/sample-debit-credit.csv) | `Date,Description,Debit,Credit,Balance` | Exercises separate debit/credit column detection |
| [`sample-european.csv`](sample-data/sample-european.csv) | `Datum;Beschreibung;Betrag` with `DD.MM.YYYY` and comma decimals | Exercises semicolon delimiters and day-first dates |

You can also load the US bank sample directly into any account from **Import → Load sample data**.

## CSV format support

```csv
Date,Description,Amount
11/02/2026,"WHOLE FOODS MKT #10234 SEATTLE WA",-84.32
11/03/2026,SQ *CHIPOTLE 1029,-14.75
11/15/2026,ACH DEPOSIT ACME CORP PAYROLL,3250.00
```

- **Dates:** `YYYY-MM-DD`, `MM/DD/YYYY`, `DD.MM.YYYY`, `2 Nov 2026`, `November 2, 2026`, ISO timestamps, and Excel serial numbers. Ambiguous values use the detected order, which you can override in the preview.
- **Amounts:** signed numbers, `$1,234.56`, European `1.234,56`, `(45.00)` for negatives, `45.00 CR` / `DR`, or two separate debit and credit columns.
- **Columns:** the preview lets you map date, description, amount (or debit/credit), category, account, balance, and type; flip all signs if an export inverts income and expenses.
- **Duplicates:** each row is fingerprinted from date, amount, account, and normalized description. Re-importing is safe.
- **Categories:** if a CSV has a category column, enable “use the CSV category column”; otherwise rules decide, and unmatched rows land in `Uncategorized`.

Rows with invalid dates, missing amounts, or zero amounts are skipped and reported — never silently coerced.

## Architecture

```text
server.js                 HTTP server, routes, sessions, CSRF
src/
  config.js               Environment configuration
  db.js / schema.sql      SQLite connection, migrations, cleanup
  auth.js                 scrypt hashes, sessions, throttle
  http.js                 Request parsing (URL-encoded + multipart), security headers, static files
  csv/
    parser.js             RFC-4180-ish CSV tokenizer
    detect.js             Header + column mapping detection
    dates.js              Date parsing and order detection
    amounts.js            Locale-aware money parsing to integer cents
    merchant.js           Merchant cleanup and rule keys
    categorize.js         Rule matching
  services/               Dashboard, transactions, categories, imports, samples, demo
  views/                  Server-rendered HTML with escaped template literals
public/
  styles.css              Dependency-free design system
  app.js                  Navigation, uploads, forms, canvas charts
sample-data/              Three downloadable example statements
tests/                    node:test suites
```

The database has `users`, `sessions`, `categories`, `category_rules`, `import_batches`, `import_drafts`, and `transactions` tables. Money is stored as integer cents; dates as `YYYY-MM-DD`; sessions as SHA-256 token hashes with a separate CSRF token.

### Security notes

- Passwords use `scrypt` with a per-user random salt.
- Session tokens are hashed at rest; only the hash is stored in SQLite.
- Every POST requires a CSRF token matching the session (or an anonymous CSRF cookie for login/register/demo).
- Login attempts are throttled per IP and email for 15 minutes.
- Strict `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` headers; no inline scripts or styles.
- Uploaded drafts expire after two hours and are removed from disk.
- Demo accounts cannot delete data or change credentials; they can reset their sample data.

## Tests

```bash
npm test
```

37 tests cover CSV parsing, delimiter/header detection, date and money formats, merchant cleanup, rule matching, import idempotency, sample files, auth, sessions, CSRF, throttling, categories, learned rules, and currency formatting.

## Configuration

Copy `.env.example` to `.env` and edit as needed. Every value is optional.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `NODE_ENV` | `development` | `production` enables secure cookies and cached assets |
| `DATA_DIR` | `./data` | Directory for the SQLite file and temporary uploads |
| `DB_PATH` | `./data/ledgerly.db` | Explicit database path |
| `DEMO_MODE` | on outside production | Show the one-click demo |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | `demo@ledgerly.app` / `demo1234` | Demo credentials |
| `SESSION_DAYS` | `30` | Session lifetime |
| `SECURE_COOKIES` | `true` in production | Require HTTPS for cookies |
| `GITHUB_URL` | empty | Repository URL shown in the footer |
| `APP_NAME` | `Ledgerly` | Product name |
| `CURRENCY` | `USD` | Display currency code |

Health check: `GET /healthz` returns `{ "status": "ok", ... }`.

## Deploy

### Render (included blueprint)

1. Push this repository to GitHub.
2. In Render, choose **Blueprint** and point it at `render.yaml`.
3. Set `GITHUB_URL` to your repository URL and a strong `DEMO_PASSWORD`.
4. The live demo above already uses this blueprint. For your own instance, deploy it and update the **Live demo** link in your fork.

The blueprint uses Docker, exposes `$PORT`, and enables `/healthz`. Render's free plan has an ephemeral filesystem; attach a persistent disk (or upgrade the plan) if you want registrations to survive restarts.

### Docker

```bash
docker build -t ledgerly .
docker run -p 3000:3000 -v ledgerly-data:/app/data \
  -e NODE_ENV=production \
  -e DEMO_MODE=true \
  -e DEMO_PASSWORD=choose-a-password \
  ledgerly
```

### Any Node host

The app binds to `0.0.0.0:$PORT`, so it works on Fly.io, Railway, Cloud Run, VPS, or a Raspberry Pi. Run `npm start` with a persistent `DATA_DIR` behind HTTPS. Set `SECURE_COOKIES=true` when terminating TLS at a proxy.

### Publishing this repository

This folder is an independent git repository, published at <https://github.com/quicktechplus-creator/financepage>. To push your own fork:

```bash
cd finance/dashboard
git remote add origin https://github.com/<your-username>/<your-repo>.git
git branch -M main
git push -u origin main
```

## Roadmap ideas

- Recurring-transaction detection and budget targets
- Multi-account balance reconciliation from the `Balance` column
- Additional chart ranges and tag-based filtering
- Optional encrypted cloud backup

## License

[MIT](LICENSE) — use it, fork it, learn from it.

Built with Node.js built-ins only. No frameworks, no bundlers, no telemetry.

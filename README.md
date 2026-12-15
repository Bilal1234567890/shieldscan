# BMS Alpha Tech Hub — Shield Scan

**Developed by THE WEB DEVELOPER**

Security platform combining a **Next.js** dashboard and APIs with an optional **Rust** scanner worker, **GitHub** automation, **npm/OSV** CVE reporting, and **OWASP ZAP** dynamic scans.

## Do you need a backend?

| Layer | Role |
|--------|------|
| **Next.js (this repo)** | UI, REST APIs, webhooks, history, exports — required |
| **Rust worker** (`services/bms-scanner`) | Optional high-performance static rules — recommended at scale |
| **OWASP ZAP (Docker)** | Optional DAST for live URLs |
| **GitHub + OpenAI** | Optional integrations via env vars |

You are **not** building frontend-only; scanners and persistence run server-side. The browser only drives progress UI and displays pass rates.

## Quick start

```bash
npm install
npm run dev
```

Optional Rust worker:

```bash
cd services/bms-scanner
cargo run
# set RUST_SCANNER_URL=http://127.0.0.1:8787 in .env.local
```

Optional ZAP:

```bash
docker compose -f docker-compose.zap.yml up -d
# set ZAP_BASE_URL=http://127.0.0.1:8080
```

## Features (1–4)

1. **GitHub** — `POST /api/scan/github`, webhook `POST /api/github/webhook` (push + pull_request), PR comments when `postComment` is true.
2. **Dependency CVEs** — `POST /api/scan/deps` (npm audit + OSV).
3. **ZAP** — enabled on URL scans when `ZAP_BASE_URL` is set.
4. **Accounts & history** — `POST /api/auth/register`, scans saved under `data/bms-alpha-db.json`, export CSV/JSON from UI or `/api/export/[scanId]`.

## UI

- Loading **progress bar with percentage** during scans.
- **Pass rate %** and category bars: green (strong) → amber → **red (weakest area)**.
- Findings bordered by severity color.

See `/docs` in the app for architecture details.
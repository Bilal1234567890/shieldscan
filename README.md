# BMS Alpha Tech Hub — Shield Scan

**Developed by THE WEB DEVELOPER**

Security platform for developers: paste or upload code, scan live URLs, check dependencies for CVEs, and review results with pass rates and exportable reports. No login — each visitor gets private history tied to their browser.

| | |
|---|---|
| **Live app (Vercel)** | [https://shieldscan-ashen.vercel.app](https://shieldscan-ashen.vercel.app) |
| **GitHub** | [github.com/Bilal1234567890/shieldscan](https://github.com/Bilal1234567890/shieldscan) |
| **3D architecture map** | `/architecture` on the live site |

---

## How everything works

### 1. What you see in the browser (frontend)

- **Scanner** — tabs: paste code, upload files/folder/zip, live URL, `package.json` CVE scan, GitHub repo scan.
- **Progress bar** — percentage while the server runs checks.
- **Results** — pass rate %, security score, color-coded findings (red = fix first), file paths and line numbers when available.
- **My history** — only scans from **your** device (cookie + IP/region label).
- **Guide** (`/docs`) and **3D system map** (`/architecture`).

### 2. What runs on the server (main backend)

The **backend is not separate** from the website. It is **Next.js API routes** on the same deployment:

| API | Purpose |
|-----|---------|
| `POST /api/scan/code` | Static rules + syntax (missing tags, braces) + optional AI |
| `POST /api/scan/upload` | Many files or `.zip` batch scan |
| `POST /api/scan/url` | Headers, TLS, path probes, optional ZAP |
| `POST /api/scan/deps` | `npm audit` + OSV CVE lookup |
| `POST /api/scan/github` | Fetch repo files and scan (needs `GITHUB_TOKEN` on server) |
| `POST /api/github/webhook` | Auto-scan on push/PR (optional) |
| `GET /api/history` | List scans for current visitor cookie |
| `GET /api/export/[scanId]` | Download JSON or CSV |

**Detectors** label each finding: `rules-engine`, `syntax-check`, `rust-engine`, `ai-analyzer`, `npm-audit`, `osv`, `zap`, `github`, etc.

### 3. Optional Rust worker (extra backend)

Heavy static pattern matching can run in **`services/bms-scanner`** (Rust + Axum). The Next.js app calls it only if you set **`RUST_SCANNER_URL`**. Without it, scanning still works using Node.js rules.

### 4. Privacy (no accounts)

- Middleware sets cookie `bms_vid` (anonymous visitor id).
- Each scan stores **visitor id**, **IP**, and **approximate location** (for your history view only).
- Other users cannot see your history.

### 5. Data storage today vs production

| Environment | History storage |
|-------------|-----------------|
| **Local** (`npm run dev`) | `data/bms-alpha-db.json` |
| **Vercel (current)** | Same JSON path, but disk is **ephemeral** — history **resets** on redeploy |
| **Production (recommended)** | **Postgres** (Neon) via `DATABASE_URL` — wire-up is the next step after you create the DB |

---

## Architecture (text diagram)

```
                    ┌─────────────────────────────┐
                    │   Browser (Shield Scan UI)  │
                    └──────────────┬──────────────┘
                                   │ HTTPS
                    ┌──────────────▼──────────────┐
                    │  Vercel — Next.js (FREE)      │
                    │  • Pages + /api/* (backend)    │
                    └─┬────────┬─────────┬──────────┘
                      │        │         │
         ┌────────────┘        │         └────────────────┐
         ▼                     ▼                          ▼
  ┌──────────────┐    ┌──────────────┐           ┌───────────────┐
  │ Neon Postgres│    │ Rust worker  │           │ OpenAI / GitHub│
  │ (history DB) │    │ (optional)   │           │ (optional keys)│
  └──────────────┘    └──────────────┘           └───────────────┘
```

---

## Host the main backend for free (already on Vercel)

Your **frontend + API backend** are one **Vercel** project:

1. Code on GitHub → Vercel **Import** → deploy (Hobby plan is **free** for personal use).
2. Every `git push` to `main` can auto-deploy after Git is connected in Vercel **Settings → Git**.

**Environment variables** (Vercel → Project → Settings → Environment Variables):

| Variable | Required? | Purpose |
|----------|-----------|---------|
| `DATABASE_URL` | For persistent history | Neon Postgres connection string |
| `OPENAI_API_KEY` | Optional | AI findings |
| `GITHUB_TOKEN` | Optional | GitHub tab + webhooks |
| `GITHUB_WEBHOOK_SECRET` | Optional | Verify webhooks |
| `RUST_SCANNER_URL` | Optional | URL of your Rust service (see below) |
| `ZAP_BASE_URL` | Optional | Separate ZAP container |

Copy `.env.example` to `.env.local` for local development.

---

## Host the Rust backend for free and connect it

The Rust app lives in **`services/bms-scanner`**. It exposes:

- `GET /health`
- `POST /scan/code` — body: `{ "code": "...", "filename": "optional" }`

Default port: **`8787`** (`BMS_SCANNER_ADDR=0.0.0.0:8787`).

### Option A — Fly.io (good free allowance for small apps)

1. Install [flyctl](https://fly.io/docs/hands-on/install-flyctl/).
2. In the repo:

```bash
cd services/bms-scanner
fly launch --no-deploy
```

3. Use a `Dockerfile` or fly’s Rust buildpack; set **internal port 8787**.
4. Deploy: `fly deploy`
5. Copy the public URL (e.g. `https://bms-scanner.fly.dev`).
6. In **Vercel** → Environment Variables:

```env
RUST_SCANNER_URL=https://bms-scanner.fly.dev
```

7. **Redeploy** the Vercel project. Code scans will call Rust when that URL is set.

### Option B — Render (free tier, sleeps when idle)

1. [render.com](https://render.com) → **New → Web Service** → connect GitHub repo.
2. **Root directory:** `services/bms-scanner`
3. **Runtime:** Rust  
4. **Build:** `cargo build --release`  
5. **Start:** `./target/release/bms-scanner`  
6. Set env `BMS_SCANNER_ADDR=0.0.0.0:10000` (Render often uses port from `$PORT`).
7. Use the Render URL as `RUST_SCANNER_URL` on Vercel.

### Option C — Run at home / VPS (always free if you already have a machine)

```bash
cd services/bms-scanner
cargo run
```

Use a tunnel (Cloudflare Tunnel, ngrok) for HTTPS, then set `RUST_SCANNER_URL` on Vercel.

> **Note:** Do **not** deploy Rust inside the same Vercel Next project as a “service” unless you configure Vercel Services with a proper Rust entrypoint. Keeping Rust on **Fly / Render** and pointing `RUST_SCANNER_URL` at it is simpler.

---

## Get a database for free and connect it

Scan history should live in **Postgres**, not on Vercel’s temporary disk.

### Step 1 — Create Neon (free) from Vercel

1. [vercel.com](https://vercel.com) → project **shieldscan**.
2. **Storage** → **Create Database** → **Neon** → name it (e.g. `shieldscan-db`).
3. Vercel adds **`DATABASE_URL`** to the project automatically.

### Step 2 — Local development

1. Vercel → **Settings** → **Environment Variables** → copy `DATABASE_URL`.
2. Create `.env.local`:

```env
DATABASE_URL=postgresql://user:pass@host/neondb?sslmode=require
```

### Step 3 — App code (current status)

The app still writes history to **`data/bms-alpha-db.json`**. After `DATABASE_URL` exists, the next development step is:

- Add a `scans` table in Postgres.
- Change `src/lib/db/store.ts` to use SQL instead of JSON.

Until then, **production history on Vercel will not persist** across deploys. Local history on your PC still works.

### Other free databases (alternatives)

| Provider | Via |
|----------|-----|
| **Supabase** | Vercel Storage or supabase.com |
| **Turso** | libSQL / edge SQLite |
| **MongoDB Atlas** | Free M0 cluster |

**Neon + Vercel** is the easiest path for this stack.

---

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Optional Rust (local):**

```bash
cd services/bms-scanner
cargo run
```

```env
# .env.local
RUST_SCANNER_URL=http://127.0.0.1:8787
```

**Optional ZAP (local Docker):**

```bash
docker compose -f docker-compose.zap.yml up -d
ZAP_BASE_URL=http://127.0.0.1:8080
```

---

## Push code to GitHub

Remote (if not set):

```bash
git remote add origin https://github.com/Bilal1234567890/shieldscan.git
git branch -M main
git push -u origin main
```

You must be logged into GitHub as **Bilal1234567890** (not another account). Use `gh auth login` or fix credentials in Windows Credential Manager if push returns **403**.

---

## Folder / zip uploads

- Large folders can crash the browser tab; prefer **`.zip`** or small project folders.
- Chrome/Edge **Choose folder** uses a safer picker (max **80** source files).

---

## Project layout

```
shieldscan/
├── src/app/              # Pages + API routes (main backend)
├── src/lib/scanners/     # Scan engines
├── src/lib/db/           # History store (JSON today → Postgres next)
├── services/bms-scanner/ # Optional Rust API
├── public/               # Images, static assets
├── DEPLOY.md             # Deploy checklist
└── HOSTING-AND-DATABASE.md  # Extra hosting notes
```

---

## Production checklist

1. [x] Deploy Next.js to **Vercel** (frontend + API).
2. [ ] Push code to **GitHub** and connect repo in Vercel.
3. [ ] Create **Neon** database → set `DATABASE_URL`.
4. [ ] (Optional) Deploy **Rust** on Fly/Render → set `RUST_SCANNER_URL`.
5. [ ] (Optional) `OPENAI_API_KEY`, `GITHUB_TOKEN`.
6. [ ] Turn off or adjust **Vercel Deployment Protection** if the public site should be open without Vercel login.

---

## License & responsible use

Use only on systems you own or have **written permission** to test. Upload scanning and URL probes can be sensitive — follow your organization’s security policy.

---

*Built for BMS Alpha Tech Hub — Shield Scan · THE WEB DEVELOPER*
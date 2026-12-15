# Where to host the backend & how to get a database

## What counts as the “backend” in this project?

You do **not** need a separate Express or Rust server for the app to work.

| Part | What it is | Where to host |
|------|------------|---------------|
| **Main backend** | Next.js **API routes** (`/api/scan/*`, `/api/history`, etc.) | **Same host as the website** |
| **Frontend** | Next.js pages (`/`, `/history`, `/architecture`) | **Same host as the website** |
| **Rust scanner** (optional) | `services/bms-scanner` | Railway, Fly.io, VPS, or any server with `cargo run` |
| **OWASP ZAP** (optional) | Docker container | Railway, VPS, or Docker host |

**Recommended:** [Vercel](https://vercel.com) — one project deploys **frontend + backend** together.

Alternatives: **Railway**, **Render**, **Netlify** (with Next adapter), or a **VPS** (DigitalOcean, Hetzner) running `npm run build && npm start`.

---

## Common “issues” in production

### 1. Hydration warning (`data-smart-converter-loaded` on `<body>`)

- Caused by a **browser extension**, not your code.
- Fix: ignore after `suppressHydrationWarning`, or test in Incognito with extensions off.

### 2. Scan history disappears after deploy

- Today history uses **`data/bms-alpha-db.json` on disk**.
- On **Vercel**, disk is **temporary** — files are lost on each deploy/restart.
- **Fix:** use a real database (steps below). Until then, history only works reliably **on your PC** (`npm run dev`).

### 3. Folder upload “closes” the browser

- Usually a **tab crash** from selecting a huge folder.
- Use **Upload .zip** or a **small project folder** in Chrome/Edge.

### 4. `middleware` deprecated warning in build

- Informational for Next.js 16. App still runs. Migration to `proxy` can be done later.

---

## How to get a database (recommended: Neon Postgres on Vercel)

Best fit for scan history, visitor IDs, IP/location metadata, exports.

### Step A — Create the database (free tier)

1. Push your code to **GitHub** (see `DEPLOY.md`).
2. Open [vercel.com](https://vercel.com) → your **Shield Scan** project.
3. **Storage** tab → **Create Database** → choose **Neon Postgres** (or **Supabase** if you prefer).
4. Name it e.g. `bms-shield-db` → **Create**.
5. Vercel adds **`DATABASE_URL`** (or `POSTGRES_URL`) to your project **automatically**.

### Step B — Copy connection string for local dev

1. Vercel → Project → **Settings** → **Environment Variables**.
2. Copy `DATABASE_URL`.
3. In your project folder, create `.env.local`:

```env
DATABASE_URL=postgresql://....neon.tech/neondb?sslmode=require
```

(Never commit `.env.local` — it is already in `.gitignore`.)

### Step C — Wire the app to Postgres

The codebase still saves to JSON until Postgres is wired. After you have `DATABASE_URL`, ask to **“connect Neon for scan history”** and we will:

- Add a `scans` table (visitor id, IP, location, findings JSON, timestamps).
- Save/list history through SQL instead of `data/bms-alpha-db.json`.

### Other database options

| Provider | Good for | Free tier |
|----------|----------|-----------|
| **Neon** (via Vercel) | Postgres, SQL history | Yes |
| **Supabase** (via Vercel) | Postgres + dashboard UI | Yes |
| **Turso** | SQLite at the edge | Yes |
| **MongoDB Atlas** | JSON documents | Yes |

For this app, **Neon Postgres** is the simplest with Vercel.

---

## Full production layout (diagram)

```
[ User browser ]
       │
       ▼
[ Vercel — Next.js ]
   ├── Pages (UI, 3D map)
   └── API routes (backend scanners)
       │
       ├──► [ Neon Postgres ]  ← scan history (after you connect DATABASE_URL)
       ├──► [ OpenAI ]           ← optional AI (OPENAI_API_KEY)
       ├──► [ GitHub API ]      ← optional (GITHUB_TOKEN)
       └──► [ Rust URL ]       ← optional external worker
```

---

## Quick checklist

1. **Host app:** Vercel + GitHub repo.
2. **Get database:** Vercel Storage → Neon → `DATABASE_URL`.
3. **Env vars:** `DATABASE_URL`, optional `OPENAI_API_KEY`, `GITHUB_TOKEN`.
4. **Migrate app** from JSON file to Postgres (next coding step).
5. **Optional Rust:** deploy `services/bms-scanner`, set `RUST_SCANNER_URL`.

---

## Need help?

Reply with:

- The **exact error text** or screenshot (“this issue”), and
- Whether you already created **Vercel** + **Neon**,

and we can connect the database in code for you.
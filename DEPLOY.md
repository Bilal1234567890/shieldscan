# Deploy BMS Alpha Shield Scan (GitHub + production)

## Why folder upload crashed the browser

Choosing a **large folder** with the old HTML folder input loads **every file at once** into memory. That can freeze or **kill the tab** (looks like the browser “closed”). The app now:

- Prefer **Chrome/Edge “Choose folder”** (File System Access API) with a **80-file cap**
- Recommends **.zip** for full repositories

Use **Chrome or Edge**, or zip your project before upload.

---

## 1. Push to GitHub

Run these in **PowerShell** from the project folder only:

```powershell
cd "C:\Users\THE WEB DEVELOPEER\Projects\shieldscan"
git init
git add .
git commit -m "Initial BMS Alpha Shield Scan release"
gh auth login
gh repo create bms-alpha-shield-scan --private --source=. --remote=origin --push
```

If the repo already exists on GitHub:

```powershell
git remote add origin https://github.com/YOUR_USERNAME/bms-alpha-shield-scan.git
git branch -M main
git push -u origin main
```

---

## 2. Production on Vercel (recommended for Next.js)

1. Sign in at [https://vercel.com](https://vercel.com) with GitHub.
2. **Add New Project** → import `bms-alpha-shield-scan`.
3. Framework: **Next.js** (auto-detected).
4. **Environment variables** (optional):

   | Name | Purpose |
   |------|---------|
   | `OPENAI_API_KEY` | AI findings |
   | `GITHUB_TOKEN` | GitHub tab |
   | `GITHUB_WEBHOOK_SECRET` | Webhooks |
   | `RUST_SCANNER_URL` | External Rust worker URL |
   | `ZAP_BASE_URL` | External ZAP instance |

5. Deploy.

**Important:** Vercel serverless disks are **ephemeral**. Scan history in `data/bms-alpha-db.json` **resets on deploy** unless you add **Vercel Blob**, **Postgres**, or similar. For production history, plan a database migration next.

**Rust worker / ZAP:** Host separately (Railway, Fly.io, VPS, Docker) and point env URLs to them.

---

## 3. Custom domain

In Vercel → Project → **Domains**, add your domain and follow DNS instructions.

---

## 4. Where to host the “backend”

Your app is **full-stack Next.js**:

| Part | What it is | Where to host |
|------|------------|---------------|
| **Frontend + main backend** | Pages + `/api/*` routes | **Vercel** (best fit), or Netlify / self-hosted Node |
| **Rust scanner** (optional) | `services/bms-scanner` | **Railway**, **Fly.io**, or a VPS with `cargo run` |
| **OWASP ZAP** (optional) | Docker container | Railway, Fly.io, or any VPS with Docker |

You do **not** need a separate Express server unless you want one. Vercel runs each `/api/scan/...` call as a serverless function.

---

## 5. How to get a database (scan history in production)

Local dev uses `data/bms-alpha-db.json`. **That file does not persist on Vercel.**

### Recommended: **Neon Postgres** (free tier, works great with Vercel)

1. Vercel dashboard → your project → **Storage** → **Create Database** → **Neon** (or go to [neon.tech](https://neon.tech)).
2. Copy the connection string → `DATABASE_URL`.
3. In Vercel **Environment Variables**, add `DATABASE_URL`.
4. Redeploy.

Alternatives (all work):

- **Supabase** — Postgres + dashboard at [supabase.com](https://supabase.com) → connection string as `DATABASE_URL`.
- **Vercel Postgres** — integrated in Vercel Storage tab.
- **Turso** (SQLite at the edge) — good for read-heavy, smaller projects.

After you have `DATABASE_URL`, the next step is wiring `src/lib/db/store.ts` to Postgres instead of JSON (tell us when you're ready and we can add Prisma or Drizzle).

---

## 6. After deploy

- Open the live URL in **Chrome/Edge**.
- Test **Upload .zip** first for large codebases.
- Open **3D map** (`/architecture`) to verify the interactive diagram.
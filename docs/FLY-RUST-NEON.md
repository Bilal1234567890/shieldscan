# Host Rust backend on Fly.io (free tier) + Neon database

## What runs where

| Service | Host | Cost |
|---------|------|------|
| **Next.js UI + main API** (`/api/*`) | [Vercel](https://vercel.com) — [shieldscan-ashen.vercel.app](https://shieldscan-ashen.vercel.app) | Hobby (free) |
| **Rust scanner** (`services/bms-scanner`) | [Fly.io](https://fly.io) | Free allowance / pay-as-you-go |
| **Scan history (Postgres)** | [Neon](https://neon.tech) via Vercel Storage | Free tier |

The Rust app is **optional**. Vercel works without it. When `RUST_SCANNER_URL` is set, code scans also call the Rust engine.

---

## Part A — Neon database (history on production)

1. Open [vercel.com](https://vercel.com) → project **shieldscan**.
2. **Storage** → **Create Database** → **Neon** → create (e.g. `shieldscan-db`).
3. Vercel adds **`DATABASE_URL`** to the project.
4. **Redeploy** Vercel (Deployments → … → Redeploy).

The app **auto-creates** the `scans` table on first save when `DATABASE_URL` is set.

**Local dev:** copy `DATABASE_URL` into `.env.local` (never commit it).

Without `DATABASE_URL`, history falls back to `data/bms-alpha-db.json` (fine for local only).

---

## Part B — Rust backend on Fly.io

### 1. Install Fly CLI

**Windows (PowerShell):**

```powershell
iwr https://fly.io/install.ps1 -useb | iex
```

(If you run that from **cmd** or another shell, use: `powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"`.  
Do **not** type `-useb parsing` — that was a typo; the flag is **`-useb`** only, short for `-UseBasicParsing`.)

Close and reopen the terminal, then:

```powershell
fly version
fly auth login
```

### 2. Deploy from the Rust folder

```powershell
cd "C:\Users\THE WEB DEVELOPEER\Projects\shieldscan\services\bms-scanner"
fly launch --no-deploy
```

When prompted:

- Use existing `fly.toml` — **yes**
- App name — accept `bms-shieldscan-rust` or pick another unique name (update `fly.toml` if you change it)
- Region — pick closest (e.g. `iad` for US East)
- Postgres — **no** (you use Neon on Vercel)
- Deploy now — **no** (first build can take a few minutes)

### 3. Build and release

```powershell
fly deploy
# If Depot is slow or fails, build with local Docker instead:
# fly deploy --depot=false
```

Wait until you see `Visit your app at https://bms-shieldscan-rust.fly.dev` (your URL may differ).

### 4. Test the Rust API

```powershell
curl https://YOUR-APP.fly.dev/health
curl -X POST https://YOUR-APP.fly.dev/scan/code -H "Content-Type: application/json" -d "{\"code\":\"eval(1)\"}"
```

You should get JSON with findings.

### 5. Connect Vercel to Fly

1. Vercel → **shieldscan** → **Settings** → **Environment Variables**
2. Add:

   | Name | Value |
   |------|--------|
   | `RUST_SCANNER_URL` | `https://YOUR-APP.fly.dev` (no trailing slash) |

3. Apply to **Production** (and Preview if you want).
4. **Redeploy** the Vercel project.

Run a **code scan** on the live site; notes may show the Rust engine if findings are merged.

### 6. Fly.io useful commands

```powershell
fly status          # machine state
fly logs            # live logs
fly deploy          # after code changes
fly scale count 0     # stop machines (save resources)
fly scale count 1     # start again
```

Free tier machines may **sleep** when idle; first request after sleep can be slow (cold start).

---

## Part C — Push updated code to GitHub

```powershell
cd "C:\Users\THE WEB DEVELOPEER\Projects\shieldscan"
git add .
git commit -m "Add Neon history storage and Fly.io Rust deployment"
git push origin main
```

Use GitHub account **Bilal1234567890** (fix credentials if you see `JAXMAN01` / 403).

---

## Environment variables checklist (Vercel)

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Neon Postgres (history) |
| `RUST_SCANNER_URL` | Fly.io Rust worker |
| `OPENAI_API_KEY` | Optional AI |
| `GITHUB_TOKEN` | Optional GitHub scans |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| History empty after Vercel deploy | Set `DATABASE_URL` and redeploy |
| Rust not used | Check `RUST_SCANNER_URL` and `curl .../health` |
| Fly build fails | Run `fly deploy` from `services/bms-scanner` only |
| CORS errors | Rust enables permissive CORS already |

---

*BMS Alpha Tech Hub Shield Scan · THE WEB DEVELOPER*
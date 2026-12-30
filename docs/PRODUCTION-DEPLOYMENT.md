# CivicPulse — Production Deployment & Operations Checklist (Vercel + Supabase + Blob)

## Architecture Overview
- **Hosting:** Vercel (`civicpulse`, auto-deploys from `MohamedWael11/CivicPulse` branch `main`)
- **Production URL:** `https://civicpulse-orcin.vercel.app`
- **Build Command:** `node scripts/vercel-build.mjs` (configured via `vercel.json`)
  - Auto-selects `prisma/schema.postgresql.prisma` when `DATABASE_URL` starts with `postgres://` or `postgresql://`
  - Auto-selects `prisma/schema.prisma` (SQLite) for local zero-dependency development
  - **Never** runs destructive database migrations/resets automatically during builds
- **Persistent Image Storage:** **Vercel Blob** (`civicpulse-uploads` store, `store_E1P5HsTKjvd15Nc9`, active and connected via `BLOB_READ_WRITE_TOKEN`)
  - Magic-byte verified (PNG/JPEG/WEBP/GIF), 5 MB limit, UUID filenames
  - Fails loudly on Vercel if `BLOB_READ_WRITE_TOKEN` is missing (never silently writes to ephemeral `/tmp` or `public/uploads/`)
- **AI Intelligence Layer:** Uses `GEMINI_API_KEY` when configured; transparently falls back to deterministic `local-heuristic` engine

## Environment Variables Matrix

| Variable | Required in Prod | Purpose |
|---|---|---|
| `DATABASE_URL` | **Yes** | Supabase / PostgreSQL pooled connection string (port 6543, `?pgbouncer=true&connection_limit=1`) |
| `DIRECT_URL` | Optional | Direct PostgreSQL URL (port 5432) for running schema migrations |
| `BLOB_READ_WRITE_TOKEN` | **Yes** | Auto-injected by Vercel Blob store `civicpulse-uploads` |
| `COOKIE_SECURE` | Recommended | `true` on HTTPS production (auto-enabled on Vercel) |
| `SESSION_TTL_DAYS` | Optional | Session lifetime in days (default `7`) |
| `UPLOAD_MAX_BYTES` | Optional | Max image upload size in bytes (default `5242880`) |
| `GEMINI_API_KEY` | Optional | External Gemini API key; omits cleanly to local fallback |
| `SEED_ADMIN_PASSWORD` | Optional | Custom password for `admin@civicpulse.org` during seeding |
| `SEED_STAFF_PASSWORD` | Optional | Custom password for seeded staff accounts |
| `SEED_CITIZEN_PASSWORD` | Optional | Custom password for seeded citizen accounts |
| `NEXT_PUBLIC_APP_URL` | Recommended | Public base URL (`https://civicpulse-orcin.vercel.app`) |
| `NEXT_PUBLIC_DEFAULT_LAT` | Optional | Default map latitude (`40.7128`) |
| `NEXT_PUBLIC_DEFAULT_LNG` | Optional | Default map longitude (`-74.0060`) |

## One-Time Supabase PostgreSQL Connection Steps
1. Open the Vercel project **civicpulse** → **Storage** (or **Integrations**) → **Supabase** → **Connect / Create Database**.
2. Confirm Vercel sets `DATABASE_URL` (PostgreSQL connection string) on `Production` and `Preview`.
3. From your terminal (or CI), run the controlled schema sync and idempotent seed once:
   ```bash
   set DATABASE_URL=postgresql://...your-direct-or-pooled-url...
   npx prisma db push --schema=prisma/schema.postgresql.prisma
   npx tsx prisma/seed.ts
   ```
4. Trigger a redeploy on Vercel so `scripts/vercel-build.mjs` generates the **PostgreSQL** Prisma client.
5. Verify `/api/health` returns:
   - `"status": "ok"`
   - `"database": "connected"`
   - `"dbProvider": "postgresql"`
   - `"persistentDatabase": true`
   - `"storage": "vercel-blob"`

## Release Checklist for Future Updates
- [ ] Run `npm run typecheck`
- [ ] Run `npm run test:unit`
- [ ] Run `npm run build`
- [ ] Verify no secrets or `.env` files are staged (`git status`)
- [ ] Push to `main` and wait for Vercel `READY`
- [ ] Probe `/api/health` and key routes on `https://civicpulse-orcin.vercel.app`

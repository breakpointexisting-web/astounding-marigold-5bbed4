# MIGRATION GUIDE — SQLite → PostgreSQL (Supabase) + Vercel Deployment

## Overview
This guide walks you through migrating the application from SQLite to Supabase PostgreSQL and deploying to Vercel.

## Current State
- **Database**: SQLite (`db/custom.db`)
- **ORM**: Prisma 6.11
- **Records**: 66 total (11 tables)
- **App**: Next.js 16, fully functional

---

## Step 1: Create Supabase Project
1. Go to https://supabase.com
2. Click "New Project"
3. Choose a name (e.g., "ahmed-red-cars")
4. Set a strong database password (SAVE IT!)
5. Choose a region close to your users
6. Wait for the project to be ready (~2 min)

## Step 2: Get Connection Strings
1. Dashboard → Settings → Database
2. Under "Connection string":
   - **URI** (pooler, port 6543) → This is your `DATABASE_URL`
   - **Direct connection** (port 5432) → This is your `DIRECT_URL`
3. Replace `[YOUR-PASSWORD]` with your database password

## Step 3: Export SQLite Data (while still on SQLite)
```bash
# Make sure .env still points to SQLite
bun run scripts/export-sqlite-data.ts
```
This creates JSON files in `db/export/` with all your data.

## Step 4: Switch to PostgreSQL
1. Update `.env`:
```env
DATABASE_URL="postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres"
DIRECT_URL="postgresql://postgres.[REF]:[PASSWORD]@aws-0-[REGION].supabase.com:5432/postgres"
NEXTAUTH_SECRET="your-random-secret-here"
NEXTAUTH_URL="http://localhost:3000"
```

2. Create tables on Supabase:
```bash
bun run db:push
```

3. Import data:
```bash
bun run scripts/import-postgres-data.ts
```

4. Verify data:
```bash
# Check Supabase Dashboard → Table Editor
# You should see all 11 tables with correct record counts
```

## Step 5: Test Locally with PostgreSQL
```bash
bun run dev
```
- Login with admin@atlasdrive.ma / atlas2026
- Navigate all modules
- Create a test reservation
- Generate a contract PDF
- Check the audit log

## Step 6: Deploy to Vercel
1. Push your code to GitHub
2. Go to https://vercel.com → "New Project"
3. Import your GitHub repository
4. Add Environment Variables:
   - `DATABASE_URL` → Supabase pooler URL (port 6543)
   - `DIRECT_URL` → Supabase direct URL (port 5432)
   - `NEXTAUTH_SECRET` → Random secure string
   - `NEXTAUTH_URL` → Your Vercel domain
5. Deploy!

## Step 7: Post-Deployment
1. Run seed scripts on Vercel (if needed):
   - Use Vercel CLI: `vercel env pull && bun run scripts/seed.ts`
   - Or use Supabase SQL Editor to run seeds manually

---

## Environment Variables Summary

| Variable | Where | Purpose |
|----------|-------|---------|
| `DATABASE_URL` | Vercel + .env | PostgreSQL pooler (queries) |
| `DIRECT_URL` | Vercel + .env | PostgreSQL direct (migrations) |
| `NEXTAUTH_SECRET` | Vercel + .env | Session token signing |
| `NEXTAUTH_URL` | Vercel | Your production URL |

## Files Modified for Migration
1. `prisma/schema.prisma` — provider: sqlite → postgresql + directUrl
2. `src/lib/db.ts` — Optimized logging for production
3. `next.config.ts` — Added serverExternalPackages for pdfkit
4. `vercel.json` — Build configuration for Vercel
5. `.env.example` — Template with all required variables

## Migration Scripts
- `scripts/export-sqlite-data.ts` — Exports SQLite → JSON
- `scripts/import-postgres-data.ts` — Imports JSON → PostgreSQL
- `scripts/migrate-to-postgres.ts` — Overview/instructions

## Important Notes
- SQLite database is NEVER deleted during migration
- All data is preserved (66 records across 11 tables)
- No application code changes needed (Prisma handles abstraction)
- The app remains portable — you can switch PostgreSQL providers later
- No Supabase-specific features are used (standard PostgreSQL only)

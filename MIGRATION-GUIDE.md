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
1. Dashboard Supabase → **Connect** (ou **Settings → Database** selon la version du tableau de bord).
2. Copiez les URI **exactes** proposées par Supabase, sans reconstruire le nom d'hôte à la main :
   - **Transaction pooler** (port `6543`) → `DATABASE_URL` pour les requêtes de l'application hébergée sur Vercel.
   - **Direct connection** (port `5432`) → `DIRECT_URL` pour Prisma `db push` / migrations.
3. Le pooler actuel utilise normalement un hôte de la forme
   `aws-0-[REGION].pooler.supabase.com` et l'utilisateur
   `postgres.[PROJECT_REF]`. Ne remplacez pas cet hôte par
   `db.[PROJECT_REF].supabase.co:6543` : cette combinaison n'est pas valide.
4. Si le mot de passe contient `@`, `:`, `/`, `?`, `#`, `%` ou un espace,
   encodez-le dans l'URL avant de l'enregistrer. Après une rotation du mot de
   passe Supabase, remplacez les deux URI dans chaque projet Vercel qui utilise
   la base puis redéployez-les.

## Step 3: Export SQLite Data (while still on SQLite)
```bash
# Make sure .env still points to SQLite
bun run scripts/export-sqlite-data.ts
```
This creates JSON files in `db/export/` with all your data.

## Step 4: Switch to PostgreSQL
1. Update `.env` (préférez toujours les URI copiées depuis Supabase) :
```env
# Transaction pooler — production / Vercel
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[URL_ENCODED_PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require"
# Direct connection — migrations Prisma
DIRECT_URL="postgresql://postgres:[URL_ENCODED_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres?sslmode=require"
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
4. Add Environment Variables (Production, et Preview si vous utilisez des previews) :
   - `DATABASE_URL` → URI **Transaction pooler** Supabase (port 6543)
   - `DIRECT_URL` → URI Supabase **Direct connection** (port 5432)
   - `NEXTAUTH_SECRET` → secret aléatoire long et stable
   - `NEXTAUTH_URL` → domaine Vercel de l'application de gestion
5. Déployez. Une modification des variables Vercel ne change pas les fonctions
   déjà déployées : déclenchez toujours un nouveau déploiement.

### Incident de connexion après une modification Supabase

Si le formulaire de connexion répond « service temporairement indisponible » :

1. Dans **Supabase → Connect**, recopiez l'URI **Transaction pooler** en entier.
2. Dans le projet Vercel de **gestion** (`astounding-marigold-5bbed4`), remplacez
   `DATABASE_URL` par cette URI pour l'environnement Production. Mettez aussi à
   jour `DIRECT_URL` si le mot de passe a été changé.
3. Vérifiez que `NEXTAUTH_SECRET` est présent et ne le changez pas sans raison :
   le changer invalide les sessions existantes, mais n'empêche pas une nouvelle
   connexion.
4. Redéployez le projet de gestion, puis refaites un essai. Le projet Vercel du
   site public possède ses **propres** variables : une connexion réussie du site
   public ne corrige pas automatiquement celles de la gestion.

Ne collez jamais ces URI (ni leur mot de passe) dans GitHub ou dans le code.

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

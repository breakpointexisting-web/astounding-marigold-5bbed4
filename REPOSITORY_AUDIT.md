# Repository Audit — `oldtechnologic-code/astounding-marigold-5bbed4`

- **Audit Date**: 2026-12-05
- **Branch**: `arena/a26dea72-astounding-marigold-5bbed4`
- **Total Files Inspected**: 678 working-tree files (890 including `.git`)
- **Initial Working-Tree Size (excl. `.git`)**: 102 MB (`.git`: 74 MB)

## Projects Discovered

1. **Root Project — AHMED RED CARS Admin / Cockpit (`./package.json`)**
   - Stack: Next.js 16, React 19, TypeScript 5, Tailwind CSS v4, Prisma 6, Vitest 5, ESLint 9.
   - Entry points: `src/app/page.tsx`, `src/app/cockpit/page.tsx`, `src/app/demo/page.tsx`, `src/app/login/page.tsx`, `src/app/api/**`.
   - Lockfiles: `package-lock.json` (576 KB) and `bun.lock` (352 KB) — both preserved.
2. **Subproject — AHMED RED CARS Public Website (`./site-public/package.json`)**
   - Stack: Next.js 15.5, React 19.1, TypeScript 5.8, Tailwind CSS v4, `pg`, Playwright E2E.
   - Independent configuration (`site-public/next.config.mjs`, `tsconfig.json`, `package-lock.json`, `vercel.json`, `.env.example`).

## Initial Storage Breakdown

| Path | Size | Classification |
| --- | --- | --- |
| `scripts/*.pdf` (16 files) | 37 MB | D — Safe to remove (generated test contract PDFs, 0 code references) |
| `scripts/*.png` (72 files) | 20 MB | D — Safe to remove (ad-hoc UI screenshots, 0 code references) |
| `captures/` | 34 MB | C — Redundant (historical screenshots, 20+ exact SHA-256 duplicates) → Quarantine |
| `src/` | 3.9 MB | A — Essential |
| `site-public/` | 2.9 MB | A — Essential |
| `docs/` | 2.2 MB | B — Useful |
| `public/` | 2.0 MB | A — Essential |
| `tests/`, `prisma/` | 432 KB | A — Essential |
| `.write-test.txt`, `shot0.mjs`, `shotdemo.mjs` | 1.6 KB | D — Safe to remove |
| `site-public-*.patch` (2 files) | 2.4 KB | C — Redundant → Quarantine |

## Duplicates Identified

Over 20 exact SHA-256 duplicate PNG files were detected across `captures/typo-lot1/`, `captures/refonte-v2/`, `captures/design-refresh/`, and `scripts/` (e.g., `scripts/login-page.png` = `scripts/preview-login.png`, `scripts/contract-reflowed-final.png` = `scripts/contract-verify-visual.png`).

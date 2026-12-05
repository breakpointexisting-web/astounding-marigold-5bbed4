# Cleanup Plan — Approved Tier 2 Scope

## Safety Preconditions
1. Full independent backup created outside the repository at `/tmp/ahmed-red-cars-backup-2026-12-05/` (preserving hidden files, untracked files, and `.git` history).
2. Zero modifications to `site-public/`, `src/`, `public/`, `prisma/`, `tests/`, `.stitch/`, operational scripts, `package.json`, `package-lock.json`, or `bun.lock`.
3. Zero Git commits, pushes, deployments, or permanent deletion of quarantined files.

## Approved Actions

### Tier 1 — Direct Removal (91 files, ~57 MB)
- `.write-test.txt` (0 B)
- `shot0.mjs` (553 B)
- `shotdemo.mjs` (1,075 B)
- 16 generated PDF files directly inside `scripts/` (`find scripts -maxdepth 1 -name '*.pdf'`)
- 72 PNG screenshots directly inside `scripts/` (`find scripts -maxdepth 1 -name '*.png'`)

### Tier 2 — External Quarantine Move (34 MB)
Move to `/tmp/ahmed-red-cars-quarantine-2026-12-05/` preserving directory structure:
- `captures/` (entire directory, 34 MB)
- `site-public-reference-unique.patch` (875 B)
- `site-public-retrait-auto-envoi.patch` (1,554 B)

### Deferred to Future Operation (Untouched)
- 12 zero-reference dependencies in root `package.json` (`@mdxeditor/editor`, `react-syntax-highlighter`, `z-ai-web-dev-sdk`, `cmdk`, `input-otp`, `embla-carousel-react`, `react-resizable-panels`, `zustand`, `next-intl`, `@dnd-kit/core`, `@reactuses/core`, `react-markdown`)
- Dual lockfile standardization (`package-lock.json` vs `bun.lock`)

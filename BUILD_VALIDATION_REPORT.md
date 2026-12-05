# Production Build Validation Report

- **Date**: 2026-12-05
- **Runtime**: Node.js `v22.22.3`, npm `10.9.8`

## Build Pipeline Analysis

- **Root build script (`package.json`)**:
  ```bash
  prisma generate && next build && cp -r .next/static .next/standalone/.next/ && cp -r public .next/standalone/
  ```
- **Next.js configuration (`next.config.ts`)**:
  - `output: "standalone"`
  - `typescript: { ignoreBuildErrors: true }`
  - `serverExternalPackages: ["pdfkit", "@prisma/client", "sharp"]`
  - `outputFileTracingIncludes: { "/api/sinistres/**": ["./public/fonts/**"] }`
- **Prisma configuration (`prisma/schema.prisma` & `prisma.config.ts`)**:
  - Generator: `prisma-client-js`
  - Datasource: `postgresql` (`DATABASE_URL`, `DIRECT_URL`)
  - `prisma.config.ts` supports `LOCAL_PG_ADAPTER=1` for local JS/WASM engine fallback.

## Why `prisma generate && next build` Could Not Complete in Sandbox

1. **Network Egress Restriction**: `prisma generate` attempts to download the native `schema-engine` binary from `https://binaries.prisma.sh/all_commits/c2990dca591cba766e3b7ef5d9e8a84796e47ab7/debian-openssl-3.0.x/schema-engine.gz.sha256`. The sandbox allowlist blocks `binaries.prisma.sh`, causing `postinstall` and `prisma generate` to fail.
2. **Consequence**: `node_modules/.prisma/client` is not generated, which causes `tsc --noEmit` to report missing `@prisma/client` model exports (e.g., `Vehicle`, `Invoice`, `Prisma.PrismaClientKnownRequestError`).

## External Requirements to Reproduce Full Production Build

To run a full production build cleanly (locally or in CI/Vercel/Netlify):
1. Outbound HTTPS access to `binaries.prisma.sh` (or pre-installed Prisma engine binaries referenced via `PRISMA_QUERY_ENGINE_LIBRARY` / `PRISMA_SCHEMA_ENGINE_BINARY`).
2. Node.js 20+ / 22+ with `npm ci` (or `bun install`).
3. Environment variables for runtime/migrations: `DATABASE_URL`, `DIRECT_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` (see `.env.example`).
4. For `site-public/`: independent `cd site-public && npm ci && npm run build` (uses `pg` directly, no Prisma engine download required).

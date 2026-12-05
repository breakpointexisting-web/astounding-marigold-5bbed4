# Dependency Pruning Report

- **Tool Used**: `npm uninstall --legacy-peer-deps` (automatically updated `package.json` and `package-lock.json`; `bun.lock` preserved untouched).
- **Packages Removed (12 direct, 292 total transitive)**:
  1. `@mdxeditor/editor`
  2. `react-syntax-highlighter`
  3. `z-ai-web-dev-sdk`
  4. `cmdk`
  5. `input-otp`
  6. `embla-carousel-react`
  7. `react-resizable-panels`
  8. `zustand`
  9. `next-intl`
  10. `@dnd-kit/core`
  11. `@reactuses/core`
  12. `react-markdown`

## Post-Pruning Impact
- **Audited packages**: 911 → **619** (-292 packages)
- **npm audit vulnerabilities**: 24 → **19** (-5 vulnerabilities)
- **Root test suite (`npm test`)**: **509/509 passed** (0 broken imports, 0 regressions)
- **Public website (`site-public/`)**: **100% untouched** (`npm ci`, `typecheck`, `build` all pass)

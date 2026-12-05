# Test Failure Analysis (11 Pre-Existing Failures Across 4 Files)

- **Test Runner**: Vitest 5.0.2 (`npm test` / `vitest run`)
- **Result**: 22 passed / 4 failed (498/509 tests passed)
- **Cleanup Regressions**: **0** (all 11 failures existed identically before Tier 2 cleanup)

## Summary Table

| Priority | Test File | Failing Tests | Root Cause Category | Recommended Fix (Not Implemented) |
| --- | --- | --- | --- | --- |
| P2 (Low) | `tests/cockpit-v2.test.ts` | 1 | Stale CSS token assertion (`--ck-brand-600: #8E1B2B`) | Update regex to match current brand token in `src/app/tokens.css` / `rebirth-dashboard.css`. |
| P2 (Low) | `tests/color-system.test.ts` | 5 | Stale "Premium Clarity" palette & class assertions (`shadow-hairline`, `tone-success` vs `tone-available`) | Align test expectations with current semantic color tokens (`docs/redesign/color-rules.md`). |
| P2 (Low) | `tests/dashboard-surface-identities.test.ts` | 2 | Legacy CSS selectors (`.dispatch-action-panel`, `[data-kpi=revenue]`) removed in dashboard rebirth | Update selectors to match Round 4 classes (`r4-open-section`, `r4-elevated-panel`) or retire legacy surface test. |
| P2 (Low) | `tests/mobile-design-system.test.ts` | 3 | Strict static scan found `sm:text-2xl`, 8 arbitrary spacing classes (`pt-[5px]`, etc.), and updated `--text-faint` hex | Either replace the 9 arbitrary Tailwind classes with scale tokens or update the allowlist & token hex assertion. |

## Detailed Failure Breakdown

1. **`tests/cockpit-v2.test.ts`** (1 failure):
   - *Test*: `déclare la marque bordeaux #8E1B2B, les durées 120/180/250 ms et le coupe-circuit prefers-reduced-motion`
   - *Error*: Expected CSS to match `/--ck-brand-600:\s*#8E1B2B/i`.
   - *Cause*: Pre-existing token refactor in `src/app/tokens.css`.
2. **`tests/color-system.test.ts`** (5 failures):
   - *Tests*: `reflète la palette Premium Clarity réellement utilisée`, `garde un contraste AA sur les paires texte / surface claires`, `déclare les huit rôles d'information et leurs tokens clair / sombre`, `conserve la hiérarchie des surfaces et des états` (missing `shadow-hairline`), `garde le sens des statuts et des couleurs de la flotte` (`expected 'tone-available' to be 'tone-success'`).
   - *Cause*: Pre-existing design-system evolution from "Premium Clarity" to "Plein Jour" / Round 4.
3. **`tests/dashboard-surface-identities.test.ts`** (2 failures):
   - *Tests*: `keeps the requested operational and finance roles in both light editions` (missing `.dispatch-action-panel`), `maps KPI surfaces and invoice figures using existing semantic data` (missing `[data-kpi=revenue]`).
   - *Cause*: Pre-existing CSS refactor of dashboard surfaces.
4. **`tests/mobile-design-system.test.ts`** (3 failures):
   - *Tests*: `ramène TOUT utilitaire de taille employé dans l'application sur un pas` (`[ 'sm:text-2xl' ]`), `ramène chaque utilitaire d'espacement sur un pas du barème` (`[ 'pt-[5px] → 5px', ...(7) ]`), `applique ces valeurs AA dans les tokens clair/sombre et le bloc mobile` (expected `--text-faint: #656E7C;`).
   - *Cause*: Pre-existing drift between static CSS/Tailwind regex checks and current UI components.

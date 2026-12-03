# AHMED RED CARS — Brand & Asset Specification

## Brand context

AHMED RED CARS is an automotive rental operations dashboard. Preserve the existing product identity and the established cockpit UI; this spec records real assets and the current visual direction rather than introducing a new logo or theme.

## Verified assets

| Asset | Project path | Use / notes |
|---|---|---|
| Agency logo | `public/logo-agence.png` | Existing 256×256 burgundy tile with white “AR” mark. Use the actual asset; do not recreate it as text or a CSS/SVG approximation. |
| App icon | `public/icon.png` | Existing app/PWA icon. |
| Cockpit masthead mark | `src/components/cockpit/dispatch-navigation.tsx` | Existing inline brand glyph and AHMED RED CARS wordmark used by the live interface; preserve it. |
| Vehicle hero image | `public/studio/tucson.webp` | Existing 856×385 Hyundai Tucson hero image used in the cockpit. Keep it as product imagery; it is not a logo. |
| UI reference | `/cockpit` | Live application route is the source of truth for current content, responsive behavior, and localization. Browser QA screenshot was captured during this task, but is not checked in because it contains operational names and financial details. Use a data-scrubbed capture if a portable screenshot is needed. |

Image search was not used to replace or supplement the supplied project assets; no external image result was verified as an official AHMED RED CARS asset.

## Existing visual tokens

| Role | Value |
|---|---|
| Graphite navigation (Signature/Vivid light only) | `#171B19` |
| Raised navigation inset | `#202622` |
| Navigation text | `#FFFFFF` |
| Navigation muted details | `#B7C0BA` |
| Navigation active/focus signal | `#B5D96A` |
| Workspace and dashboard card surface | `#FFFFFF` |
| Quiet inset / workspace neutral | `#F7F8FA` |
| Workspace divider | `#E8EAED` |
| Primary dashboard ink | `#101828` |
| Signature forest accent | `#0E3B2E` |
| Signature primary brand token | `#8E1B2B` |
| Semantic warning / information / success | `#B54708` / `#175CD3` / `#067647` |

The graphite and lime values are navigation-only. The dashboard remains pure white; forest and semantic tokens retain their existing operational meaning. Existing Vivid light accents and the dark theme are unchanged.

## Typography

Use the locally hosted faces already defined in `src/app/tokens.css`:

- Display: Archivo (`public/fonts/archivo/archivo-latin.woff2`)
- Interface/body: Inter (`public/fonts/inter/inter-latin.woff2`)
- Arabic/RTL: Plex Cockpit Arabic (`public/fonts/plex-arabic/`)
- Compact numeric labels: Plex Mono (`public/fonts/v2/ibm-plex-mono-latin-*.woff2`)
- Vivid Light keeps its existing Playfair Display heading treatment where already applied.

## Preservation notes

Keep the graphite navigation visually separate from the white workspace. Preserve real vehicle and agency imagery, existing route/data behavior, the header, dark-mode styling, semantic status colors, responsive/RTL behavior, and all existing actions. Do not derive or imply vehicle/financial status from the navigation lime accent.

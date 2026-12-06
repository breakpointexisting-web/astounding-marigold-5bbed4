# MASTER VISUAL UPGRADE — AHMED RED CARS COCKPIT

**Branch:** `arena/c4c86518-astounding-marigold-5bbed4`
**Base:** `f0273c50e200f07ae13d59e60a0f69ba89576778` (main)
**Scope:** visual layer only — no business logic, API, schema, route, filter, form or navigation change.
**Status:** implemented + verified (tests, typecheck, dev render, CSS compilation). Not committed, not pushed (per instruction).
**Revision 4:** weight hierarchy (four depth levels), readable chart furniture (quarter gridlines, graduated comparison track) and a **compact banner** (168 px instead of 208, vehicle kept). See §4 ter.

**Revision 3:** density + typography pass (the requested axis): a 4/8 spacing scale, a five-level type scale, tighter panel/row rhythm, unified micro-caps. See §4 bis.

**Revision:** v2 « pleine journée » — the first pass used an ivory canvas and a graphite + burgundy banner; on review the ivory background, the dark banner and the black/red combination were rejected. The layer now runs on cool neutrals (porcelain canvas, white panels, milled grey wells) and a **light** hero, with burgundy kept only as a signature accent (mark, active nav, CTA, KPI rail). See §3 and §4 for the revised values.

---

## 1. What was done

The Phase 4 cockpit organisation is untouched: same shell (header + rail), same section
order (`01 Exploitation & Parc` → `02 Mouvements & Performance` → `03 Planification &
Recouvrement`), same 4 telemetry KPI positions, same Actions / Fleet / Movements /
Financial / Planning / Collections panels, same DOM, same props, same callbacks.

The visual layer was rebuilt as a deliberate surface system instead of a stack of white
cards, delivered as **one final CSS layer** plus a single import:

| File | Change |
| --- | --- |
| `src/app/cockpit-elevation.css` | **new** — 2 745 lines, 376 rules, 64 `--vj-*` tokens (light + dark values) |
| `src/app/layout.tsx` | **+3 lines** — imports the new layer last (after `hero-showroom.css`), so it wins the cascade without touching legacy files |

No `.tsx` component was modified: the entire upgrade is material, hierarchy, typography
and interaction states. That is also why functional preservation is verifiable by
inspection (`git diff` = 1 CSS file + 1 import).

---

## 2. The problem, as measured in the cascade

Before touching anything, the compiled stylesheet was audited
(`/_next/static/chunks/src_app_*.css`, 560 kB) to see which layer actually wins for each
cockpit surface. Two findings drove the work:

1. **White dominance.** `--ds-canvas`, `--ds-surface`, `--cx-sheet-bg`, `--cx-metric-bg`
   were all `#FFFFFF`-based, and the dashboard itself painted on a white scrollport.
   Panels, KPI instruments, action rows and timeline rows were four variations of the same
   near-white sheet, separated only by 1 px hairlines and 4–9 % shadows.
2. **A real token bug in the KPI band.** `dispatch.css` sets
   `--ds-kpi-band-value: var(--dispatch-ink)` / `--ds-kpi-band-label: var(--dispatch-muted)`
   on `.dispatch-kpis` (light-theme inks), while `cards-dashboard.css` paints the same band
   with `background: var(--cx-mono-bg)` (graphite). Because the background comes from an
   unlayered rule and the `bg-ds-kpi-band-bg` utility lives in `@layer utilities`, the band
   rendered graphite-on-graphite text. The new layer sets the band's full token set
   explicitly (`--ds-kpi-band-value/label/sub/spark/line`), so it is now deterministic in
   every edition.

Specificity strategy: every dashboard rule is anchored on `#contenu-principal` (the `<main>`
id of the cockpit shell). The legacy editions use selectors such as
`:root:is(.signature, .vivid):not(.dark) .dispatch-workspace …` (specificity 0,6,0). An id
prefix (1,n,0) wins without `!important` and without editing `dashboard-surfaces.css`,
`cards*.css`, `hero-showroom.css` or `rebirth-dashboard.css` — those files stay as the
historical record of previous phases.

---

## 3. Surface & colour hierarchy (light / "Plein Jour") — *revised: daylight, no ivory, no graphite banner*

| Tier | Role | Before | After |
| --- | --- | --- | --- |
| L0 canvas | dashboard scrollport | `#FFFFFF` | cool porcelain `#E8ECF2 → #DDE3EC` + soft floor vignette, no colour bloom |
| L1 panel | operational panels | `#FFFFFF` gradient | pure white `#FFFFFF`, 1 px hairline (stronger on the bottom edge), inner bevel + 3-step shadow |
| L2 sub-surface | toolbars, segmented tracks, time plates, wells | `#F7F9FC` / `#EEF1F6` | milled well `#E5EAF1` (inset shadow), band `#F4F6FA` |
| L3 elevated | queue tickets, timeline rows, chips, selects | `#FFFFFF` | `#FFFFFF` — interactive leaves, hover lifts to `--vj-shadow-3` |
| L4 register | KPI band inside the Financial panel | graphite slab | recessed light register `#F4F6FA → #E5EAF1`, white revenue cell, 1 px dividers |
| — banner | Hero | graphite `#14161B` + burgundy bloom | daylight stage `#FFFFFF → #F0F4F9`, silver floor pool, hairline horizon, deepest shadow (`--vj-shadow-hero`) |

Brand and semantics are unchanged in role, refined in value:

- brand **`#8E1B2B`** (canonical `--ds-brand-600`) with `#C81E2B` only as a signal accent;
- success `#0C6B46`, info `#1B4C93`, warning `#8A5308`, danger `#A21526`;
- every semantic is used as a *tint + hairline + glyph*, never as a flood fill.

Measured contrast (WCAG 2.1, sRGB):

| Pair | Ratio |
| --- | --- |
| ink `#15171B` on panel `#FFFFFF` | 17.9 : 1 |
| ink `#15171B` on canvas `#E8ECF2` | 15.1 : 1 |
| muted `#5B626D` on panel | 6.2 : 1 |
| muted `#5B626D` on canvas / well `#E5EAF1` | 5.2 / 5.1 : 1 |
| brand `#8E1B2B` on panel | 9.0 : 1 |
| success / info / warning / danger on panel | 6.6 / 8.4 / 6.3 / 7.9 : 1 |
| white on brand CTA `#8E1B2B` | 9.0 : 1 |
| ink on KPI register `#F5F7FA` | 16.7 : 1 |
| dark edition: ink `#F3F5F8` / muted `#A3ACBA` on `#12151B` | 16.7 / 8.0 : 1 |

Depth is built from three levers only — surface value, a 1 px bottom-weighted border, and a
shadow scale (`shadow-1` resting / `shadow-2` panel / `shadow-3` hover / `shadow-hero`
banner) plus an inner bevel. Wells (tab tracks, period switch, KPI register) are *recessed*
with an inset shadow, panels are *raised*, and the banner sits one level above both. No
gradient, glow or glass is used to fake depth.

`--vj-faint` (`#7F8592`) is deliberately reserved for **non-text** glyphs (chevrons, dots,
empty-state icon) and never used for copy.

---

## 4. Component-by-component

### Hero — "Showroom de jour" *(revised)*
Before: graphite gradient, 164 px, title 1.375–1.625 rem, car ≤ 368 px with a dim mask,
situation sentence as plain text, CTA `#8E1B2B` flat, shortcuts as text links.

After: a **daylight stage** — pearl white at the top-left, cool silver at the bottom, a soft
floor pool under the vehicle, a 1 px horizon line at the base and grain kept at 1.4 %. Nothing
is black any more: the banner is a light surface with a hairline border and a single shadow
step. Title is ink at `clamp(1.65rem, 2.25vw, 2.15rem)` with −0.032em tracking (no text
gradient), the agency/date eyebrow is muted at 10.5 px/650/.15em behind a 7 px burgundy
signature square, the greeting is muted ink, and the daily situation is a **status plate** on
`#F5F7FA` whose 2 px start rule and dot carry the tone (danger / warning / success, semantic
values at 6.3–7.9 : 1). The primary CTA stays a bevelled burgundy keycap — the only saturated
red in the banner — the refresh control is a white keycap with a hairline, shortcuts are a
muted text-nav, and critical priorities are a pale danger chip. The vehicle keeps its size
(≤ 430 px), with a soft neutral contact shadow and a white reflection instead of a black one.

### Telemetry strip (4 KPI)
Before: four identical white metric cards with a 2.5 px top bar.
After: four **distinct instruments** in one family — 3 px semantic start rail, tinted plate
(critical = danger, available = success, departures = info, returns = warning), 30 px icon
tile with tone soft-fill + tone hairline, 10.5 px uppercase tracked label, 1.95 rem tabular
value, 4 px progress meter, and a hairline-precise arrow that slides on hover. Identity is
carried by surface + rail + tile, so the four cards are readable without reading them.

### KPI band ("registre") *(revised)*
Before: graphite slab whose text tokens were the light-theme inks (see §2), with a light
selected cell on the first item.
After: a **recessed light register** — `#F5F7FA → #E9EDF3` inside the white Financial panel,
ink figures, muted labels, 1 px dividers, a 22 px accent rail per indicator (`revenue`
burgundy, `occupancy` blue, `available` green, `unpaid` amber, `active` slate) and a white
revenue cell that pops out of the register. The delta pills are burgundy-tinted, the hover
state lifts the cell one tone. The inner grid stays `repeat(auto-fit, minmax(148px, 1fr))`,
which removes the two dead columns of the 3-indicator Financial band.

### Actions — command centre
Before: white rows separated by 1 px top borders, grey deadline chip, underlined text CTA.
After: a segmented urgency control on a milled track (active = elevated white pill with a
burgundy count), a custom-chevron select, and **tickets**: severity rail (3 px, full height),
critical rows carrying a 5.5 % danger wash, severity lamp with ring, 12.5 px/650 problem
label, 13 px subject, muted detail, tone-mapped deadline pills (danger/warning), and a ghost
CTA that fills burgundy on hover. Reveal control turns into a dashed→solid hairline action.

### Movement journal
Before: white rows with a blue left border, plain time column, plain pills.
After: day headers become editorial group markers (burgundy square + fading rule), the time
becomes a **recessed clock plate** (monospace tabular, tone icon), kind labels are 10 px
uppercase micro-caps, vehicle names are 650-weight with a mono plate badge, state pills are
toned hairline chips, and rows lift with a single shadow step on hover.

### Fleet availability
Before: white panel, thin ring, plain legend rows.
After: cool-tinted fleet panel (info register), rounded-cap ring segments, 1.85 rem tabular
centre value, interactive legend rows (30 px targets, hover surface, mono figures and muted
percentages), and a proper occupancy meter in the note footer.

### Financial performance
Before: near-white analytical panel; period switch as a plain segmented control; bar chart
with striped background.
After: "ledger" panel with a burgundy identity rail, segmented period control matching the
Actions toolbar, a chart card with 58 px bars (burgundy gradient, active bar in signal red,
baseline grid), uppercase caption + 650 tabular amount, and a refined comparison disclosure
(recessed bars, burgundy vs neutral series) with a CSS chevron.

### Planning & collections
Planning: green-tinted panel, denser header rule, uppercase day heads, refined segments.
Collections: cool panel with amber rail, hover surfaces, tone-aware due labels, tabular
amounts. Notices: a quiet strip with tone dots. Empty states: dashed hairline, elevated icon
disc. Skeletons: no more white flash (band skeleton uses the milled well `--vj-well`).

### Shell (unchanged structure)
Masthead/rail repainted in white with 1 px hairlines, brand mark in burgundy gradient,
rail nav 9.5 px tracked labels, active item in burgundy tint with a 2 px burgundy inner rule
(flipped correctly in RTL). In `signature` / `vivid`, the editions keep their own graphite
rail language — the legacy edition selectors still win there, by design.

### 4 bis. Density & typography (v3)

**Space scale** — `--vj-space-1..5` = 4 / 8 / 12 / 16 / 24 px, and nothing outside it
for structural rhythm: dashboard block gap 16, section marker +8 (so 24 above / 16 below
every section rule), panel padding `16 / 24 / 18`, panel header `12 / 12`, instrument padding
`14 / 16 / 13`, KPI cell `15 / 13`, queue ticket `11 / 12`, journal row `8 / 12`, planning
panel `16 / 20 / 14`, notices `10 / 14`. Net effect: roughly 8 % more content per viewport
height at 1440×1000 without any element changing position in the DOM.

**Type scale** — five levels, no exceptions:
`--vj-text-display` `clamp(1.6rem, 2.05vw, 2.05rem)` (hero), `--vj-text-value` `1.9rem`
(instruments, tabular), `--vj-text-title` `15 px` (panel and fleet headings), `--vj-text-body`
`12–13 px` (rows, tables), `--vj-text-meta` `12 px`, `--vj-text-label` `10 px` for every
micro-caps. Two tracking values only: `--vj-track-display` `-0.038em` on numbers and display,
`--vj-track-label` `0.12em` on micro-caps (dropped to `0` and `none` in RTL). Micro-caps are
now identical across KPI labels, journal kinds, planning headers, instrument labels and the
section markers — the "scan pattern" is constant from one panel to the next.

**Optical alignment** — hero min-height 168 (see §4 ter) with a clamped 16–22 / 18–28 padding,
instrument icon 28 px with an 8 px radius (was 30/9), badges 22 px, panel titles and fleet
titles share one size, subtitle dropped to 11.5 px so title/subtitle contrast is a clear step.

### 4 ter. Weight hierarchy, chart reading, compact banner (v4)

**Four depth levels instead of one.** Every surface now declares its rank:

| Level | Element | Depth |
| --- | --- | --- |
| 1 | Banner | `--vj-shadow-hero` (largest blur, deepest drop) |
| 2 | Actions command panel | `--vj-shadow-3` + bevel |
| 3 | Financial panel, movement journal, 4 telemetry instruments | `--vj-shadow-2` + bevel |
| 4 | Planning, collections, notices and any other reference panel | `--vj-shadow-1`, hairline only |

The eye now lands on the banner, then on the command panel, then on the analysis block, and
the reference material recedes — without a single DOM change and without darkening anything.

**Chart furniture (CSS only, no markup touched).** The daily revenue bars keep their brand
fill but now sit on **quarter gridlines** (25/50/75/100 % of the window maximum) over a
baseline in `--vj-line-strong`, with a faint floor gradient: the height of a bar can be read
against a scale instead of being decorative. The month comparison track is graduated every
quarter too (inset 1 px rail), so the two bars can be compared on a common 0–100 % scale —
their widths were already proportional, they are now *legible*. The fleet ring keeps its
count/percentage legend (the real values were already printed next to each slice).

**Compact banner.** `min-height` 168 (was 196, originally 208), padding `clamp(16px, 1.7vw,
22px)` × `clamp(18px, 2.2vw, 28px)`, display title capped at 2.05 rem, vehicle stage
`clamp(258px, 33 %, 396px)` and car ≤ 372 px. The vehicle concept and the whole hero content
(title, eyebrow, status plate, CTA, shortcuts, critical chip) are unchanged — it simply costs
about 60 px less of the most valuable screen real estate.

### Micro-details
Tabular numerals on every figure (`.dispatch-kpi`, instruments, dial, clock plates, amounts,
percentages); mono (`JetBrains Mono`) for IDs, plates and times; 10–11 px tracked uppercase
for micro-labels with RTL overrides that drop tracking and uppercase; radii scale
22/18/14/10; two shadow steps plus a 1 px bevel; 170 ms `cubic-bezier(.22,1,.36,1)`
transitions; unified 2 px burgundy focus ring; `prefers-reduced-motion` and
`forced-colors` fallbacks; logical properties everywhere (`inset-inline-*`,
`border-inline-*`, `padding-inline-*`) so Arabic RTL stays exact.

---

## 5. Verification

| Check | Result |
| --- | --- |
| `npm test` (vitest) | **26/26 files, 509/509 tests pass** — same as the Phase 3 baseline, no new failure |
| `npx tsc --noEmit` | 26 errors, **all pre-existing Prisma-generation errors** (API routes + `scripts/seed.ts` + one test); **0 errors** in `layout.tsx` or any dashboard file |
| Dev render `/cockpit` | HTTP 200; all states 200: `?state=loading`, `error`, `empty`, `extreme`, `partial`; `?period=week` 200 |
| CSS compilation | the new layer compiles into `src_app_*.css` (Turbopack/Lightning CSS), brace-balanced, 339 `#contenu-principal` rules present |
| Console/build impact | no dependency added, no config changed, no `!important` added |
| Functional surface | `git diff --stat` = `src/app/layout.tsx` (+3) and the new CSS file only |

Pre-existing vs. new failures: **zero new failures.** The 26 type errors are the
`binaries.prisma.sh` egress block documented in `BUILD_VALIDATION_REPORT.md`; nothing in this
work touches TS types.

---

## 6. Screenshots — environment limitation (read this)

The screenshots could not be captured in this sandbox, and this is not a skipped step:

- no Chromium/Chrome/headless-shell binary exists anywhere on the image, and no
  `ms-playwright` cache;
- Playwright's browser CDN (`cdn.playwright.dev`), Chrome for Testing
  (`storage.googleapis.com`) and Debian packages (`deb.debian.org`) are all **blocked** —
  only `github.com`, `codeload.github.com`, `api.github.com`, `registry.npmjs.org`,
  `pypi.org`, `files.pythonhosted.org` are reachable;
- the runtime libraries a downloaded Chromium needs (`libnss3`, `libgbm`, `libatk`, …) are
  absent from the image, so a locally bundled binary could not start either.

Everything else was verified statically (cascade, tokens, contrast, compilation, render).

**How to review the real thing (exact protocol):** a Next.js dev server is running in this
session on `0.0.0.0:3100` and is exposed as the live preview (the dashboard is public, no
login needed). Open `/cockpit` on the preview URL and:

1. 1440×1000, 1280×900, 768×1024, 375×812 (one capture per viewport);
2. FR then AR (language switch in the masthead) — check mirrored rails, eyebrow tracking,
   clock plates and the vehicle stage;
3. editions: Midnight Showroom (default) then Signature Light (palette button);
4. states: `/cockpit?state=loading`, `?state=error`, `?state=empty`, `?state=extreme`,
   `?state=partial`, and `/cockpit?period=week` (financial period switch).

Capture with DevTools → *Capture full size screenshot* to match the required viewports.

---

## 6 bis. Static renders provided instead of screenshots

Because no browser can run here (see §6), the real page was rendered **once** to static HTML
and shipped with every asset embedded, so it can be reviewed in any browser / in the Arena
file viewer:

| File | What it is |
| --- | --- |
| `preview/index.html` | the cockpit as served by the app (SSR DOM + the 1.1 MB compiled CSS, 7 fonts and 2 images inlined), Midnight edition, French, LTR |
| `preview/signature.html` | the same render in the **Signature** edition (`<html class="signature">`) |
| `preview/rtl.html` | the same render with the shell in **RTL** (`dir="rtl"`) — mirroring check for rails, clock plates, chevrons, vehicle stage |

They are generated artifacts (not part of the app, not imported, not committed). Generation
steps: `curl /cockpit` → inline the stylesheet → base64-inline `src/app/fonts/*.woff2`,
`/studio/tucson.webp`, `/logo-agence.png` → strip the Next.js runtime → recompute the fleet
dial arcs (framer-motion leaves `stroke-dasharray="0 …"` server-side, which would have hidden
the ring without JS).

Known limits of a static render: no tab switching, no filters, no FR/AR toggle, no theme
toggle, no hover states — those need the live app (`/cockpit` on the dev preview, port 3100).
Everything layout/colour/typography related is final and identical to the running app.

---

## 7. Functional preservation checklist

- [x] No component, hook, prop, callback or state change (CSS + one import only)
- [x] Same route (`/cockpit`, `/`), same navigation, same tab/period URL sync
- [x] Same section order, same panel positions, same 4 telemetry KPIs, same filters
- [x] Same Server/Client boundaries (`cockpit/page.tsx` unchanged; demo snapshot unchanged)
- [x] RTL preserved (logical properties only; `[dir="rtl"]` refinements for tracking/caps)
- [x] Themes preserved (`midnight` default upgraded; `signature`/`vivid` keep their own
      nav/hero accent language where their selectors are more specific)
- [x] No new dependency, no schema/API/permission change, demo data untouched
- [x] Not committed, not pushed

## 8. Known follow-ups (optional, not done)
- The legacy `--rb-*` / `--cx-*` / `--ds-kpi-band-*` inconsistencies inside
  `dispatch.css` / `cards-dashboard.css` were *neutralised* at the cockpit level, not
  repaired at the source (repairing them would change other views that still consume them).
- `hero-showroom.css` and `cards-dashboard.css` now largely duplicate what
  `cockpit-elevation.css` states; a future consolidation pass could fold them into one
  layer and delete ~1 500 lines of dead overrides.

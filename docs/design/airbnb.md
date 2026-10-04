---
version: alpha
name: Airbnb-design-analysis
description: A warm, generous consumer marketplace anchored on a clean white canvas and Airbnb Rausch (#ff385c), the single brand voltage that carries every primary CTA, search-button orb, and rating dot. Type runs at modest weights — display sits at 22–28px in weight 500/600 rather than heavy 700+; the brand trusts photography and generous whitespace over typographic muscle. Pill-shaped search bars, softly rounded cards (~14px), and 32px button radii read as friendly and human — there is no hard corner anywhere except the body grid.

colors:
  primary: "#ff385c"
  primary-active: "#e00b41"
  primary-disabled: "#ffd1da"
  primary-error-text: "#c13515"
  primary-error-text-hover: "#b32505"
  luxe: "#460479"
  plus: "#92174d"
  ink: "#222222"
  body: "#3f3f3f"
  muted: "#6a6a6a"
  muted-soft: "#929292"
  hairline: "#dddddd"
  hairline-soft: "#ebebeb"
  border-strong: "#c1c1c1"
  canvas: "#ffffff"
  surface-soft: "#f7f7f7"
  surface-card: "#ffffff"
  surface-strong: "#f2f2f2"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  legal-link: "#428bff"
  star-rating: "#222222"
  scrim: "#000000"

typography:
  display-xl: { fontSize: 28px, fontWeight: 700, lineHeight: 1.43 }
  display-lg: { fontSize: 22px, fontWeight: 500, lineHeight: 1.18, letterSpacing: -0.44px }
  display-md: { fontSize: 21px, fontWeight: 700, lineHeight: 1.43 }
  display-sm: { fontSize: 20px, fontWeight: 600, lineHeight: 1.20, letterSpacing: -0.18px }
  title-md: { fontSize: 16px, fontWeight: 600, lineHeight: 1.25 }
  title-sm: { fontSize: 16px, fontWeight: 500, lineHeight: 1.25 }
  rating-display: { fontSize: 64px, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1px }
  body-md: { fontSize: 16px, fontWeight: 400, lineHeight: 1.5 }
  body-sm: { fontSize: 14px, fontWeight: 400, lineHeight: 1.43 }
  caption: { fontSize: 14px, fontWeight: 500, lineHeight: 1.29 }
  caption-sm: { fontSize: 13px, fontWeight: 400, lineHeight: 1.23 }
  badge: { fontSize: 11px, fontWeight: 600, lineHeight: 1.18 }
  micro-label: { fontSize: 12px, fontWeight: 700, lineHeight: 1.33 }
  uppercase-tag: { fontSize: 8px, fontWeight: 700, lineHeight: 1.25, letterSpacing: 0.32px, textTransform: uppercase }
  button-md: { fontSize: 16px, fontWeight: 500, lineHeight: 1.25 }
  button-sm: { fontSize: 14px, fontWeight: 500, lineHeight: 1.29 }
  link: { fontSize: 14px, fontWeight: 400, lineHeight: 1.43 }
  nav-link: { fontSize: 16px, fontWeight: 600, lineHeight: 1.25 }

rounded:
  none: 0px
  xs: 4px
  sm: 8px
  md: 14px
  lg: 20px
  xl: 32px
  full: 9999px

spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  base: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 64px
---

## Overview

Airbnb is the canonical example of a generous, photography-led consumer marketplace. The base canvas is **pure white** (`canvas` — #ffffff) with deep near-black ink (`ink` — #222222) for headlines and body, and a single voltage of **Rausch** (`primary` — #ff385c) carrying every primary CTA, the search-button orb, the heart save state, and inline brand links.

The shape language is **soft**. Buttons are 8px radius (`rounded.sm`), property cards are ~14px (`rounded.md`), the search bar is fully pill-shaped (`rounded.full`), wishlist hearts and search orbs are circles, and category strip corners run at 32px (`rounded.xl`). There is essentially no hard corner anywhere except the body grid itself.

**Key Characteristics:**
- Single accent color: `primary` carries every primary CTA, the search orb, the heart save state, and the brand wordmark. Used scarcely — most pages are 90% white + ink with one or two accent moments.
- Modest type weight (500–700 on display, 400 on body) — the system trusts photography/card layout for visual heft rather than heavy type.
- "NEW" style uppercase badges and a "Guest favorite" floating badge pattern on cards.
- Property cards are photo-first: aspect-ratio rectangles with `rounded.md` corner clipping, floating status badge top-left, icon action (heart) top-right, then meta lines beneath (title, muted subtitle, price right-aligned).
- The design system caps elevation at **one shadow tier** — `box-shadow: rgba(0,0,0,0.02) 0 0 0 1px, rgba(0,0,0,0.04) 0 2px 6px, rgba(0,0,0,0.1) 0 4px 8px` — used on hover-floated cards and dropdowns.
- 8px/4px base spacing system; major sections at 64px; card grids stay dense at 16px gutters.
- Star rating and other trust icons render in **ink**, not yellow/gold — a deliberate "avoid cheap-looking color" choice worth borrowing for status icon neutrality.

## Colors

### Brand & Accent
- **Primary / Rausch** (`primary` — #ff385c): The single brand color. Used for primary CTA backgrounds, action orbs, the "saved/favorite" state, and inline brand links.
- **Primary Active** (`primary-active` — #e00b41): Press/pointer-down variant, more saturated.
- **Primary Disabled** (`primary-disabled` — #ffd1da): Pale tint for disabled CTAs.

### Surface
- **Canvas** (`canvas` — #ffffff): Default page floor.
- **Surface Soft** (`surface-soft` — #f7f7f7): Lightest fill — disabled fields, sub-nav hover backgrounds.
- **Surface Strong** (`surface-strong` — #f2f2f2): Heavier fill — circular icon-button surfaces.

### Hairlines & Borders
- **Hairline** (`hairline` — #dddddd): Default 1px border tone.
- **Hairline Soft** (`hairline-soft` — #ebebeb): Lighter divider for long-scrolling separators.
- **Border Strong** (`border-strong` — #c1c1c1): Heavier stroke for disabled/focused outlines.

### Text
- **Ink** (`ink` — #222222): Dominant text color on light surfaces. Never pure black.
- **Body** (`body` — #3f3f3f): Secondary running-text color, slightly softer than ink.
- **Muted** (`muted` — #6a6a6a): Sub-titles, inactive tab labels, "View all" links.
- **Muted Soft** (`muted-soft` — #929292): Disabled link text.

### Semantic
- **Error** (`primary-error-text` — #c13515): Inline error text for form validation — distinct from the brand accent.
- **Legal Link Blue** (`legal-link` — #428bff): Inline links inside legal copy only.

## Typography Principles
- Display weights stay modest (500–700) — the layout, cards, and photography carry hierarchy, not type size.
- One intentionally loud typographic moment (rating-display, 64px/700) — reserve the loudest type treatment for the single highest-trust number/data point on a page; everything else stays quiet.
- Status badges and micro-labels run small (8–12px) and bold/semibold, usually uppercase, for scannability without shouting.

## Layout — Spacing System
- Base unit: 4px (with 2px micro-step).
- Tokens: `xxs` 2px · `xs` 4px · `sm` 8px · `md` 12px · `base` 16px · `lg` 24px · `xl` 32px · `xxl` 48px · `section` 64px.
- Card internal padding: 24px for host/reservation-style cards; 16px for property-card meta block; 8px for caption/date-row gutters.
- Gutters: 16px between cards in grids; 24px in footer columns.

## Elevation

The system has essentially **one shadow tier** plus the flat baseline.
- **Flat (no shadow):** body, hero, footer, editorial bands — ~95% of surfaces.
- **Card hover / resting float:** `box-shadow: rgba(0,0,0,0.02) 0 0 0 1px, rgba(0,0,0,0.04) 0 2px 6px 0, rgba(0,0,0,0.1) 0 4px 8px 0` — the single shadow definition in the entire system, applied to cards and dropdowns.

Depth comes from photography, white-on-white surface separation, and rounded-corner clipping rather than layered shadows.

## Components

### Buttons
- **`button-primary`** — accent fill, white text, 8px radius, 14×24px padding, 48px height, medium weight.
- **`button-primary-active`** — press state flips background to the darker/active accent tone. No transform, no shadow change.
- **`button-primary-disabled`** — pale accent tint with white text, cursor not-allowed.
- **`button-secondary`** — white fill, ink text, 1px ink outline, 8px radius.
- **`button-tertiary-text`** — plain ink text, no surface/border, underline on hover.

### Cards (property / listing cards → model for "vehicle cards")
- **`property-card`** — Photo-first card. Aspect-ratio image with `rounded.md` (~14px) corner clipping, a floating status badge top-left (white pill, subtle shadow), and a circular icon action top-right (outlined default, filled accent when active/saved). Beneath the image: 4–5 lines of meta — title (`title-md`), muted secondary line (`body-sm` muted), and a right-aligned price/value (`body-sm` or bolder).
- **`guest-favorite-badge`** — White rounded pill (`rounded.full`), 11px/600, sitting over the photo with the system's one shadow tier for elevation. **Pattern to reuse for any "featured/recommended" status badge.**
- **`new-tag`** — Tiny rounded-pill or rounded-rect badge, uppercase 8px/700 with tracking — **pattern to reuse for a generic "new/info" status badge.**
- **`host-card` / `reservation-card`** — White card, `rounded.md`, 24px padding, optional 1px hairline border, one-shadow-tier elevation when floating (e.g. sticky rail).

### Forms
- **`text-input`** — White surface, 1px hairline outline, `rounded.sm` (8px), generous height (48–56px), stacked muted caption label above. On focus: border thickens to 2px and flips to `ink` — no glow/ring.

## Do's and Don'ts

### Do
- Keep the brand accent to one color, used scarcely (CTAs, action icons, one badge state) against a mostly white + neutral-ink canvas.
- Round cards and photo containers generously (~14–20px) and buttons modestly (~8px); use fully pill-shaped elements for search/filter and tag/badge components.
- Keep status/info badges small, bold, and either neutral (white pill) or softly tinted (pale fill + deep text of the same hue) rather than loud and saturated.
- Cap elevation to a single, soft, multi-layer shadow used consistently everywhere a card "floats".
- Render trust/rating icons in neutral ink rather than a literal color (e.g. avoid gold stars) to keep the palette disciplined.

### Don't
- Don't scatter multiple saturated accent colors across a page — reserve saturation for the one primary action.
- Don't use heavy shadow stacks or multiple elevation tiers — one soft tier reads as more premium.
- Don't make status badges loud/high-contrast chips; prefer soft, pill-shaped, small-type badges.

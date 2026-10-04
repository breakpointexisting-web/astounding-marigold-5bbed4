---
version: alpha
name: Stripi-Inspired-design-analysis
description: An inspired interpretation of Stripi's design language — a financial-infrastructure brand built on a deep navy ink, an electric indigo primary, and a recurring atmospheric gradient mesh that occupies the upper third of nearly every marketing page. The system pairs the proprietary Sohne family at thin (300) weights with negative letter-spacing for editorial-density display headlines, and uses tabular-figure body type where money and numerics matter. Buttons are tight-radius pills, cards live on near-white surfaces, and the dashboard track flips polarity to a familiar dark-app shell.

colors:
  primary: "#533afd"
  primary-deep: "#4434d4"
  primary-press: "#2e2b8c"
  primary-soft: "#665efd"
  primary-bg-subdued-hover: "#b9b9f9"
  brand-dark-900: "#1c1e54"
  ink: "#0d253d"
  ink-secondary: "#273951"
  ink-mute: "#64748d"
  ink-mute-2: "#61718a"
  on-primary: "#ffffff"
  canvas: "#ffffff"
  canvas-soft: "#f6f9fc"
  canvas-cream: "#f5e9d4"
  hairline: "#e3e8ee"
  hairline-input: "#a8c3de"
  ruby: "#ea2261"
  magenta: "#f96bee"
  lemon: "#9b6829"
  shadow-blue: "#003770"

typography:
  display-xxl:
    fontFamily: "sohne-var, 'SF Pro Display', system-ui, -apple-system, sans-serif"
    fontSize: 56px
    fontWeight: 300
    lineHeight: 1.03
    letterSpacing: -1.4px
    fontFeature: ss01
  display-xl:
    fontSize: 48px
    fontWeight: 300
    lineHeight: 1.15
    letterSpacing: -0.96px
  display-lg:
    fontSize: 32px
    fontWeight: 300
    lineHeight: 1.1
    letterSpacing: -0.64px
  display-md:
    fontSize: 26px
    fontWeight: 300
    lineHeight: 1.12
    letterSpacing: -0.26px
  heading-lg:
    fontSize: 22px
    fontWeight: 300
    lineHeight: 1.1
    letterSpacing: -0.22px
  heading-md:
    fontSize: 20px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: -0.2px
  heading-sm:
    fontSize: 18px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: 0
  body-lg:
    fontSize: 16px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: 0
  body-md:
    fontSize: 15px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: 0
  body-tabular:
    fontSize: 14px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: -0.42px
    fontFeature: tnum
  button-md:
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.0
    letterSpacing: 0
  button-sm:
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.0
    letterSpacing: 0
  caption:
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: -0.39px
  micro:
    fontSize: 11px
    fontWeight: 300
    lineHeight: 1.4
    letterSpacing: 0
  micro-cap:
    fontSize: 10px
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: 0.1px

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  pill: 9999px

spacing:
  xxs: 2px
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
  huge: 64px
---

## Overview

Stripi's design language opens with the gradient mesh. A wide horizontal band of pastel cream, sherbet orange, lavender, electric indigo, and ruby pink occupies the upper third of nearly every marketing page — the brand's instantly-recognizable atmospheric backdrop. Type and product UI mockups float above it on `{colors.canvas}` (white), with the gradient acting as both decoration and visual anchor. The lower portion of the page returns to white, with feature explanations on `{colors.canvas-soft}` (a barely-tinted cool off-white) and dashboard product mockups composited as faux IDE/console panels in deep navy.

The color system has two primary roles. **Indigo** (`{colors.primary}` — `#533afd`) is the brand's signature CTA color, used sparingly: one filled pill per band. **Deep navy** (`{colors.ink}` — `#0d253d`) is the universal body text color and the fill of dashboard mockups, the featured pricing tier, and the dark-app surfaces on the dashboard track. Ruby and magenta appear inside the gradient mesh and as accent dots in product UI mockups; they are not used as button colors.

**Key Characteristics:**
- Gradient-mesh backdrop on every marketing hero — cream/orange/lavender/indigo/ruby horizontally washed across the upper third of the page.
- Single-indigo CTA hierarchy: filled `{colors.primary}` pill is the only filled button on marketing surfaces.
- Sohne thin (weight 300) display tier with negative tracking from -1.4px to -0.2px depending on size.
- Tabular-figure body type (`tnum`) for any cell containing money or numerics — the brand's quiet financial-data signal.
- Dark-app dashboard track: deep navy product UI mockups sit composited above the white canvas.
- Pill-shaped buttons (`{rounded.pill}` 9999px) with tight `8px 16px` padding — short, decisive, transactional.
- Cream-band feature cards (`{colors.canvas-cream}`) introduce a warm interlude between blue/white sections.

## Colors

### Brand & Accent
- **Indigo** (`{colors.primary}` — `#533afd`): The brand's signature CTA color. Filled-pill button, link emphasis, gradient anchor.
- **Indigo Deep** (`{colors.primary-deep}` — `#4434d4`): Used in gradient mid-stops and as the press-state warmer alternative.
- **Indigo Press** (`{colors.primary-press}` — `#2e2b8c`): Pressed-state lift of the primary.
- **Indigo Soft** (`{colors.primary-soft}` — `#665efd`): Lighter indigo used in product-UI accents and chart highlights.
- **Indigo Subdued** (`{colors.primary-bg-subdued-hover}` — `#b9b9f9`): Pale indigo fill used as soft tag background.
- **Brand Dark 900** (`{colors.brand-dark-900}` — `#1c1e54`): Deep navy used on the featured pricing tier and dashboard chrome.

### Surface
- **Canvas** (`{colors.canvas}` — `#ffffff`): Default page background.
- **Canvas Soft** (`{colors.canvas-soft}` — `#f6f9fc`): Cool-tinted off-white used on feature bands.
- **Canvas Cream** (`{colors.canvas-cream}` — `#f5e9d4`): Warm cream used as a feature-band fill.
- **Hairline** (`{colors.hairline}` — `#e3e8ee`): 1px borders on cards and tables.
- **Hairline Input** (`{colors.hairline-input}` — `#a8c3de`): Slightly cooler hairline used on form inputs.

### Text
- **Ink** (`{colors.ink}` — `#0d253d`): Default body text color across the brand. Deep navy, never pure black.
- **Ink Secondary** (`{colors.ink-secondary}` — `#273951`): Secondary text on white.
- **Ink Mute** (`{colors.ink-mute}` — `#64748d`): Helper text, captions, table labels.
- **On Primary** (`{colors.on-primary}` — `#ffffff`): Text on indigo / dark-navy surfaces.

## Typography

### Hierarchy

| Token | Size | Weight | Line Height | Letter Spacing | Use |
|---|---|---|---|---|---|
| `display-xxl` | 56px | 300 | 1.03 | -1.4px | Hero headline |
| `display-xl` | 48px | 300 | 1.15 | -0.96px | Section opener |
| `display-lg` | 32px | 300 | 1.1 | -0.64px | Card title / sub-section |
| `display-md` | 26px | 300 | 1.12 | -0.26px | Compact card title |
| `heading-lg` | 22px | 300 | 1.1 | -0.22px | Pricing tier name |
| `heading-md` | 20px | 300 | 1.4 | -0.2px | Section sub-heading |
| `heading-sm` | 18px | 300 | 1.4 | 0 | Mini-section label |
| `body-lg` | 16px | 300 | 1.4 | 0 | Marketing body lead |
| `body-md` | 15px | 300 | 1.4 | 0 | Default UI body |
| `body-tabular` | 14px | 300 | 1.4 | -0.42px | Money / numeric tables (`tnum`) |
| `button-md` | 16px | 400 | 1.0 | 0 | Pill button label |
| `button-sm` | 14px | 400 | 1.0 | 0 | Compact pill label |
| `caption` | 13px | 400 | 1.4 | -0.39px | Helper, table labels |
| `micro` | 11px | 300 | 1.4 | 0 | Fine print |
| `micro-cap` | 10px | 400 | 1.15 | 0.1px | All-caps eyebrow |

### Principles
- **Thin weight is the brand.** Display tiers always render at weight 300.
- **Negative tracking on display.** The negative tracking is the brand's typographic signature.
- **Tabular figures for money.** Any cell rendering currency/counts uses `tnum` plus tightening tracking.
- **Deep navy ink, never pure black**, for a softer, more premium text hierarchy.

## Layout

### Spacing System
- Base unit: 8px (with 2 / 4 / 12 sub-tokens for fine work).
- Tokens: `xxs` 2px · `xs` 4px · `sm` 8px · `md` 12px · `lg` 16px · `xl` 24px · `xxl` 32px · `huge` 64px.
- Card internal padding: 32px on feature cards; 24px on dashboard mockups.

## Elevation & Depth

| Level | Treatment | Use |
|---|---|---|
| 0 | Flat | Default surface |
| 1 | `box-shadow: rgba(0,55,112,0.08) 0 1px 3px` | Card lift on white |
| 2 | `box-shadow: rgba(0,55,112,0.08) 0 8px 24px, rgba(0,55,112,0.04) 0 2px 6px` | Floating panels, dashboard mockup chrome |

Literal shadows are reserved for product-UI mockups and stay subtle; neutrals with a cool navy tint rather than pure black.

## Shapes — Border Radius Scale

| Token | Value | Use |
|---|---|---|
| `xs` | 4px | Hairline tags, table chrome |
| `sm` | 6px | Form inputs |
| `md` | 8px | Compact cards, alerts |
| `lg` | 12px | Pricing cards, feature cards |
| `xl` | 16px | Dashboard product mockup chrome |
| `pill` | 9999px | All buttons, tag pills |

## Components

### Buttons
- **`button-primary-pill`** — Background `{colors.primary}`, text `{colors.on-primary}`, padding `8px 16px`, rounded `9999px` (pill). Pressed state shifts background to `{colors.primary-press}`.
- **`button-secondary`** — Background `{colors.canvas}`, text `{colors.primary}`, 1px solid `{colors.primary}` border, same pill geometry.

### Cards & Containers
- **`card-feature-light`** — Background `{colors.canvas}`, padding 32px, rounded 12px, 1px `{colors.hairline}` border, optional Level 1 shadow.
- **`card-pricing`** — Same structure; title `heading-lg`, price `display-md`, body `body-md`, CTA pinned bottom.
- **`card-dashboard-mockup`** — Background `{colors.canvas}`, type `body-tabular` (`tnum`), padding 24px, rounded 12px, Level 2 shadow.

### Inputs & Forms
- **`text-input`** — Background `{colors.canvas}`, text `{colors.ink}`, padding `8px 12px`, rounded `6px`, 1px `{colors.hairline-input}` border. Focus state swaps border to `{colors.primary}`.

### Pills, Tags, and Chips (status badges)
- **`pill-tag-soft`** — Background `{colors.primary-bg-subdued-hover}` (pale tint of the accent), text `{colors.primary-deep}` (deep tone of the accent), type `micro-cap` (10px/700, uppercase-friendly), padding `4px 8px`, rounded pill `9999px`. This "pale fill + deep text, same hue" pattern is the reusable recipe for all status badges (success/warning/danger/info), just swapping the hue.

## Do's and Don'ts

### Do
- Reserve the accent color for filled CTAs and inline link emphasis — appears sparingly, one filled button per section.
- Render display tiers at a lighter weight with tight tracking for an editorial, premium hierarchy.
- Use tabular figures on every money / numeric cell.
- Keep body text in a deep, near-black "ink" tone rather than pure black for a softer hierarchy.

### Don't
- Don't use the primary accent as a body-text color — it's a CTA/link color, not a type color at body size.
- Don't shrink button padding below `8px 16px`.
- Don't replace the pill shape with rounded-rectangles for buttons.
- Don't add accent colors outside the documented, intentional palette.

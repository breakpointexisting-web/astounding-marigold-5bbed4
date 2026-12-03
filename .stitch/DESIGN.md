---
name: AHMED RED CARS Cockpit
colors:
  navigation-graphite: '#171B19'
  navigation-raised: '#202622'
  navigation-text: '#FFFFFF'
  navigation-muted: '#B7C0BA'
  navigation-lime: '#B5D96A'
  workspace-background: '#FFFFFF'
  card-surface: '#FFFFFF'
  workspace-inset: '#F7F8FA'
  divider: '#E8EAED'
  primary-ink: '#101828'
  forest-accent-signature: '#0E3B2E'
  success: '#067647'
  warning: '#B54708'
  information: '#175CD3'
  reserved: '#6D28D9'
  danger: '#B42318'
typography:
  display:
    fontFamily: Archivo
    fontSize: 44px
    fontWeight: '600'
    lineHeight: 1.09
    letterSpacing: -0.02em
  heading:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 1.33
    letterSpacing: -0.02em
  body:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 1.5
    letterSpacing: '0'
  label:
    fontFamily: Plex Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 1.35
    letterSpacing: 0.075em
rounded:
  sm: 0.25rem
  DEFAULT: 0.625rem
  md: 0.75rem
  lg: 1rem
  xl: 1.1875rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 'clamp(16px, 2.45vw, 36px)'
  margin-mobile: 16px
  margin-desktop: 28px
---

# Design System: AHMED RED CARS Cockpit

## 1. Visual Theme & Atmosphere

The cockpit pairs **Graphite Luxury navigation** with a bright, paper-white operations workspace. A deep graphite rail anchors navigation and agency controls; restrained lime marks the current location and keyboard focus. Beside it, the dashboard stays pure white, with neutral hairlines and quiet depth that keep operational information crisp rather than turning the product into an all-dark interface.

The design is precise and data-dense, but not visually flat. Forest green remains an operational brand/status accent on the dashboard; navigation lime is a separate, limited signal. Real content and the existing automotive mark remain authoritative. No decorative imagery, glass treatment, or broad pastel panels are needed.

## 2. Color Palette & Roles

### Primary Foundation

| Name | Hex | Role |
|---|---|---|
| Graphite | `#171B19` | Light-theme desktop navigation rail and mobile drawer |
| Raised graphite | `#202622` | Agency and sign-out inset surfaces inside navigation |
| Pure white | `#FFFFFF` | Main workspace and dashboard cards |
| Quiet neutral | `#F7F8FA` | Inset filters and secondary controls only |
| Hairline | `#E8EAED` | Workspace dividers and card boundaries |
| Primary ink | `#101828` | Main dashboard text |

### Accent & Interactive

| Name | Hex | Role |
|---|---|---|
| Navigation lime | `#B5D96A` | Active rail item, focus indicator, restrained navigation state |
| Signature forest | `#0E3B2E` | Signature Light brand and meaningful availability/financial cues |
| Vivid edition accents | Existing Vivid tokens | Preserve the Vivid palette; do not recolor its workspace from the navigation palette |

The high-contrast pairs are white on graphite (17.40:1), lime on graphite (10.85:1), and Signature forest on white (12.47:1). Lime is confined to navigation; it does not become a dashboard panel fill.

### Typography & Text Hierarchy

Primary text uses `#101828` on white. Secondary text uses the existing accessible muted tokens. Navigation labels use a quieter off-white/grey (`#B7C0BA`) while the active item is lime. Status colors remain semantic and are applied to meaningful values or statuses, not as large decorative fills. Vivid keeps its established palette-derived title and accent rules.

### Functional States

Preserve the source token system for status semantics: success, warning, information, reserved, and danger. Availability remains forest-green in Signature Light; rental, maintenance, and other operational states retain their existing theme-specific values. Never use navigation lime to imply a vehicle or financial status.

## 3. Typography Rules

### Hierarchy & Weights

- UI and body: locally hosted **Inter**; crisp and legible at dense operational sizes.
- Display and selected headings: locally hosted **Archivo**. Values retain tabular numerals.
- Numeric references and compact labels: **Plex Mono**.
- Arabic: locally hosted **Plex Cockpit Arabic**; preserve the existing RTL font and logical layout behavior.
- Vivid Light retains its existing Playfair Display heading treatment where already applied.
- Keep the current hierarchy: 44px hero values, 32px KPI values, 24px page headings, 20px card headings, and 14px standard UI text. Navigation group labels remain compact uppercase mono labels.

No external font downloads are required; these font files are self-hosted in the project.

### Spacing Principles

Use the existing 4px micro-adjustment and 8px rhythm. Navigation rows keep their established hit areas and compact mode. Main content keeps its responsive workspace gutter, 24px section rhythm, and existing card padding. Use spacing and hierarchy—not extra dividers—to group related controls.

## 4. Component Stylings

### Buttons

Navigation items remain semantic buttons with their existing labels, `aria-current`, keyboard behavior, and click handlers. Inactive items use white text and inherit monochrome icon color. The active item uses a low-opacity lime surface, lime label, and a 2px logical inline-start marker (automatically mirrored in RTL). Focus uses a 2px lime ring. Hover and state changes use color/background transitions only, at the existing 180ms design-token duration.

### Cards & Containers

Dashboard cards stay white with fine neutral borders and restrained ambient elevation. Hover lift is reserved for genuinely interactive cards; static panels remain static. Secondary controls use the neutral inset surface. Avoid broad color washes, heavy shadows, gradients, and glass effects.

### Navigation

The desktop rail and mobile drawer share Graphite Luxury tokens: `#171B19` background, white primary type, muted metadata, `#B5D96A` active/focus accents, and subtle translucent separators. The agency inset and drawer sign-out control use `#202622`. The masthead/header is a separate existing surface and is not recolored by the navigation layer.

### Inputs & Forms

Inputs, search, language and account controls remain in the existing header styles. Navigation-specific overrides do not escape into the header or workspace. Preserve current focus semantics and visible focus feedback.

### Domain-Specific Components

- **Priority Center:** neutral white panel; warnings and critical alerts stay tied to real severity.
- **Fleet Planning:** white grid with neutral inset headers; vehicle availability remains encoded on real schedule segments.
- **Movement Journal:** white panel with a thin chronological rail and semantic activity cues.
- **Financial widgets:** white ledger surfaces; status color is reserved for meaningful amounts and labels.
- **KPI cards:** warm-white micro-surface, strong existing numeric hierarchy, forest/semantic indicators.

## 5. Layout Principles

### Grid & Structure

The cockpit is a full-height shell with a separate header, a navigation rail, and a flexible dashboard workspace. The workspace content is capped at 1520px. Dashboard modules retain their existing responsive grid definitions and information architecture.

### Whitespace Strategy

Content uses the existing responsive gutter (`clamp(16px, 2.45vw, 36px)`), a 24px section rhythm, and 20px card padding. The rail remains compact and operational; do not widen it to compete with the dashboard.

### Alignment & Visual Balance

Keep navigation labels and icons aligned on the existing grid. Dashboard numbers remain visually dominant, with supporting labels secondary. The dark rail forms a stable vertical anchor; the broad white workspace carries most of the screen area and remains visually uninterrupted.

### Responsive Behavior & Touch

At desktop sizes, the navigation is a full-height rail (194px base, 64px compact; the Vivid variant preserves its existing responsive width). Below the existing 1024px breakpoint, the rail hides and the same navigation appears in the current accessible side drawer. Preserve touch targets, safe-area insets, Radix dialog semantics, reduced-motion behavior, RTL drawer placement, and all existing routes/actions.

## 6. Design System Notes for Stitch Generation

### Language to Use

Describe the interface as a premium automotive operations cockpit: a graphite navigation spine, white data workspace, precise neutral separators, forest-green operational accents, and one restrained lime navigation signal. Prioritize legibility, dense-data scanning, and functional hierarchy.

### Color References

Use graphite `#171B19` only for navigation; use pure white `#FFFFFF` for the workspace and main cards. Reserve `#B5D96A` for active/focus navigation states. Use `#E8EAED` for workspace dividers, `#F7F8FA` for quiet insets, and existing forest/semantic tokens for dashboard meaning.

### Component Prompts

1. “Design a desktop automotive fleet-management cockpit with a narrow `#171B19` graphite sidebar, white navigation labels, one `#B5D96A` active item, and a wide pure-white data workspace. Use the existing AHMED RED CARS mark; do not invent a logo. Use hairline neutral dividers and restrained card elevation.”
2. “Show the same dashboard on a mobile viewport: retain the bright white workspace, and present navigation in a graphite side drawer with white type, lime focus/active states, RTL-safe alignment, and accessible touch targets.”
3. “Create a neutral KPI and fleet-planning module on pure white: preserve large tabular figures, forest-green availability accents, real status semantics, and subtle neutral insets; no large pastel fills or strong gradients.”

### Incremental Iteration

Change one surface role at a time. Validate Signature Light and Vivid Light independently, and test the dark theme separately without applying the Graphite Luxury light-mode override. Keep routes, data, component APIs, action semantics, responsive breakpoints, accessibility, French/Arabic localization, and the existing header/sidebar geometry intact.

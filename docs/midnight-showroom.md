# Midnight Showroom

## Direction

The application now supports a dark-first premium automotive operations theme: near-black canvas, darker cockpit navigation, machined graphite surfaces, restrained champagne gold, and tabular numeric hierarchy. Existing routes, API contracts, data fields, permissions, localization, and RTL behavior are unchanged.

## Theme behavior

- `midnight` is the default theme.
- `signature` remains available as the warm paper-light variant.
- `vivid` remains available for compatibility with the existing appearance selector.
- The quick theme toggle switches between Midnight Showroom and Signature Light.
- Theme selection is persisted through the existing `arc-studio-theme` storage key.

## Core tokens

The implementation lives in [`src/app/midnight-showroom.css`](../src/app/midnight-showroom.css). The file defines both the requested Midnight tokens and compatibility aliases consumed by the existing Tailwind utility classes:

- Canvas: `#0A0C0F`
- Sidebar: `#060708`
- Surface: `#111418`
- Elevated: `#171B21`
- Inset: `#0D1013`
- Subtle border: `#1C2128`
- Strong border: `#2A313B`
- Primary text: `#F4F5F7`
- Secondary text: `#A5ADBA`
- Muted text: `#76808E`
- Champagne gold: `#D6B36A`
- Success / warning / danger / info: desaturated semantic colors from the brief

## Gold budget

Gold is reserved for the primary action, current navigation marker, focus rings, key links, and the primary data series. It should remain below roughly 5% of the visible screen area and must not become a large background fill.

## Current scope

This pass establishes the theme and shell/card surface language without changing product behavior. The next implementation pass should refine the Sidebar, TopBar, four card tiers, and Overview composition using the existing cockpit primitives, then proceed through the remaining modules after visual review.

<!-- coderabbit-ai-generated:v1 -->

# Overhead fleet assets

The current repository has angled Tucson renders and a side illustration. It has no approved overhead vehicle sprite.

Supply an unbranded silver compact SUV at `public/studio/fleet/compact-suv-overhead.webp` (1024 × 1536, lossless WebP with alpha; an equivalent PNG is acceptable). Use a true 90° orthographic view, front facing up, with the full vehicle centered. Leave at least 8% vertical clearance, maintain the actual body proportions, and keep mirrors inside the image. Use soft light from the upper left. The alpha image should contain no floor, markings, cast shadow, logos, or plate text. Any additional models should share orientation, body scale, lighting, and framing.

`FleetStatusVisual` in `src/components/cockpit/pilot/fleet-status-visual.tsx` is the visual slot. It accepts aggregate status slices; exact counts, localized labels and keyboard access stay in the surrounding summary. Replace the slot renderer once the asset is approved. For small fleets, use two rows of parking bays with the approved sprite and separate contact shadows. Limit the illustrated view to 14 vehicles; retain the proportional status strip at larger counts. Use an empty state for zero. Aggregate bays must not imply that a render represents a specific vehicle. Individual details require a separately authorized vehicle dataset.

import { describe, expect, it } from "vitest";
import { chartClipBounds } from "@/components/cockpit/chart-motion";

describe("financial chart reveal geometry", () => {
  it("uses the chronological origin in either axis direction", () => {
    expect(chartClipBounds(800, 240, .25, false)).toEqual({ x: 0, y: 0, width: 200, height: 240 });
    expect(chartClipBounds(800, 240, .25, true)).toEqual({ x: 600, y: 0, width: 200, height: 240 });
  });

  it("reveals positive and negative bars together around their true zero baseline", () => {
    const baseline = 150;
    const clip = chartClipBounds(800, 240, .5, false, baseline);
    expect(clip.y).toBe(75);
    expect(clip.y + clip.height).toBe(195);
    expect(chartClipBounds(800, 240, 0, true, baseline)).toEqual({ x: 0, y: baseline, width: 800, height: 0 });
    expect(chartClipBounds(800, 240, 1, true, baseline)).toEqual({ x: 0, y: 0, width: 800, height: 240 });
  });
});

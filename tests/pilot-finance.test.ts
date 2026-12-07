import { describe, expect, it } from "vitest";
import { axisCompact, cumulative } from "@/components/cockpit/pilot/pilot-finance";

describe("centre de pilotage — mini-résumé finances", () => {
  it("cumule le CA jour par jour", () => {
    expect(cumulative([100, 0, 250])).toEqual([100, 100, 350]);
    expect(cumulative([])).toEqual([]);
  });
  it("formate l'axe MAD à l'échelle adaptée, en chiffres latins", () => {
    expect(axisCompact(0)).toBe("0");
    expect(axisCompact(25_000)).toBe("25\u00A0k");
    expect(axisCompact(1_500_000)).toBe("1,5\u00A0M");
  });
});

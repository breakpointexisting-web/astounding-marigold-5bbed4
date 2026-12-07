import { describe, expect, it } from "vitest";
import { comparableRevenue, cumulativeRevenue } from "@/lib/cockpit/finance-series";

describe("comparaison des revenus cumulés", () => {
  it("compare le dernier jour à la même heure sans modifier les séries d'origine", () => {
    const previous = [100, 200, 400, 600];
    expect(cumulativeRevenue([50, 150, 200])).toEqual([50, 200, 400]);
    expect(comparableRevenue(previous, 3, 450)).toEqual([100, 300, 450]);
    expect(previous).toEqual([100, 200, 400, 600]);
  });
  it("omet le point partiel si le total à date est indisponible", () => {
    expect(comparableRevenue([100, 200, 400], 2)).toEqual([100]);
    expect(comparableRevenue([100, 200], 4)).toEqual([100, 300]);
    expect(comparableRevenue([], 4, 20)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { comparableRevenue, cumulativeRevenue, dailyFromCumulative, dayShare, periodHighlights } from "@/lib/cockpit/finance-series";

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

describe("exploration financière", () => {
  it("conserve le jour partiel, les corrections et les centimes sans compléter les jours absents", () => {
    expect(dailyFromCumulative(comparableRevenue([10.25, -2, 50], 3, 10))).toEqual([10.25, -2, 1.75]);
    expect(dailyFromCumulative(comparableRevenue([1, 2], 3))).toEqual([1, 2]);
    expect(dailyFromCumulative([])).toEqual([]);
  });
  it("ne calcule pas de part sur une base nulle ou négative", () => {
    expect(dayShare(0, 0)).toBeNull();
    expect(dayShare(1, -1)).toBeNull();
    expect(dayShare(-10, 100)).toBe(-0.1);
    expect(dayShare(0, 100)).toBe(0);
  });
  it("retient le premier maximum positif à égalité", () => {
    expect(periodHighlights([0, 10, -1, 10])).toEqual({ peak: 10, peakIndex: 1, positiveDays: 2 });
    expect(periodHighlights([0, -5]).peakIndex).toBe(-1);
  });
});

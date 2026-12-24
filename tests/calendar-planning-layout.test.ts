import { describe, expect, it } from "vitest";
import { calendarDayBounds, calendarRowGeometry, shiftCalendarWindow, shiftContinuousCalendarWindow } from "@/lib/calendar-planning-layout";
import { dateDuJourMaroc } from "@/lib/date-maroc";

describe("navigation du planning", () => {
  it("n'omet aucun jour quand la fenêtre atteint la fin du mois", () => {
    expect(shiftCalendarWindow(new Date(2026, 11, 25), 14, 1)).toEqual(new Date(2027, 0, 1));
    expect(shiftCalendarWindow(new Date(2027, 0, 1), 14, -1)).toEqual(new Date(2026, 11, 18));
    expect(shiftCalendarWindow(new Date(2028, 1, 27), 7, 1)).toEqual(new Date(2028, 2, 1));
    expect(shiftCalendarWindow(new Date(2028, 2, 1), 7, -1)).toEqual(new Date(2028, 1, 23));
  });
  it("garde des pistes distinctes pour trois réservations simultanées", () => {
    for (const compact of [false, true]) {
      const layout = calendarRowGeometry(3, compact);
      expect(layout.top(0)).toBeGreaterThanOrEqual(0);
      expect(layout.top(1)).toBeGreaterThan(layout.top(0) + layout.barHeight);
      expect(layout.top(2) + layout.barHeight).toBeLessThanOrEqual(layout.height);
    }
    expect(calendarRowGeometry(1, true, true).barHeight).toBe(44);
  });
  it("agrandit les cartes confortables sans comprimer le mode compact", () => {
    const comfort = calendarRowGeometry(1, false);
    const compact = calendarRowGeometry(1, true);
    expect(comfort.barHeight).toBe(36);
    expect(comfort.height).toBe(80);
    expect(compact.barHeight).toBe(26);
    expect(compact.height).toBe(56);
  });
  it("déplace une fenêtre entière entre deux mois ou deux années", () => {
    expect(shiftContinuousCalendarWindow(new Date(2026, 11, 27, 12), 7, 1)).toEqual(new Date(2027, 0, 3, 12));
    expect(shiftContinuousCalendarWindow(new Date(2027, 0, 3, 12), 7, -1)).toEqual(new Date(2026, 11, 27, 12));
    expect(shiftContinuousCalendarWindow(new Date(2028, 1, 27, 12), 7, 1)).toEqual(new Date(2028, 2, 5, 12));
  });
  it("délimite les jours marocains sans trou au passage de l'année et au changement d'heure", () => {
    for (const [year, month, day, expected] of [[2026, 11, 32, "2027-01-01"], [2026, 2, 22, "2026-03-22"]] as const) {
      const { start, end } = calendarDayBounds(year, month, day);
      expect(dateDuJourMaroc(start)).toBe(expected);
      expect(dateDuJourMaroc(end)).toBe(expected);
      expect(+calendarDayBounds(year, month, day + 1).start).toBe(+end + 1);
    }
  });
});

import { describe, expect, it } from "vitest";
import { calendarRowGeometry, shiftCalendarWindow } from "@/lib/calendar-planning-layout";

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
  });
});

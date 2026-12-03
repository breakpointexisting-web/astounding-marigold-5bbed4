import { describe, expect, it } from "vitest";
import { champsDatesReservation, datesDepuisDisponibilite } from "@/lib/reservation-dates";

describe("prefilling a reservation from availability", () => {
  it("carries both searched civil dates across months", () => {
    expect(datesDepuisDisponibilite({ from: "2026-12-31", to: "2027-01-02" })).toEqual({
      depart: "2026-12-31T12:00", retour: "2027-01-02T12:00",
    });
  });

  it("keeps a same-day rental on the selected date with a later return", () => {
    const fields = datesDepuisDisponibilite({ from: "2027-02-03", to: "2027-02-03" });
    expect(fields.depart).toBe("2027-02-03T12:00");
    expect(fields.retour).toBe("2027-02-03T13:00");
    expect(fields.retour > fields.depart).toBe(true);
  });

  it("keeps the existing default and edit behavior for other entry points", () => {
    const instant = new Date("2026-12-03T10:00:00Z");
    expect(champsDatesReservation(null, instant)).toEqual({ depart: "2026-12-03T12:00", retour: "2026-12-04T12:00" });
    expect(champsDatesReservation({ startDate: "2026-12-06T09:00:00Z", endDate: "2026-12-08T18:00:00Z" }, instant))
      .toEqual({ depart: "2026-12-06T09:00", retour: "2026-12-08T18:00" });
  });
});

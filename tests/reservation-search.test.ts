import { describe, expect, it } from "vitest";
import { parseReservationSearch, reservationOverlapsDay, reservationSearchDay } from "@/lib/cockpit/reservation-search";

describe("recherche de réservations par jour marocain", () => {
  it("reconnaît les dates valides, invalides et incomplètes sans confondre une plaque", () => {
    expect(parseReservationSearch("03/11/2026")).toEqual({ kind: "date", day: { annee: 2026, mois: 11, jour: 3 } });
    expect(parseReservationSearch("29/02/2024").kind).toBe("date");
    expect(parseReservationSearch("29/02/2025").kind).toBe("invalid-date");
    expect(parseReservationSearch("31/04/2026").kind).toBe("invalid-date");
    expect(parseReservationSearch("03/11/").kind).toBe("incomplete-date");
    expect(parseReservationSearch("34567-A-8")).toEqual({ kind: "text", text: "34567-A-8" });
  });
  it("inclut tout chevauchement du jour, départ et retour compris, sans inclure le lendemain", () => {
    const query = parseReservationSearch("03/11/2026");
    if (query.kind !== "date") throw new Error("date attendue");
    const { start, end } = reservationSearchDay(query.day);
    const civil = new Intl.DateTimeFormat("fr-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" });
    expect(civil.format(start)).toBe("2026-11-03");
    expect(civil.format(new Date(+start - 1))).toBe("2026-11-02");
    expect(civil.format(end)).toBe("2026-11-04");
    expect(civil.format(new Date(+end - 1))).toBe("2026-11-03");
    const overlaps = (a: string, b: string) => reservationOverlapsDay(a, b, query.day);
    expect(overlaps("2026-11-02T10:00:00Z", "2026-11-04T10:00:00Z")).toBe(true);
    expect(overlaps(start.toISOString(), start.toISOString())).toBe(true);
    expect(overlaps("2026-11-02T10:00:00Z", start.toISOString())).toBe(true);
    expect(overlaps(end.toISOString(), "2026-11-04T12:00:00Z")).toBe(false);
    expect(overlaps("2026-11-02T10:00:00Z", new Date(+start - 1).toISOString())).toBe(false);
    expect(overlaps("invalide", end.toISOString())).toBe(false);
  });
});

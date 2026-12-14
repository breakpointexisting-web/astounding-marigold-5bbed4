import { describe, expect, it } from "vitest";
import { instantEnMaroc } from "@/lib/date-maroc";
import { layoutFleetPlanning, planningMonday, planningWindow, type PlanningCalendar, type PlanningVehicle } from "@/lib/cockpit/fleet-planning";

const vehicle: PlanningVehicle = { id: "a", plate: "123-A-1", brand: "Dacia", model: "Logan", status: "available" };
const now = new Date("2026-12-29T13:00:00Z");
const { keys } = planningWindow(now, 0);
const range = (from: string, to: string) => ({ startDate: `${from}T12:00:00Z`, endDate: `${to}T12:00:00Z` });
function event(id: string, status: string, from: string, to: string): PlanningCalendar["events"][number] {
  return { id, status, ...range(from, to), reference: id, vehicle, client: { name: "Test" } };
}

describe("dashboard fleet planning", () => {
  it("slides the rolling week in Casablanca and requests both boundary months", () => {
    expect(keys).toEqual(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]);
    expect(planningWindow(now, 0).months).toEqual(["2026-12", "2027-01"]);
    expect(planningWindow(now, 1).keys[0]).toBe("2027-01-05");
    expect(planningWindow(new Date("2026-12-31T23:05:00Z"), 0).months).toContain("2026-12");
  });

  it("anchors both dashboard views to Monday in Casablanca, including across a year boundary", () => {
    expect(planningWindow(planningMonday(now), 0).keys).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
    const midnight = instantEnMaroc({ annee: 2027, mois: 1, jour: 4 });
    expect(planningWindow(planningMonday(new Date(+midnight - 1)), 0).keys[0]).toBe("2026-12-28");
    expect(planningWindow(planningMonday(midnight), 0).keys[0]).toBe("2027-01-04");
  });

  it("deduplicates month results and keeps overlapping rentals in separate lanes", () => {
    const across = event("A", "confirmed", "2026-12-28", "2027-01-02");
    const pending = event("B", "pending", "2027-01-01", "2027-01-01");
    const [row] = layoutFleetPlanning([vehicle], { events: [across, across, pending], blocks: [] }, keys, keys[0]);
    expect(row.overlap).toBe(true);
    expect(row.segments).toMatchObject([
      // Départ (28/12) passé sans remise des clés : « Départ en retard », jamais « Départ prévu ».
      { id: "A", start: 0, end: 4, lane: 0, tone: "departure_late", departure: false, returnDue: true, clippedStart: true },
      { id: "B", start: 3, end: 3, lane: 1, tone: "pending", departure: true, returnDue: true },
      { tone: "free", start: 5, end: 6 },
    ]);
  });

  it("distinguishes overdue time from the scheduled rental and does not mark past gaps as available", () => {
    const [row] = layoutFleetPlanning([{ ...vehicle, status: "rented" }], {
      events: [event("A", "active", "2026-12-29", "2026-12-30")], blocks: [],
    }, keys, "2027-01-01");
    expect(row.segments).toMatchObject([
      { id: "A", reservationId: "A", start: 0, end: 1, tone: "rented" },
      { id: "late-A", reservationId: "A", start: 2, end: 3, tone: "overdue", to: "2026-12-30" },
      { start: 4, end: 6, tone: "unavailable" },
    ]);
    expect(row.segments[2].reservationId).toBeUndefined();
    const [past] = layoutFleetPlanning([vehicle], { events: [], blocks: [] }, keys, "2027-01-05");
    expect(past.segments).toHaveLength(0);
  });

  it("marks a departure late after its time on the same day", () => {
    const calendar = { events: [event("today", "confirmed", keys[0], keys[1])], blocks: [] };
    const [due] = layoutFleetPlanning([vehicle], calendar, keys, keys[0], "2026-12-29T12:00:00Z");
    const [late] = layoutFleetPlanning([vehicle], calendar, keys, keys[0], "2026-12-29T12:01:00Z");
    expect(due.segments.find(segment => segment.id === "today")?.tone).toBe("departure_due");
    expect(late.segments.find(segment => segment.id === "today")?.tone).toBe("departure_late");
  });

  it("shows an open immobilisation and does not mark a maintenance vehicle available", () => {
    const [row] = layoutFleetPlanning([{ ...vehicle, status: "maintenance" }], { events: [],
      blocks: [{ id: "X", reference: "Dossier", vehicle, ...range("2026-12-31", "2027-01-04"), openEnded: true }],
    }, keys, keys[0]);
    expect(row.segments.every(segment => !segment.reservationId)).toBe(true);
    expect(row.segments).toMatchObject([
      { tone: "unavailable", start: 0, end: 1 },
      { tone: "unavailable", start: 2, end: 6, to: undefined },
    ]);
  });
});

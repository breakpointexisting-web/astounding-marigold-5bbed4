import { describe, expect, it } from "vitest";
import { projectMobileDay } from "@/lib/cockpit/mobile-planning";
import { layoutFleetPlanning, planningWindow, type PlanningCalendar, type PlanningVehicle } from "@/lib/cockpit/fleet-planning";

const vehicle: PlanningVehicle = { id: "a", brand: "Dacia", model: "Logan", plate: "123-A-1", status: "available" };
const now = new Date("2026-12-29T12:00:00Z");
const { keys } = planningWindow(now, 0);
const event = (id: string, status: string, from: string, to: string): PlanningCalendar["events"][number] => ({ id, status, startDate: `${from}T12:00:00Z`, endDate: `${to}T12:00:00Z`, reference: id, vehicle, client: { name: "Test" } });

describe("projection mobile du planning", () => {
  it("conserve les chevauchements et distingue départs, retours et locations en cours", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", keys[0], keys[3]), event("B", "confirmed", keys[1], keys[1])], blocks: [] }, keys, keys[0]);
    const day = projectMobileDay(rows, keys, 1);
    expect(day.departures.map(x => x.segment.id)).toContain("B");
    expect(day.returns.map(x => x.segment.id)).toContain("B");
    expect(day.ongoing.map(x => x.segment.id)).toContain("A");
    expect(rows[0].overlap).toBe(true);
  });
  it("ne transforme pas une réservation antérieure en nouveau départ", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", "2026-12-28", keys[2])], blocks: [] }, keys, keys[0]);
    expect(projectMobileDay(rows, keys, 0).departures).toHaveLength(0);
    expect(projectMobileDay(rows, keys, 2).returns.map(x => x.segment.id)).toEqual(["A"]);
  });
  it("conserve une immobilisation sans annoncer une disponibilité", () => {
    const rows = layoutFleetPlanning([{ ...vehicle, status: "maintenance" }], { events: [], blocks: [{ id: "X", reference: "X", vehicle, startDate: `${keys[1]}T12:00:00Z`, endDate: `${keys[6]}T12:00:00Z`, openEnded: true }] }, keys, keys[0]);
    expect(projectMobileDay(rows, keys, 2).unavailable.some(x => x.segment.id === "block-X")).toBe(true);
    expect(projectMobileDay(rows, keys, 7).unavailable).toHaveLength(0);
  });
  it("ne présente pas les cases libres comme des événements ou une preuve de disponibilité", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [], blocks: [] }, keys, keys[0]);
    expect(Object.values(projectMobileDay(rows, keys, 0)).flat()).toEqual([]);
    expect(Object.values(projectMobileDay([], keys, 0)).flat()).toEqual([]);
  });
  it("conserve un retour en retard sans le présenter comme un nouveau retour du jour", () => {
    const rows = layoutFleetPlanning([vehicle], { events: [event("A", "active", "2026-12-20", "2026-12-28")], blocks: [] }, keys, keys[0]);
    const day = projectMobileDay(rows, keys, 0);
    expect(day.late.some(x => x.segment.id === "late-A")).toBe(true);
    expect(day.returns).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { ganttLegendCounts, ganttLegendKey, isRangeFree, layoutFleetPlanning, orderGanttRows, planningWindow } from "@/lib/cockpit/fleet-planning";

const now = new Date("2026-12-07T10:00:00Z");
const { keys } = planningWindow(now, 0);
const demo = buildDemoPlanning(now);
const rows = layoutFleetPlanning(demo.vehicles, demo.calendar, keys, keys[0]);

describe("Gantt du planning — règles", () => {
  it("conserve l'identité et la version de la photo pour chaque véhicule", () => {
    const vehicle = { ...demo.vehicles[0], updatedAt: "2026-12-07T10:00:00.000Z" };
    const [row] = layoutFleetPlanning([vehicle], demo.calendar, keys, keys[0]);
    expect(row).toMatchObject({ brand: vehicle.brand, model: vehicle.model, updatedAt: vehicle.updatedAt });
  });

  it("ne colore jamais la norme : « free » n'a pas de famille de légende", () => {
    expect(ganttLegendKey("free")).toBeNull();
    expect(ganttLegendKey("overdue")).toBe("late");
    expect(ganttLegendKey("departure_due")).toBe("pending");
  });

  it("compte les véhicules par famille de légende (un véhicule compté une fois par famille)", () => {
    const counts = ganttLegendCounts(rows);
    expect(counts.late).toBeGreaterThanOrEqual(1);
    for (const value of Object.values(counts)) expect(value).toBeLessThanOrEqual(rows.length);
  });

  it("refuse une plage qui chevauche une réservation ou un jour indisponible", () => {
    const busy = rows.find(row => row.segments.some(s => s.tone === "rented"))!;
    const segment = busy.segments.find(s => s.tone === "rented")!;
    expect(isRangeFree(busy, segment.start, segment.end)).toBe(false);
    const free = rows.find(row => row.segments.every(s => s.tone === "free"));
    if (free) expect(isRangeFree(free, 0, keys.length - 1)).toBe(true);
  });

  it("garde les 8 plus urgents de toute la flotte, groupés par catégorie, retard d'abord", () => {
    const groups = orderGanttRows(rows, 0, 8);
    const shown = groups.flatMap(g => g.rows);
    expect(shown).toHaveLength(8);
    const late = rows.find(row => row.segments.some(s => s.tone === "overdue"))!;
    expect(shown.map(r => r.id)).toContain(late.id);
    const order = groups.map(g => g.category);
    expect(order).toEqual([...order].sort((a, b) => ["Citadine", "SUV", "Premium"].indexOf(a ?? "") - ["Citadine", "SUV", "Premium"].indexOf(b ?? "")));
    expect(orderGanttRows(rows, 0).flatMap(g => g.rows)).toHaveLength(rows.length);
  });
});

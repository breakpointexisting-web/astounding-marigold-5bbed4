import { describe, expect, it } from "vitest";
import { filterPlanningVehicles } from "@/components/cockpit/fleet-planning";
import { isRangeFree, layoutFleetPlanning, planningWindow } from "@/lib/cockpit/fleet-planning";

const { keys } = planningWindow(new Date("2026-12-29T10:00:00Z"), 0);
const vehicle = { id: "1", plate: "12345-أ-6", brand: "Dacia", model: "Logan", status: "available" };
const booking = {
  id: "a", reference: "RES-01", vehicle, client: { name: "Amélie" }, status: "confirmed",
  startDate: "2026-12-28T10:00:00Z", endDate: "2026-12-30T08:00:00Z",
};
const rows = layoutFleetPlanning([vehicle, { ...vehicle, id: "2", plate: "54321-ب-6" }], {
  events: [booking, { ...booking, id: "b", reference: "RES-02", client: { name: "Atlas" },
    startDate: "2026-12-30T16:00:00Z", endDate: "2027-01-07T10:00:00Z" }],
  blocks: [],
}, keys, keys[0]);

describe("Fleet planning filters", () => {
  it("keeps the other customer's occupancy and both turnover lanes when filtering by client and delay", () => {
    const { filteredRows, counts, total } = filterPlanningVehicles(rows, "amelie", "late", "fr");
    expect(total).toBe(1);
    expect(counts).toMatchObject({ late: 1, reserved: 1 });
    expect(filteredRows).toHaveLength(1);
    expect(filteredRows[0].lanes).toBe(2);
    expect(filteredRows[0].segments[1]).toMatchObject({ reference: "RES-02", clippedEnd: true });
    expect(isRangeFree(filteredRows[0], 2, 6)).toBe(false);
  });

  it("counts vehicles matching the plate even when the selected status has no results", () => {
    const result = filterPlanningVehicles(rows, "54321-ب-6", "reserved", "ar");
    expect(result.total).toBe(1);
    expect(result.counts.reserved).toBe(0);
    expect(result.filteredRows).toEqual([]);
  });
});

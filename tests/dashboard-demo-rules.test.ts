import { expect, it } from "vitest";
import { DEMO_VEHICLES, buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
const snapshot = buildDemoSnapshot();
const get = (id: string) => snapshot.kpis.find(k => k.id === id)!;
it("calcule l’occupation sur le parc utilisable", () => expect(get("occupancy").value).toBe(Math.round(300 / 13)));
it("calcule la disponibilité sur tout le parc", () => expect(get("available").availabilityRate).toBe(Math.round(1000 / 14)));
it("répartit chaque véhicule dans le parc", () => {
  expect(new Set(DEMO_VEHICLES.map(v => v.plate)).size).toBe(14);
  expect(snapshot.fleet.reduce((n,v) => n + v.count, 0)).toBe(DEMO_VEHICLES.length);
});

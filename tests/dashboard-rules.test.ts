import { describe, expect, it } from "vitest";
import { availabilityRate, occupancyRate } from "@/lib/cockpit/dashboard-cockpit";
import { buildDemoPlanning, buildDemoSnapshot, DEMO_UNBILLED, DEMO_VEHICLES } from "@/lib/cockpit/dashboard-demo";
import {
  duplicatePlates,
  fleetStatusSum,
  immobilizedCount,
  normalizeVehicleName,
  reservationDisplayStatus,
  statusesMatchFleet,
} from "@/lib/cockpit/fleet-rules";
import { freeVehiclesOn, layoutFleetPlanning, planningWindow } from "@/lib/cockpit/fleet-planning";

const now = new Date("2026-12-07T10:00:00Z");
const snapshot = buildDemoSnapshot({}, now);
const fleetSize = DEMO_VEHICLES.length;
const count = (id: string) => snapshot.fleet.find((slice) => slice.id === id)?.count ?? 0;

describe("Règle 1 — occupation = loués ÷ (flotte − immobilisés)", () => {
  it("calcule 3 ÷ (14 − 1) = 23 % et l'expose avec son dénominateur", () => {
    expect(occupancyRate({ rented: 3, maintenance: 1, total: 14 })).toBe(23);
    const kpi = snapshot.kpis.find((k) => k.id === "occupancy")!;
    expect(kpi.value).toBe(occupancyRate({ rented: count("rented"), maintenance: immobilizedCount(snapshot.fleet), total: fleetSize }));
    expect(kpi.occupiedCount).toBe(3);
    expect(kpi.usableVehicles).toBe(fleetSize - immobilizedCount(snapshot.fleet));
    expect(kpi.compareLabel?.fr).toBe("3 loués sur 13 véhicules utilisables");
  });
  it("exclut aussi les véhicules hors service du dénominateur", () => {
    expect(occupancyRate({ rented: 3, maintenance: 1, outOfService: 1, total: 14 })).toBe(25);
    expect(occupancyRate({ rented: 0, maintenance: 2, total: 2 })).toBe(0);
  });
});

describe("Règle 2 — disponibilité = disponibles ÷ flotte", () => {
  it("calcule 10 ÷ 14 = 71 % sur la flotte totale", () => {
    expect(availabilityRate({ available: 10, total: 14 })).toBe(71);
    const kpi = snapshot.kpis.find((k) => k.id === "available")!;
    expect(kpi.value).toBe(count("available"));
    expect(kpi.availabilityRate).toBe(availabilityRate({ available: count("available"), total: fleetSize }));
    expect(availabilityRate({ available: 3, total: 0 })).toBe(0);
  });
});

describe("Règle 3 — somme des statuts = taille de la flotte", () => {
  it("retrouve exactement 14 véhicules dans la répartition", () => {
    expect(fleetStatusSum(snapshot.fleet)).toBe(14);
    expect(statusesMatchFleet(snapshot.fleet, fleetSize)).toBe(true);
    expect(statusesMatchFleet(snapshot.fleet, fleetSize + 1)).toBe(false);
    expect({ rented: count("rented"), maintenance: count("maintenance"), available: count("available") })
      .toEqual({ rented: 3, maintenance: 1, available: 10 });
  });
});

describe("Règle 4 — un départ passé sans remise des clés n'est jamais « Départ prévu »", () => {
  const today = "2026-12-07";
  it("affiche « Départ en retard » tant que le retour prévu n'est pas passé", () => {
    expect(reservationDisplayStatus({ status: "confirmed", startKey: "2026-10-30", endKey: "2026-12-30" }, today)).toBe("departure_late");
    expect(reservationDisplayStatus({ status: "pending", startKey: "2026-12-06", endKey: "2026-12-09" }, today)).toBe("departure_late");
  });
  it("affiche « Non présenté » quand départ et retour sont passés", () => {
    expect(reservationDisplayStatus({ status: "confirmed", startKey: "2026-11-01", endKey: "2026-11-05" }, today)).toBe("no_show");
  });
  it("garde « Départ prévu » le jour même et « Réservée » pour l'avenir", () => {
    expect(reservationDisplayStatus({ status: "confirmed", startKey: today, endKey: "2026-12-10" }, today)).toBe("departure_due");
    expect(reservationDisplayStatus({ status: "confirmed", startKey: "2026-12-09", endKey: "2026-12-10" }, today)).toBe("reserved");
    expect(reservationDisplayStatus({ status: "active", startKey: "2026-11-01", endKey: "2026-11-12" }, today)).toBe("overdue");
  });
  it("applique la règle dans le planning de démonstration (30 oct. → 30 déc.)", () => {
    const { vehicles, calendar } = buildDemoPlanning(now);
    const { keys } = planningWindow(now, 0);
    const rows = layoutFleetPlanning(vehicles, calendar, keys, keys[0]);
    const peugeot = rows.find((row) => row.vehicle === "Peugeot 208")!;
    expect(peugeot.segments[0]).toMatchObject({ tone: "departure_late", clippedStart: true, clippedEnd: true });
    expect(rows.flatMap((row) => row.segments).some((s) => s.tone === "departure_due" && s.start === 0)).toBe(false);
  });
});

describe("Données de démo normalisées et cohérentes", () => {
  it("normalise marque et modèle dans une seule casse", () => {
    expect(normalizeVehicleName("HYUNDAI", "Tucson").label).toBe("Hyundai Tucson");
    expect(normalizeVehicleName("hyundai", "TUCSON").label).toBe("Hyundai Tucson");
    expect(normalizeVehicleName("bmw", "Série 3").label).toBe("BMW Série 3");
    expect(normalizeVehicleName("Hyundai", "i10").label).toBe("Hyundai i10");
    for (const v of DEMO_VEHICLES) expect(normalizeVehicleName(v.brand, v.model).label).toBe(`${v.brand} ${v.model}`);
  });
  it("n'a aucune plaque en doublon et trois catégories seulement", () => {
    expect(duplicatePlates(DEMO_VEHICLES.map((v) => v.plate))).toEqual([]);
    expect(duplicatePlates(["78901-G-3", "78901 G 3", "12345-A-6"])).toEqual(["78901G3"]);
    expect(new Set(DEMO_VEHICLES.map((v) => v.category))).toEqual(new Set(["Citadine", "SUV", "Premium"]));
  });
  it("garde les totaux affichés : 25 dossiers non facturés = 148 367 MAD, 1 retard de 25 j", () => {
    expect(snapshot.unbilledReservations).toEqual(DEMO_UNBILLED);
    expect(DEMO_UNBILLED).toEqual({ count: 25, amount: 148_367 });
    expect(snapshot.kpis.find((k) => k.id === "unpaid")).toMatchObject({ value: 0, unpaidCount: 0 });
    const late = snapshot.movements.returns.filter((r) => r.offsetDays < 0);
    expect(late).toHaveLength(1);
    expect(late[0].offsetDays).toBe(-25);
    expect(snapshot.actions).toHaveLength(8);
  });
  it("calcule le CA du mois comme la somme de sa série journalière", () => {
    const revenue = snapshot.kpis.find((k) => k.id === "revenue")!;
    expect(revenue.spark!.reduce((s, v) => s + v, 0)).toBe(revenue.value);
    expect(revenue.prevSpark!.reduce((s, v) => s + v, 0)).toBe(revenue.prevTotal);
  });
  it("compte les véhicules libres d'un jour à partir du même planning", () => {
    const { vehicles, calendar } = buildDemoPlanning(now);
    const { keys } = planningWindow(now, 0);
    const rows = layoutFleetPlanning(vehicles, calendar, keys, keys[0]);
    // Aujourd'hui : les 10 disponibles moins la Peugeot 208 (départ en retard) = 9 libres.
    expect(freeVehiclesOn(rows, 0)).toBe(9);
    expect(freeVehiclesOn(rows, 1)).toBeLessThanOrEqual(10);
  });
});

import { describe, expect, it } from "vitest";
import {
  RESERVATION_STATUS,
  RESERVATION_STATUS_CHART_COLORS,
  buildReservationsByStatus,
} from "@/lib/constants";

/* ============================================================
   Donut « Réservations par statut » du tableau de bord —
   remplace l'ancien bloc « Flotte par catégorie ».
   Ces tests fixent le contrat de forme de /api/dashboard :
   tous les statuts du cycle de vie, dans l'ordre canonique,
   même ceux à 0 (la légende reste complète et stable).
   ============================================================ */

describe("Réservations par statut — palette du donut", () => {
  it("couvre exactement les statuts du cycle de vie", () => {
    expect(Object.keys(RESERVATION_STATUS_CHART_COLORS).sort()).toEqual(
      Object.keys(RESERVATION_STATUS).sort()
    );
  });

  it("utilise une couleur distincte par statut (donut lisible)", () => {
    const colors = Object.values(RESERVATION_STATUS_CHART_COLORS);
    expect(new Set(colors).size).toBe(colors.length);
  });

  it("référence des variables CSS du thème (jamais de couleur en dur)", () => {
    for (const color of Object.values(RESERVATION_STATUS_CHART_COLORS)) {
      expect(color).toMatch(/^var\(--[a-z0-9-]+\)$/);
    }
  });
});

describe("Réservations par statut — construction de la répartition", () => {
  it("liste tous les statuts dans l'ordre canonique, même absents des comptes", () => {
    const byStatus = buildReservationsByStatus(new Map([["pending", 3], ["active", 1]]));
    expect(byStatus).toEqual([
      { status: "pending", count: 3 },
      { status: "confirmed", count: 0 },
      { status: "active", count: 1 },
      { status: "completed", count: 0 },
      { status: "cancelled", count: 0 },
      { status: "no_show", count: 0 },
    ]);
  });

  it("accepte un objet de comptage simple (aperçu démo)", () => {
    const byStatus = buildReservationsByStatus({ completed: 12, cancelled: 2 });
    expect(byStatus.find((s) => s.status === "completed")?.count).toBe(12);
    expect(byStatus.find((s) => s.status === "cancelled")?.count).toBe(2);
    expect(byStatus.find((s) => s.status === "pending")?.count).toBe(0);
  });

  it("ignore les statuts inconnus (base corrompue → donut sain)", () => {
    const byStatus = buildReservationsByStatus(new Map([["active", 2], ["zombie", 99]]));
    // Cast string : par construction, « zombie » ne peut pas figurer dans le
    // type de sortie — c'est précisément ce que vérifie ce test.
    expect(byStatus.some((s) => (s.status as string) === "zombie")).toBe(false);
    expect(byStatus.reduce((sum, s) => sum + s.count, 0)).toBe(2);
  });

  it("renvoie une répartition vide mais complète sans réservation", () => {
    const byStatus = buildReservationsByStatus(new Map());
    expect(byStatus).toHaveLength(6);
    expect(byStatus.every((s) => s.count === 0)).toBe(true);
  });
});

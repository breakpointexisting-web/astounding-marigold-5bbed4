import { describe, expect, it } from "vitest";
import {
  finEffectiveImmobilisation,
  periodesSeChevauchent,
  STATUTS_RESERVATION_A_SURVEILLER,
  STATUT_VEHICULE_IMMOBILISE,
} from "@/lib/sinistres/immobilisation";

describe("phase 4.1 — immobilisation et réservations", () => {
  it("emploie le statut flotte existant sans ajouter un état concurrent", () => {
    expect(STATUT_VEHICULE_IMMOBILISE).toBe("out_of_service");
  });

  it("alerte uniquement les réservations opérationnelles", () => {
    expect(STATUTS_RESERVATION_A_SURVEILLER).toEqual(["pending", "confirmed", "active"]);
    expect(STATUTS_RESERVATION_A_SURVEILLER).not.toContain("cancelled" as never);
  });

  it("détecte les chevauchements aux bornes", () => {
    expect(periodesSeChevauchent(
      { debut: "2026-10-10", fin: "2026-10-14" },
      { debut: "2026-10-14", fin: "2026-10-20" },
    )).toBe(true);
    expect(periodesSeChevauchent(
      { debut: "2026-10-01", fin: "2026-10-09" },
      { debut: "2026-10-10", fin: "2026-10-20" },
    )).toBe(false);
  });

  it("considère une immobilisation sans fin comme ouverte", () => {
    expect(periodesSeChevauchent(
      { debut: "2027-01-01", fin: "2027-01-03" },
      { debut: "2026-10-05", fin: null },
    )).toBe(true);
  });

  it("privilégie la fin réelle pour l'affichage du calendrier", () => {
    expect(finEffectiveImmobilisation({
      immobilisationFinPrevue: "2026-10-20",
      immobilisationFinReelle: "2026-10-18",
    })).toBe("2026-10-18");
  });
});

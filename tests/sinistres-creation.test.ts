// =============================================================================
// Tests de src/lib/sinistres/creation.ts — validation de POST /api/sinistres.
//
// Le module est partagé entre la route et le formulaire : ces tests couvrent
// le contrat exact de la création (champs exigés, aseptisation, montants).
// =============================================================================

import { describe, expect, it } from "vitest";
import {
  MONTANT_MAX,
  normaliserCreationSinistre,
  RESPONSABILITES_CREATION_VALIDES,
  STATUT_INITIAL,
  TYPES_CREATION_VALIDES,
} from "@/lib/sinistres/creation";
import { RESPONSABILITES, TYPES_SINISTRE } from "@/lib/sinistres/declaration";

// Date de référence fixe : les contrôles « pas dans le futur » sont déterministes.
const MAINTENANT = new Date("2026-10-05T12:00:00.000Z");

const BASE = {
  vehicleId: "veh-1",
  dateHeure: "2026-10-04T09:30",
  type: "collision",
  ville: "Casablanca",
};

describe("référentiels de création", () => {
  it("réutilise le vocabulaire du module déclaration (aucune duplication)", () => {
    expect(TYPES_CREATION_VALIDES).toEqual(TYPES_SINISTRE.map((t) => t.id));
    expect(RESPONSABILITES_CREATION_VALIDES).toEqual(RESPONSABILITES.map((r) => r.id));
    expect(STATUT_INITIAL).toBe("brouillon");
  });
});

describe("payload minimal valide", () => {
  it("passe avec les 4 champs obligatoires et applique les défauts", () => {
    const r = normaliserCreationSinistre(BASE, MAINTENANT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.vehicleId).toBe("veh-1");
    expect(r.donnees.dateHeure.toISOString()).toBe(new Date("2026-10-04T09:30").toISOString());
    expect(r.donnees.type).toBe("collision");
    expect(r.donnees.ville).toBe("Casablanca");
    // Défauts d'un dossier qui vient d'être ouvert.
    expect(r.donnees.responsabilite).toBe("a_determiner");
    expect(r.donnees.blesses).toBe(false);
    expect(r.donnees.pvPolice).toBe(false);
    expect(r.donnees.constatAmiable).toBe(false);
    expect(r.donnees.franchise).toBe(0);
    expect(r.donnees.montantEstime).toBe(0);
    expect(r.donnees.montantChargeClient).toBe(0);
    expect(r.donnees.assureurId).toBeNull();
    expect(r.donnees.description).toBeNull();
  });
});

describe("champs obligatoires", () => {
  it("refuse un corps non-objet", () => {
    expect(normaliserCreationSinistre(null, MAINTENANT).ok).toBe(false);
    expect(normaliserCreationSinistre("x", MAINTENANT).ok).toBe(false);
  });

  it("exige le véhicule", () => {
    const r = normaliserCreationSinistre({ ...BASE, vehicleId: "  " }, MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "Le véhicule est obligatoire." });
  });

  it("exige une date/heure valide", () => {
    expect(normaliserCreationSinistre({ ...BASE, dateHeure: "" }, MAINTENANT).ok).toBe(false);
    expect(normaliserCreationSinistre({ ...BASE, dateHeure: "pas-une-date" }, MAINTENANT).ok).toBe(false);
  });

  it("refuse une date dans le futur (au-delà de la tolérance horloge)", () => {
    const r = normaliserCreationSinistre({ ...BASE, dateHeure: "2026-10-06T00:00" }, MAINTENANT);
    expect(r).toEqual({ ok: false, erreur: "La date du sinistre ne peut pas être dans le futur." });
  });

  it("accepte une date à quelques minutes près (saisie sur place)", () => {
    const r = normaliserCreationSinistre({ ...BASE, dateHeure: "2026-10-05T12:05" }, MAINTENANT);
    expect(r.ok).toBe(true);
  });

  it("exige un type connu du référentiel", () => {
    expect(normaliserCreationSinistre({ ...BASE, type: "meteorite" }, MAINTENANT).ok).toBe(false);
    expect(normaliserCreationSinistre({ ...BASE, type: "" }, MAINTENANT).ok).toBe(false);
  });

  it("exige la ville, espaces seuls refusés", () => {
    expect(normaliserCreationSinistre({ ...BASE, ville: "   " }, MAINTENANT).ok).toBe(false);
  });
});

describe("aseptisation", () => {
  it("tronque et nettoie les textes, conserve le contenu utile", () => {
    const r = normaliserCreationSinistre(
      { ...BASE, ville: "  Casablanca  ", conducteurNom: "  Yassine El Amrani  ", description: "  Choc arrière.  " },
      MAINTENANT
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.conducteurNom).toBe("Yassine El Amrani");
    expect(r.donnees.description).toBe("Choc arrière.");
  });

  it("responsabilité inconnue retombe sur « à déterminer », jamais d'erreur", () => {
    const r = normaliserCreationSinistre({ ...BASE, responsabilite: "coupable-sur-le-champ" }, MAINTENANT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.responsabilite).toBe("a_determiner");
  });

  it("conserve une responsabilité valide", () => {
    const r = normaliserCreationSinistre({ ...BASE, responsabilite: "non_responsable" }, MAINTENANT);
    expect(r.ok && r.donnees.responsabilite).toBe("non_responsable");
  });

  it("sans PV, le numéro et l'autorité ne partent pas en base", () => {
    const r = normaliserCreationSinistre(
      { ...BASE, pvPolice: false, pvNumero: "123/2026", pvAutorite: "Gendarmerie" },
      MAINTENANT
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.pvNumero).toBeNull();
    expect(r.donnees.pvAutorite).toBeNull();
  });

  it("avec PV, le numéro et l'autorité sont conservés", () => {
    const r = normaliserCreationSinistre(
      { ...BASE, pvPolice: true, pvNumero: "123/2026", pvAutorite: "Police Casa" },
      MAINTENANT
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.pvNumero).toBe("123/2026");
    expect(r.donnees.pvAutorite).toBe("Police Casa");
  });
});

describe("montants", () => {
  it("accepte nombres et chaînes, arrondit au centime", () => {
    const r = normaliserCreationSinistre(
      { ...BASE, montantEstime: "12345.678", franchise: 2000, montantChargeClient: "0" },
      MAINTENANT
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.donnees.montantEstime).toBe(12345.68);
    expect(r.donnees.franchise).toBe(2000);
    expect(r.donnees.montantChargeClient).toBe(0);
  });

  it("tolère la virgule décimale saisie sur mobile", () => {
    const r = normaliserCreationSinistre({ ...BASE, montantEstime: "1500,50" }, MAINTENANT);
    expect(r.ok && r.donnees.montantEstime).toBe(1500.5);
  });

  it("refuse négatif, NaN et montants démesurés", () => {
    expect(normaliserCreationSinistre({ ...BASE, montantEstime: -1 }, MAINTENANT).ok).toBe(false);
    expect(normaliserCreationSinistre({ ...BASE, franchise: "abc" }, MAINTENANT).ok).toBe(false);
    expect(normaliserCreationSinistre({ ...BASE, montantChargeClient: MONTANT_MAX + 1 }, MAINTENANT).ok).toBe(false);
  });

  it("chaîne vide = champ non renseigné (0 en base)", () => {
    const r = normaliserCreationSinistre({ ...BASE, montantEstime: "" }, MAINTENANT);
    expect(r.ok && r.donnees.montantEstime).toBe(0);
  });
});

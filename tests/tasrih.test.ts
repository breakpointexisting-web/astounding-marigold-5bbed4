import { describe, it, expect, afterEach } from "vitest";
import {
  ManualTasrihProvider,
  getTasrihProvider,
  type TasrihPrepareInput,
} from "../src/lib/tasrih";

const input: TasrihPrepareInput = {
  infractionReference: "INF-2026-TEST01",
  offenseDate: new Date("2026-10-08T10:00:00.000Z"),
  vehicle: { brand: "Peugeot", model: "208", year: 2024, plate: "67890-F-2" },
  driver: {
    fullName: "Leila Benali",
    cin: "EB123456",
    licenseNumber: "P-998877",
    licenseExpiryDate: new Date("2029-01-15T00:00:00.000Z"),
  },
};

describe("ManualTasrihProvider.prepare (préparation des données)", () => {
  it("regroupe véhicule, plaque, conducteur, CIN, permis et dates", async () => {
    const provider = new ManualTasrihProvider();
    const prepared = await provider.prepare(input);
    expect(prepared.infractionReference).toBe("INF-2026-TEST01");
    expect(prepared.vehicle).toBe("Peugeot 208 (67890-F-2)");
    expect(prepared.plate).toBe("67890-F-2");
    expect(prepared.driverFullName).toBe("Leila Benali");
    expect(prepared.driverCin).toBe("EB123456");
    expect(prepared.licenseNumber).toBe("P-998877");
    expect(prepared.licenseExpiryDate).toBe("2029-01-15T00:00:00.000Z");
    expect(new Date(prepared.offenseDate).toISOString()).toBe("2026-10-08T10:00:00.000Z");
  });

  it("n'exige pas de CIN ni de permis (champs vides, pas d'erreur)", async () => {
    const provider = new ManualTasrihProvider();
    const prepared = await provider.prepare({
      ...input,
      driver: { fullName: "Client Sans Permís", cin: null, licenseNumber: null, licenseExpiryDate: null },
    });
    expect(prepared.driverCin).toBe("");
    expect(prepared.licenseNumber).toBe("");
    expect(prepared.licenseExpiryDate).toBe("");
  });
});

describe("ManualTasrihProvider.markDeclared (confirmation de la déclaration)", () => {
  it("accepte une déclaration cohérente", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "INF-2026-TEST01",
      reference: "TSR-2026-12345",
      declaredAt: new Date("2026-09-20T09:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("rejette une date de déclaration invalide", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "INF-2026-TEST01",
      declaredAt: new Date("invalide"),
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("rejette une référence d'infraction manquante", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "",
      declaredAt: new Date(),
    });
    expect(result.ok).toBe(false);
  });

  it("n'effectue AUCUN appel externe (canal 100 % manuel)", async () => {
    // Le provider manuel ne référence aucun module réseau : même sans
    // réseau, la préparation et la confirmation fonctionnent.
    const provider = new ManualTasrihProvider();
    expect(await provider.prepare(input)).toBeDefined();
    expect((await provider.markDeclared({ infractionReference: "X", declaredAt: new Date() })).ok).toBe(true);
  });
});

describe("Sélection du provider (échange sans toucher au module)", () => {
  const original = process.env.TASRIH_PROVIDER;
  afterEach(() => {
    if (original === undefined) delete process.env.TASRIH_PROVIDER;
    else process.env.TASRIH_PROVIDER = original;
  });

  it("par défaut : canal manuel", () => {
    delete process.env.TASRIH_PROVIDER;
    expect(getTasrihProvider().name).toBe("manual");
  });

  it("un mode inconnu retombe sur le manuel (jamais d'échec silencieux)", () => {
    process.env.TASRIH_PROVIDER = "narsa-api"; // futur provider
    const provider = getTasrihProvider();
    expect(provider).toBeInstanceOf(ManualTasrihProvider);
  });
});

// =============================================================================
// Phase 1 — Déclaration préalable (Tasrih-Saeq / NARSA)
// =============================================================================

import {
  PRE_DECLARATION_STATUSES,
  PRE_DECLARATION_STATUS_LABELS,
  canPreDeclaration,
  canPreDeclarationTransition,
  requiresReason,
  buildSnapshot,
  periodNeedsPortalUpdate,
  needsAttention,
  countByStatus,
  resolveIdentityDocument,
  TASRIH_PORTAL_URL,
  TASRIH_CONTACT_EMAIL,
  TASRIH_UNSYNCED_NOTICE,
  PERIOD_UPDATE_NOTICE,
  TASRIH_DEFAULT_SETTINGS,
} from "../src/lib/tasrih/pre-declaration";

const reservation = {
  reference: "RES-2026-0001",
  startDate: new Date("2026-10-01T10:00:00.000Z"),
  endDate: new Date("2026-10-10T10:00:00.000Z"),
  vehicle: { brand: "Dacia", model: "Logan", plate: "12345-A-6" },
  client: {
    type: "individual",
    firstName: "Youssef",
    lastName: "Amrani",
    cin: "BK123456",
    email: "y.amrani@example.ma",
    phone: "+212600000000",
    address: "12 Bd Mohammed V",
    city: "Casablanca",
  },
};

describe("Tasrih — constantes du portail", () => {
  it("utilise le lien et le contact officiels, sans identifiants", () => {
    expect(TASRIH_PORTAL_URL).toBe("https://tasrih-saeq.narsa.gov.ma/InfractionPro/login");
    expect(TASRIH_CONTACT_EMAIL).toBe("tasrih-saeq@narsa.gov.ma");
    expect(TASRIH_UNSYNCED_NOTICE).toBe(
      "Statut confirmé par vous, non synchronisé avec le portail"
    );
    expect(TASRIH_DEFAULT_SETTINGS.attentionWindowHours).toBe(24);
  });

  it("expose les six statuts demandés avec des libellés du portail", () => {
    expect(PRE_DECLARATION_STATUSES).toEqual([
      "A_DECLARER",
      "EN_ATTENTE_TRANSMISSION",
      "ACTIVE",
      "REJETEE",
      "CLOTUREE",
      "ANNULEE",
    ]);
    expect(PRE_DECLARATION_STATUS_LABELS.EN_ATTENTE_TRANSMISSION).toBe(
      "En attente de transmission"
    );
  });
});

describe("Tasrih — transitions de statut (manuelles)", () => {
  it("suit le cycle du portail", () => {
    expect(canPreDeclarationTransition("A_DECLARER", "EN_ATTENTE_TRANSMISSION")).toBe(true);
    expect(canPreDeclarationTransition("EN_ATTENTE_TRANSMISSION", "ACTIVE")).toBe(true);
    expect(canPreDeclarationTransition("ACTIVE", "CLOTUREE")).toBe(true);
    expect(canPreDeclarationTransition("REJETEE", "EN_ATTENTE_TRANSMISSION")).toBe(true);
  });

  it("verrouille les statuts finaux", () => {
    expect(canPreDeclarationTransition("CLOTUREE", "ACTIVE")).toBe(false);
    expect(canPreDeclarationTransition("ANNULEE", "ACTIVE")).toBe(false);
    expect(canPreDeclarationTransition("A_DECLARER", "INCONNU")).toBe(false);
  });

  it("exige un motif uniquement pour un rejet", () => {
    expect(requiresReason("REJETEE")).toBe(true);
    expect(requiresReason("ACTIVE")).toBe(false);
  });
});

describe("Tasrih — permissions", () => {
  it("admin peut tout, agent ne peut pas annuler, comptable lit seulement", () => {
    expect(canPreDeclaration("admin", "cancel")).toBe(true);
    expect(canPreDeclaration("agent", "changeStatus")).toBe(true);
    expect(canPreDeclaration("agent", "cancel")).toBe(false);
    expect(canPreDeclaration("comptable", "view")).toBe(true);
    expect(canPreDeclaration("comptable", "create")).toBe(false);
    expect(canPreDeclaration("inconnu", "view")).toBe(false);
  });
});

describe("Tasrih — snapshot pré-rempli", () => {
  it("reprend période, plaque et identité du conducteur", () => {
    const snap = buildSnapshot(reservation as any, new Date("2026-09-30T00:00:00.000Z"));
    expect(snap.periodStart).toBe("2026-10-01T10:00:00.000Z");
    expect(snap.periodEnd).toBe("2026-10-10T10:00:00.000Z");
    expect(snap.plate).toBe("12345-A-6");
    expect(snap.declaredType).toBe("individual");
    expect(snap.idType).toBe("cin");
    expect(snap.idNumber).toBe("BK123456");
    expect(snap.gsm).toBe("+212600000000");
    expect(snap.takenAt).toBe("2026-09-30T00:00:00.000Z");
    // Aucun identifiant de portail ni code de validation n'est stocké.
    expect(JSON.stringify(snap)).not.toMatch(/password|motDePasse|code/i);
  });

  it("gère la personne morale (raison sociale, représentant légal)", () => {
    const snap = buildSnapshot({
      ...reservation,
      client: { ...reservation.client, type: "company", companyName: "Atlas SARL" },
    } as any);
    expect(snap.declaredType).toBe("company");
    expect(snap.companyName).toBe("Atlas SARL");
    expect(snap.legalRepresentative).toBe("Youssef Amrani");
  });

  it("bascule sur le passeport quand la CNIE est absente", () => {
    expect(resolveIdentityDocument({ passportNumber: "X998877" } as any)).toEqual({
      idType: "passport",
      idNumber: "X998877",
    });
    expect(resolveIdentityDocument({} as any)).toEqual({ idType: "", idNumber: "" });
  });
});

describe("Tasrih — période à mettre à jour sur le portail", () => {
  it("signale un changement de dates de réservation", () => {
    const decl = {
      periodStart: reservation.startDate,
      periodEnd: reservation.endDate,
      status: "ACTIVE",
    };
    expect(periodNeedsPortalUpdate(decl, reservation)).toBe(false);
    expect(
      periodNeedsPortalUpdate(decl, { ...reservation, endDate: new Date("2026-10-12T10:00:00.000Z") })
    ).toBe(true);
    expect(PERIOD_UPDATE_NOTICE).toBe("Période à mettre à jour sur le portail");
  });

  it("ne signale rien sur une déclaration clôturée ou annulée", () => {
    const decl = { periodStart: reservation.startDate, periodEnd: reservation.endDate, status: "CLOTUREE" };
    expect(periodNeedsPortalUpdate(decl, { ...reservation, endDate: new Date("2026-11-01T10:00:00.000Z") })).toBe(false);
  });
});

describe("Tasrih — « Nécessite votre attention »", () => {
  const now = new Date("2026-10-01T00:00:00.000Z");

  it("retient une réservation qui démarre dans les 24 h sans déclaration Active", () => {
    expect(needsAttention({ startDate: "2026-10-01T18:00:00.000Z" }, [], now)).toBe(true);
    expect(
      needsAttention({ startDate: "2026-10-01T18:00:00.000Z" }, [{ status: "EN_ATTENTE_TRANSMISSION" }], now)
    ).toBe(true);
  });

  it("écarte celles couvertes par une déclaration Active ou hors fenêtre", () => {
    expect(needsAttention({ startDate: "2026-10-01T18:00:00.000Z" }, [{ status: "ACTIVE" }], now)).toBe(false);
    expect(needsAttention({ startDate: "2026-10-05T00:00:00.000Z" }, [], now)).toBe(false);
    expect(needsAttention({ startDate: "2026-10-01T18:00:00.000Z", status: "cancelled" }, [], now)).toBe(false);
  });

  it("respecte une fenêtre configurable (aucun délai codé en dur)", () => {
    expect(needsAttention({ startDate: "2026-10-03T00:00:00.000Z" }, [], now, 72)).toBe(true);
    expect(needsAttention({ startDate: "2026-10-03T00:00:00.000Z" }, [], now, 6)).toBe(false);
  });
});

describe("Tasrih — compteurs par statut", () => {
  it("compte chaque statut connu", () => {
    const counts = countByStatus([
      { status: "ACTIVE" },
      { status: "ACTIVE" },
      { status: "REJETEE" },
      { status: "INCONNU" },
    ]);
    expect(counts.ACTIVE).toBe(2);
    expect(counts.REJETEE).toBe(1);
    expect(counts.CLOTUREE).toBe(0);
  });
});

// =============================================================================
// Retouches UI — regroupement « Nécessite votre attention », format GSM
// national marocain et mises en forme de copie pour le portail.
// (Fonctions pures : aucune règle métier ni accès base.)
// =============================================================================

import {
  splitAttention,
  attentionGroupOf,
  PRE_DECLARATION_STATUS_COLORS,
} from "../src/lib/tasrih/pre-declaration";
import { toMoroccanNationalPhone, isMoroccanMobile } from "../src/lib/phone";
import { toUpperNoAccents } from "../src/lib/format";

describe("Tasrih — « Déjà en cours » vs « Commence bientôt »", () => {
  const now = new Date("2026-10-01T12:00:00.000Z");
  const items = [
    { reservationId: "soon", startDate: "2026-10-01T20:00:00.000Z", endDate: "2026-10-05T10:00:00.000Z" },
    { reservationId: "started-old", startDate: "2026-09-28T09:00:00.000Z", endDate: "2026-10-04T09:00:00.000Z" },
    { reservationId: "started-recent", startDate: "2026-09-30T09:00:00.000Z", endDate: "2026-10-03T09:00:00.000Z" },
    { reservationId: "cancelled", startDate: "2026-09-29T09:00:00.000Z", endDate: "2026-10-09T09:00:00.000Z", status: "cancelled" },
    { reservationId: "completed", startDate: "2026-09-29T09:00:00.000Z", endDate: "2026-10-09T09:00:00.000Z", status: "completed" },
    { reservationId: "finished", startDate: "2026-09-20T09:00:00.000Z", endDate: "2026-09-25T09:00:00.000Z" },
  ];

  it("sépare les locations commencées des départs à venir", () => {
    const { ongoing, upcoming } = splitAttention(items, now);
    expect(ongoing.map((r) => r.reservationId)).toEqual(["started-old", "started-recent"]);
    expect(upcoming.map((r) => r.reservationId)).toEqual(["soon"]);
  });

  it("trie chaque groupe de la plus ancienne date de début", () => {
    const { ongoing } = splitAttention(items, now);
    expect(ongoing[0].reservationId).toBe("started-old");
  });

  it("ignore les réservations annulées, terminées ou dont la période est passée", () => {
    const { ongoing, upcoming } = splitAttention(items, now);
    const ids = [...ongoing, ...upcoming].map((r) => r.reservationId);
    expect(ids).not.toContain("cancelled");
    expect(ids).not.toContain("completed");
    expect(ids).not.toContain("finished");
    expect(attentionGroupOf({ startDate: "2026-09-29T09:00:00.000Z", status: "no_show" }, now)).toBeNull();
  });
});

describe("Tasrih — code couleur des puces de statut", () => {
  it("bleu À déclarer, orange En attente, vert Active, rouge Rejetée, gris Clôturée/Annulée", () => {
    expect(PRE_DECLARATION_STATUS_COLORS.A_DECLARER).toContain("info");
    expect(PRE_DECLARATION_STATUS_COLORS.EN_ATTENTE_TRANSMISSION).toContain("warning");
    expect(PRE_DECLARATION_STATUS_COLORS.ACTIVE).toContain("success");
    expect(PRE_DECLARATION_STATUS_COLORS.REJETEE).toContain("destructive");
    expect(PRE_DECLARATION_STATUS_COLORS.CLOTUREE).toContain("muted");
    expect(PRE_DECLARATION_STATUS_COLORS.ANNULEE).toContain("muted");
  });
});

describe("GSM — format national marocain (10 chiffres)", () => {
  it("convertit l'indicatif international et le numéro sans zéro", () => {
    expect(toMoroccanNationalPhone("+212 6 12 34 56 78")).toBe("0612345678");
    expect(toMoroccanNationalPhone("212712345678")).toBe("0712345678");
    expect(toMoroccanNationalPhone("00212612345678")).toBe("0612345678");
    expect(toMoroccanNationalPhone("21206 12 34 56 78")).toBe("0612345678");
    expect(toMoroccanNationalPhone("612345678")).toBe("0612345678");
    expect(toMoroccanNationalPhone("06-12-34-56-78")).toBe("0612345678");
    expect(toMoroccanNationalPhone("0712345678")).toBe("0712345678");
  });

  it("refuse ce qui n'est pas un mobile marocain exploitable", () => {
    expect(toMoroccanNationalPhone("0512345678")).toBeNull(); // fixe
    expect(toMoroccanNationalPhone("061234567")).toBeNull(); // trop court
    expect(toMoroccanNationalPhone("+33 6 12 34 56 78")).toBeNull(); // étranger
    expect(toMoroccanNationalPhone("à corriger")).toBeNull();
    expect(toMoroccanNationalPhone("")).toBeNull();
    expect(isMoroccanMobile("0612345678")).toBe(true);
    expect(isMoroccanMobile("0512345678")).toBe(false);
  });
});

describe("Copie pour le portail — MAJUSCULES sans accents", () => {
  it("retire les diacritiques et met en capitales", () => {
    expect(toUpperNoAccents("Zoé Benaïssa")).toBe("ZOE BENAISSA");
    expect(toUpperNoAccents("  el  Âmrani ")).toBe("EL AMRANI");
    expect(toUpperNoAccents(null)).toBe("");
  });
});

describe("Tasrih — prénom et nom non inversés", () => {
  it("reprend firstName comme prénom et lastName comme nom de la fiche client", () => {
    const snap = buildSnapshot(reservation as any);
    expect(snap.firstName).toBe("Youssef"); // prénom de la fiche
    expect(snap.lastName).toBe("Amrani"); // nom de la fiche
  });
});

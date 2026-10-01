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

// =============================================================================
// Phase 2 — Véhicules Tasrih (Tasrih-Saeq / NARSA)
// =============================================================================

import {
  ARABIC_PLATE_LETTERS,
  TASRIH_CONTRACT_TYPES,
  TASRIH_EXPORT_COLUMNS,
  TASRIH_PLATE_SEPARATOR,
  TASRIH_PLATE_TEST_DATA_NOTICE,
  TASRIH_VEHICLE_STATUSES,
  TASRIH_VEHICLE_STATUS_LABELS,
  TASRIH_VEHICLE_UNSYNCED_NOTICE,
  assessTasrihCompleteness,
  buildTasrihExportRow,
  countByTasrihVehicleStatus,
  formatDateDDMMYYYY,
  isArabicPlateLetter,
  isTasrihContractType,
  isTasrihVehicleStatus,
  parseCurrentPlate,
  portalPlate,
  requiresVehicleRejectReason,
  resolveTasrihVehicleStatus,
  suggestArabicLetter,
  canTasrihVehicle,
  hasPortalPlate,
} from "../src/lib/tasrih/vehicles";
import { buildXlsx } from "../src/lib/xlsx";

// Véhicule complet au format du portail (contrat « achat »).
const completeVehicle = {
  plateNumber: "13579",
  plateLetterAr: "ك",
  plateWilaya: "9",
  vin: "VF1RFB00567891234",
  tasrihContractType: "achat",
  tasrihPurchaseDate: new Date("2024-03-15T00:00:00.000Z"),
  firstRegistrationDate: new Date("2024-03-15T00:00:00.000Z"),
  mutationDate: null,
  contractStart: null,
  contractEnd: null,
};

describe("Tasrih véhicules — statut portail (saisi manuellement)", () => {
  it("expose les quatre statuts du portail dans l'ordre du cycle", () => {
    expect(TASRIH_VEHICLE_STATUSES).toEqual(["A_AJOUTER", "AJOUTE", "ACCEPTE", "REJETE"]);
    expect(TASRIH_VEHICLE_STATUS_LABELS.A_AJOUTER).toBe("À ajouter");
    expect(TASRIH_VEHICLE_STATUS_LABELS.AJOUTE).toBe("Ajouté");
    expect(TASRIH_VEHICLE_STATUS_LABELS.ACCEPTE).toBe("Accepté");
    expect(TASRIH_VEHICLE_STATUS_LABELS.REJETE).toBe("Rejeté");
  });

  it("traite NULL (véhicules existants) comme « À ajouter »", () => {
    expect(resolveTasrihVehicleStatus(null)).toBe("A_AJOUTER");
    expect(resolveTasrihVehicleStatus(undefined)).toBe("A_AJOUTER");
    expect(resolveTasrihVehicleStatus("AJOUTE")).toBe("AJOUTE");
    expect(isTasrihVehicleStatus("INCONNU")).toBe(false);
  });

  it("exige un motif uniquement pour un rejet", () => {
    expect(requiresVehicleRejectReason("REJETE")).toBe(true);
    expect(requiresVehicleRejectReason("ACCEPTE")).toBe(false);
  });

  it("affiche le libellé « non synchronisé » et l'avertissement plaques de test", () => {
    expect(TASRIH_VEHICLE_UNSYNCED_NOTICE).toBe(
      "Statut saisi par vous, non synchronisé avec le portail"
    );
    expect(TASRIH_PLATE_TEST_DATA_NOTICE).toContain("données de test");
  });
});

describe("Tasrih véhicules — type de contrat", () => {
  it("n'accepte que « achat » et « location »", () => {
    expect(TASRIH_CONTRACT_TYPES).toEqual(["achat", "location"]);
    expect(isTasrihContractType("achat")).toBe(true);
    expect(isTasrihContractType("location")).toBe(true);
    expect(isTasrihContractType("leasing")).toBe(false);
  });
});

describe("Tasrih véhicules — lettre arabe (lecture carte grise)", () => {
  it("propose l'alphabet arabe, sans aucune correspondance latin → arabe codée en dur", () => {
    expect(ARABIC_PLATE_LETTERS.length).toBe(28);
    expect(new Set(ARABIC_PLATE_LETTERS).size).toBe(28); // aucune doublon
    expect(ARABIC_PLATE_LETTERS).toContain("أ");
    expect(ARABIC_PLATE_LETTERS).toContain("ي");
  });

  it("valide une seule lettre de l'alphabet arabe", () => {
    expect(isArabicPlateLetter("ك")).toBe(true);
    expect(isArabicPlateLetter(" أ ")).toBe(true); // espaces retirés
    expect(isArabicPlateLetter("كك")).toBe(false); // deux lettres
    expect(isArabicPlateLetter("K")).toBe(false); // lettre latine
    expect(isArabicPlateLetter("")).toBe(false);
    expect(isArabicPlateLetter(null)).toBe(false);
  });

  it("suggère uniquement depuis la table de l'agence (vide par défaut, jamais bloquante)", () => {
    // Table VIDE (défaut) : aucune suggestion, aucune correspondance inventée.
    expect(suggestArabicLetter("K", [])).toBeNull();
    // Lettre non reconnue dans la table renseignée : signalée, pas devinée.
    expect(suggestArabicLetter("Z", [{ latinLetter: "K", arabicLetter: "ك" }])).toBeNull();
    // Lettre reconnue : suggestion (l'UI demande confirmation sur la carte grise).
    expect(suggestArabicLetter("k", [{ latinLetter: "K", arabicLetter: "ك" }])).toBe("ك");
    expect(suggestArabicLetter(null, [{ latinLetter: "K", arabicLetter: "ك" }])).toBeNull();
  });
});

describe("Tasrih véhicules — plaque au format du portail", () => {
  it("analyse la plaque actuelle « 13579-K-9 » (numéro, lettre latine, préfecture)", () => {
    expect(parseCurrentPlate("13579-K-9")).toEqual({
      number: "13579",
      latinLetter: "K",
      wilaya: "9",
    });
    expect(parseCurrentPlate("12345-a-6")).toEqual({
      number: "12345",
      latinLetter: "A",
      wilaya: "6",
    });
  });

  it("ne devine pas les plaques dans un autre format (données de test à vérifier)", () => {
    expect(parseCurrentPlate("WIAQI-12345")).toBeNull();
    expect(parseCurrentPlate("13579-K")).toBeNull();
    expect(parseCurrentPlate("")).toBeNull();
    expect(parseCurrentPlate(null)).toBeNull();
  });

  it("affiche « numéro - lettre arabe - préfecture » et revient à la plaque d'origine sinon", () => {
    expect(portalPlate({ plateNumber: "13579", plateLetterAr: "ك", plateWilaya: "9" }, "13579-K-9")).toBe(
      `13579${TASRIH_PLATE_SEPARATOR}ك${TASRIH_PLATE_SEPARATOR}9`
    );
    // Lettre arabe manquante → repli intégral sur la plaque d'origine.
    expect(portalPlate({ plateNumber: "13579", plateLetterAr: "", plateWilaya: "9" }, "13579-K-9")).toBe(
      "13579-K-9"
    );
    expect(hasPortalPlate({ plateNumber: "13579", plateLetterAr: "ك", plateWilaya: "9" })).toBe(true);
    expect(hasPortalPlate({ plateNumber: "13579", plateLetterAr: null, plateWilaya: "9" })).toBe(false);
  });
});

describe("Tasrih véhicules — contrôle de complétude", () => {
  it("valide un véhicule complet en « achat » (sans dates de contrat)", () => {
    const info = assessTasrihCompleteness(completeVehicle);
    expect(info.complete).toBe(true);
    expect(info.missing).toEqual([]);
    expect(info.invalid).toEqual([]);
    expect(info.missingLabels).toEqual([]);
  });

  it("liste chaque champ manquant : plaque, lettre arabe, préfecture, châssis, date d'achat, contrat", () => {
    const info = assessTasrihCompleteness({
      plateNumber: "",
      plateLetterAr: "",
      plateWilaya: "",
      vin: "",
      tasrihContractType: "",
      tasrihPurchaseDate: null,
    });
    expect(info.complete).toBe(false);
    expect(info.missing).toEqual([
      "plateNumber",
      "plateWilaya",
      "plateLetterAr",
      "vin",
      "tasrihPurchaseDate",
      "tasrihContractType",
    ]);
    expect(info.missingLabels.join(" · ")).toContain("Date d'achat");
  });

  it("exige les dates de début et de fin si le contrat est « location »", () => {
    const info = assessTasrihCompleteness({
      ...completeVehicle,
      tasrihContractType: "location",
      contractStart: null,
      contractEnd: null,
    });
    expect(info.complete).toBe(false);
    expect(info.missing).toContain("contractStart");
    expect(info.missing).toContain("contractEnd");
  });

  it("refuse une fin de location antérieure ou égale au début (invalide, pas manquant)", () => {
    const ok = assessTasrihCompleteness({
      ...completeVehicle,
      tasrihContractType: "location",
      contractStart: new Date("2026-01-10T00:00:00.000Z"),
      contractEnd: new Date("2026-02-10T00:00:00.000Z"),
    });
    expect(ok.complete).toBe(true);

    const ko = assessTasrihCompleteness({
      ...completeVehicle,
      tasrihContractType: "location",
      contractStart: new Date("2026-02-10T00:00:00.000Z"),
      contractEnd: new Date("2026-01-10T00:00:00.000Z"),
    });
    expect(ko.complete).toBe(false);
    expect(ko.invalid).toContain("contractEnd");
    expect(ko.missing).not.toContain("contractEnd");
  });

  it("signale une lettre arabe invalide (pas une lettre de l'alphabet)", () => {
    const info = assessTasrihCompleteness({ ...completeVehicle, plateLetterAr: "KK" });
    expect(info.complete).toBe(false);
    expect(info.invalid).toEqual(["plateLetterAr"]);
  });

  it("signale un type de contrat inconnu", () => {
    const info = assessTasrihCompleteness({ ...completeVehicle, tasrihContractType: "leasing" });
    expect(info.invalid).toEqual(["tasrihContractType"]);
  });
});

describe("Tasrih véhicules — ligne d'export au modèle du portail", () => {
  it("reprend exactement les 9 colonnes du modèle, dans l'ordre", () => {
    expect(TASRIH_EXPORT_COLUMNS).toEqual([
      "Type d'immatriculation",
      "Numéro d'Enregistrement",
      "Lettre",
      "Préfecture",
      "Numéro de Chassis",
      "Date d'Achat",
      "Type de Contrat",
      "Date Début Contrat",
      "Date Fin Contrat",
    ]);
  });

  it("construit une ligne « achat » : normale, date JJ/MM/AAAA, contrat en minuscules, dates de contrat vides", () => {
    const row = buildTasrihExportRow(completeVehicle);
    expect(row).toEqual([
      "normale",
      "13579",
      "ك",
      "9",
      "VF1RFB00567891234",
      "15/03/2024",
      "achat",
      "",
      "",
    ]);
  });

  it("construit une ligne « location » avec les dates de début et de fin", () => {
    const row = buildTasrihExportRow({
      ...completeVehicle,
      tasrihContractType: "location",
      contractStart: new Date("2026-01-10T00:00:00.000Z"),
      contractEnd: new Date("2026-02-10T00:00:00.000Z"),
    });
    expect(row[6]).toBe("location");
    expect(row[7]).toBe("10/01/2026");
    expect(row[8]).toBe("10/02/2026");
  });

  it("formate les dates en JJ/MM/AAAA (texte) et laisse vide une date absente", () => {
    expect(formatDateDDMMYYYY(new Date("2026-10-05T00:00:00.000Z"))).toBe("05/10/2026");
    expect(formatDateDDMMYYYY("2026-01-02")).toBe("02/01/2026");
    expect(formatDateDDMMYYYY(null)).toBe("");
    expect(formatDateDDMMYYYY("invalide")).toBe("");
  });
});

describe("Tasrih véhicules — compteurs par statut", () => {
  it("compte NULL comme « À ajouter » (véhicules jamais touchés)", () => {
    const counts = countByTasrihVehicleStatus([
      { tasrihVehicleStatus: null },
      { tasrihVehicleStatus: "A_AJOUTER" },
      { tasrihVehicleStatus: "AJOUTE" },
      { tasrihVehicleStatus: "AJOUTE" },
      { tasrihVehicleStatus: "ACCEPTE" },
      { tasrihVehicleStatus: "REJETE" },
      // Valeur inconnue (donnée corrompue) : repli défensif sur « À ajouter »,
      // jamais silencieusement ignorée.
      { tasrihVehicleStatus: "INCONNU" },
    ]);
    expect(counts.A_AJOUTER).toBe(3);
    expect(counts.AJOUTE).toBe(2);
    expect(counts.ACCEPTE).toBe(1);
    expect(counts.REJETE).toBe(1);
  });
});

describe("Tasrih véhicules — permissions", () => {
  it("admin et agent éditent/exportent, comptable lit seulement", () => {
    expect(canTasrihVehicle("admin", "export")).toBe(true);
    expect(canTasrihVehicle("agent", "changeStatus")).toBe(true);
    expect(canTasrihVehicle("agent", "manageLetters")).toBe(false);
    expect(canTasrihVehicle("comptable", "view")).toBe(true);
    expect(canTasrihVehicle("comptable", "export")).toBe(false);
    expect(canTasrihVehicle("inconnu", "view")).toBe(false);
  });
});

describe("Tasrih véhicules — générateur .xlsx sans dépendance", () => {
  it("produit une archive ZIP valide (signature PK, entrées non compressées)", () => {
    const file = buildXlsx([
      { name: "Vehicules", rows: [[...TASRIH_EXPORT_COLUMNS], buildTasrihExportRow(completeVehicle)] },
    ]);
    expect(file.length).toBeGreaterThan(500);
    // Signature d'archive ZIP + entrée STORED.
    expect(file[0]).toBe(0x50); // P
    expect(file[1]).toBe(0x4b); // K
    expect(file[2]).toBe(0x03);
    expect(file[3]).toBe(0x04);
  });

  it("contient la feuille, l'en-tête exact du modèle et la ligne de données", () => {
    const file = buildXlsx([
      { name: "Vehicules", rows: [[...TASRIH_EXPORT_COLUMNS], buildTasrihExportRow(completeVehicle)] },
    ]);
    // Entrées STORED = contenu XML lisible dans l'archive.
    const text = Buffer.from(file).toString("latin1");
    expect(text).toContain("xl/worksheets/sheet1.xml");
    expect(text).toContain("Type d&apos;immatriculation"); // apostrophe échappée en XML
    expect(text).toContain("VF1RFB00567891234");
    expect(text).toContain("15/03/2024");
    expect(text).toContain("achat");
    expect(text).toContain("Vehicules");
  });

  it("échappe le XML des cellules (aucune injection possible depuis les données)", () => {
    const file = buildXlsx([
      { name: "Feuille", rows: [["<script>alert(1)</script>", 'a"&b']] },
    ]);
    const text = Buffer.from(file).toString("latin1");
    expect(text).not.toContain("<script>");
    expect(text).toContain("&lt;script&gt;");
    expect(text).toContain("a&quot;&amp;b");
  });
});

describe("Tasrih — snapshot phase 1 avec plaque au format portail (phase 2)", () => {
  it("utilise numéro - lettre arabe - préfecture quand les champs sont renseignés", () => {
    const snap = buildSnapshot({
      ...reservation,
      vehicle: {
        ...reservation.vehicle,
        plateNumber: "13579",
        plateLetterAr: "ك",
        plateWilaya: "9",
      },
    } as any);
    expect(snap.plate).toBe("12345-A-6"); // plaque d'origine conservée
    expect(snap.platePortal).toBe(`13579${TASRIH_PLATE_SEPARATOR}ك${TASRIH_PLATE_SEPARATOR}9`);
    expect(snap.vehicleLabel).toContain(`13579${TASRIH_PLATE_SEPARATOR}ك${TASRIH_PLATE_SEPARATOR}9`);
  });

  it("revient sur la plaque d'origine si un champ portail manque", () => {
    const snap = buildSnapshot({
      ...reservation,
      vehicle: { ...reservation.vehicle, plateNumber: "13579", plateLetterAr: null, plateWilaya: "9" },
    } as any);
    expect(snap.platePortal).toBe("12345-A-6");
  });
});

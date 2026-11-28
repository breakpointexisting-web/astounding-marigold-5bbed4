import { describe, it, expect } from "vitest";
import {
  INFRACTION_STATUSES,
  INFRACTION_STATUS_LABELS,
  TASRIH_STATUSES,
  TASRIH_STATUS_LABELS,
  canTransition,
  needsAction,
  paymentSummary,
  findMatchingContracts,
  generateInfractionReference,
  canInfraction,
  isInfractionType,
  INFRACTION_TYPES,
  clientDisplayName,
} from "../src/lib/infractions";

describe("Graphe de transitions des statuts d'infraction", () => {
  it("autorise NEW → TASRIH_PENDING", () => {
    expect(canTransition("NEW", "TASRIH_PENDING")).toBe(true);
  });

  it("rejette une régression de statut (PAYMENT_PENDING → NEW)", () => {
    expect(canTransition("PAYMENT_PENDING", "NEW")).toBe(false);
  });

  it("refuse toute transition depuis un statut final (CLOSED)", () => {
    for (const s of INFRACTION_STATUSES) {
      expect(canTransition("CLOSED", s)).toBe(false);
    }
  });

  it("refuse toute transition depuis CANCELLED", () => {
    for (const s of INFRACTION_STATUSES) {
      expect(canTransition("CANCELLED", s)).toBe(false);
    }
  });

  it("autorise PAID → CLOSED (clôture d'un dossier soldé)", () => {
    expect(canTransition("PAID", "CLOSED")).toBe(true);
  });

  it("rejette les statuts inconnus", () => {
    expect(canTransition("BOGUS", "NEW")).toBe(false);
    expect(canTransition("NEW", "BOGUS")).toBe(false);
  });

  it("autorise le passage DIRECT new → TASRIH_DECLARED si la déclaration existe déjà", () => {
    expect(canTransition("NEW", "TASRIH_DECLARED")).toBe(true);
  });
});

describe("needsAction (badge du nav)", () => {
  it("est vrai pour les statuts opérationnels", () => {
    expect(needsAction("NEW")).toBe(true);
    expect(needsAction("DRIVER_IDENTIFICATION")).toBe(true);
    expect(needsAction("TASRIH_PENDING")).toBe(true);
    expect(needsAction("PAYMENT_PENDING")).toBe(true);
  });

  it("est faux pour les statuts terminés / soldés / inconnus", () => {
    expect(needsAction("PAID")).toBe(false);
    expect(needsAction("CLOSED")).toBe(false);
    expect(needsAction("CANCELLED")).toBe(false);
    expect(needsAction("inconnu")).toBe(false);
  });
});

describe("paymentSummary", () => {
  it("calcule le reste après un paiement partiel", () => {
    const s = paymentSummary(450, 200);
    expect(s).toEqual({ total: 450, paid: 200, remaining: 250, fullyPaid: false });
  });

  it("détecte le dossier soldé", () => {
    expect(paymentSummary(450, 450).fullyPaid).toBe(true);
    expect(paymentSummary(450, 450).remaining).toBe(0);
  });

  it("plafonne le payé au total (jamais de reste négatif)", () => {
    const s = paymentSummary(100, 500);
    expect(s.paid).toBe(100);
    expect(s.remaining).toBe(0);
  });

  it("gère les valeurs null/négatives", () => {
    expect(paymentSummary(0, 0).fullyPaid).toBe(false);
    expect(paymentSummary(-10, 0).total).toBe(0);
  });
});

describe("findMatchingContracts (détection de contrat)", () => {
  const now = "2026-10-08T10:00:00.000Z";
  const base = { id: "r1", reference: "RES-2026-0001", startDate: new Date("2026-10-05T00:00:00.000Z"), endDate: new Date("2026-10-10T00:00:00.000Z") };

  it("attribue automatiquement le contrat UNIQUE qui recouvre la date", () => {
    const m = findMatchingContracts([base], new Date(now));
    expect(m.single).toBe("r1");
    expect(m.candidates).toHaveLength(1);
  });

  it("NE JAMAIS auto-attribue en cas de MULTIPLES correspondances", () => {
    const second = { id: "r2", reference: "RES-2026-0002", startDate: new Date("2026-10-07T00:00:00.000Z"), endDate: new Date("2026-10-09T00:00:00.000Z") };
    const m = findMatchingContracts([base, second], new Date(now));
    expect(m.single).toBeNull();
    expect(m.candidates).toHaveLength(2);
  });

  it("retourne zéro candidat si aucune période ne recouvre la date", () => {
    const outside = { ...base, startDate: new Date("2026-09-01T00:00:00.000Z"), endDate: new Date("2026-09-05T00:00:00.000Z") };
    const m = findMatchingContracts([outside], new Date(now));
    expect(m.single).toBeNull();
    expect(m.candidates).toHaveLength(0);
  });

  it("inclut les bornes de la période (début et fin exacts)", () => {
    const start = new Date(base.startDate);
    const end = new Date(base.endDate);
    expect(findMatchingContracts([base], start).single).toBe("r1");
    expect(findMatchingContracts([base], end).single).toBe("r1");
  });
});

describe("generateInfractionReference", () => {
  it("suit le format INF-AAAA-XXXXXX (6 hex majuscules)", () => {
    const ref = generateInfractionReference();
    expect(ref).toMatch(/^INF-\d{4}-[0-9A-F]{6}$/);
  });

  it("génère des références quasi uniques (200 tirages sans collision)", () => {
    const set = new Set(Array.from({ length: 200 }, () => generateInfractionReference()));
    expect(set.size).toBe(200);
  });
});

describe("canInfraction (permissions fines par rôle)", () => {
  it("admin : toutes les actions", () => {
    const actions = ["create", "edit", "changeStatus", "confirmContract", "prepareTasrih", "declareTasrih", "uploadDocument", "recordPayment", "close", "cancel"] as const;
    for (const a of actions) expect(canInfraction("admin", a)).toBe(true);
  });

  it("agent : opérations courantes mais PAS paiement / clôture / annulation", () => {
    expect(canInfraction("agent", "create")).toBe(true);
    expect(canInfraction("agent", "prepareTasrih")).toBe(true);
    expect(canInfraction("agent", "recordPayment")).toBe(false);
    expect(canInfraction("agent", "close")).toBe(false);
    expect(canInfraction("agent", "cancel")).toBe(false);
  });

  it("comptable : paiement uniquement", () => {
    expect(canInfraction("comptable", "recordPayment")).toBe(true);
    expect(canInfraction("comptable", "create")).toBe(false);
    expect(canInfraction("comptable", "changeStatus")).toBe(false);
    expect(canInfraction("comptable", "declareTasrih")).toBe(false);
  });

  it("rôle inconnu : aucune action", () => {
    expect(canInfraction("hacker", "create")).toBe(false);
  });
});

describe("Cohérence des listes (complétude)", () => {
  it("les 10 statuts infractions ont un label FR", () => {
    expect(INFRACTION_STATUSES).toHaveLength(10);
    for (const s of INFRACTION_STATUSES) {
      expect(INFRACTION_STATUS_LABELS[s]).toBeTruthy();
    }
  });

  it("les 6 statuts Tasrih ont un label FR", () => {
    expect(TASRIH_STATUSES).toHaveLength(6);
    for (const s of TASRIH_STATUSES) {
      expect(TASRIH_STATUS_LABELS[s]).toBeTruthy();
    }
  });

  it("les types d'infraction sont validés par isInfractionType", () => {
    for (const t of INFRACTION_TYPES) expect(isInfractionType(t)).toBe(true);
    expect(isInfractionType("bogus")).toBe(false);
  });

  it("clientDisplayName gère individus, sociétés et null", () => {
    expect(clientDisplayName({ type: "individual", firstName: "Leila", lastName: "Benali" })).toBe("Leila Benali");
    expect(clientDisplayName({ type: "company", companyName: "SOMAG" })).toBe("SOMAG");
    expect(clientDisplayName(null)).toBe("—");
  });
});

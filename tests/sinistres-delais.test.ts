import { describe, it, expect } from "vitest";
import {
  DELAIS_PAR_TYPE,
  DELAI_PAR_DEFAUT,
  JOURS_EXCLUS,
  JOURS_FERIES_FIXES,
  JOURS_FERIES_MOBILES,
  REGLE_DELAIS,
  ajouterJoursOuvrables,
  calculerDateLimiteDeclaration,
  cleJour,
  delaiPourType,
  estJourOuvrable,
  evaluerDelai,
  expliquerRegle,
  formaterDateLimite,
  jourCivilMaroc,
  joursOuvrablesEntre,
} from "@/lib/sinistres/delais";

/**
 * Délais de déclaration à l'assureur (module Sinistres, phase 2).
 *
 * Ces tests verrouillent la RÈGLE, pas les dates d'une année donnée :
 * si quelqu'un change `JOURS_EXCLUS` ou `DELAIS_PAR_TYPE`, il doit le
 * faire sciemment. Toutes les dates sont exprimées en heure du Maroc.
 */

/** Un instant précis à Casablanca (UTC+1 l'hiver). */
function instant(iso: string): Date {
  return new Date(iso);
}

describe("configuration des délais", () => {
  it("applique 5 jours ouvrables à un accident et 2 au vol", () => {
    expect(DELAIS_PAR_TYPE.collision).toBe(5);
    expect(DELAIS_PAR_TYPE.vol).toBe(2);
    expect(delaiPourType("collision")).toBe(5);
    expect(delaiPourType("vol")).toBe(2);
  });

  it("retombe sur le délai par défaut pour un type inconnu", () => {
    expect(delaiPourType("meteorite")).toBe(DELAI_PAR_DEFAUT);
    expect(delaiPourType(null)).toBe(DELAI_PAR_DEFAUT);
    expect(delaiPourType(undefined)).toBe(DELAI_PAR_DEFAUT);
  });

  it("exclut le dimanche mais pas le samedi (usage marocain)", () => {
    expect(JOURS_EXCLUS).toContain(0);
    expect(JOURS_EXCLUS).not.toContain(6);
  });

  it("n'invente aucune date de fête lunaire", () => {
    // Les dates d'Aïd ne sont confirmées qu'au dernier moment : la liste
    // doit rester vide tant que l'agence ne l'a pas remplie.
    expect(JOURS_FERIES_MOBILES).toHaveLength(0);
    expect(JOURS_FERIES_FIXES.length).toBeGreaterThanOrEqual(10);
  });

  it("ne compte pas le jour de survenance", () => {
    expect(REGLE_DELAIS.compterJourSurvenance).toBe(false);
  });
});

describe("jours ouvrables", () => {
  it("reconnaît un dimanche comme non ouvrable", () => {
    // 2026-10-04 est un dimanche.
    expect(estJourOuvrable({ annee: 2026, mois: 10, jour: 4 })).toBe(false);
    expect(estJourOuvrable({ annee: 2026, mois: 10, jour: 3 })).toBe(true); // samedi
  });

  it("reconnaît un jour férié national fixe", () => {
    expect(estJourOuvrable({ annee: 2026, mois: 11, jour: 18 })).toBe(false); // Indépendance
    expect(estJourOuvrable({ annee: 2026, mois: 5, jour: 1 })).toBe(false); // Travail
  });

  it("saute les jours non ouvrables en avançant", () => {
    // Vendredi 2026-10-02 + 2 jours ouvrables → samedi 3 puis lundi 5
    // (le dimanche 4 ne compte pas).
    const arrivee = ajouterJoursOuvrables({ annee: 2026, mois: 10, jour: 2 }, 2);
    expect(cleJour(arrivee)).toBe("2026-10-05");
  });

  it("compte symétriquement le nombre de jours ouvrables entre deux dates", () => {
    expect(
      joursOuvrablesEntre({ annee: 2026, mois: 10, jour: 2 }, { annee: 2026, mois: 10, jour: 5 })
    ).toBe(2);
    expect(
      joursOuvrablesEntre({ annee: 2026, mois: 10, jour: 5 }, { annee: 2026, mois: 10, jour: 5 })
    ).toBe(0);
  });
});

describe("calculerDateLimiteDeclaration", () => {
  it("accorde 5 jours ouvrables à une collision, dimanche exclu", () => {
    // Sinistre vendredi 2026-10-02 à 15:30 (heure Maroc).
    // samedi 3 (1) ; dimanche 4 sauté ; lundi 5 (2), mardi 6 (3),
    // mercredi 7 (4), jeudi 8 (5) → échéance le 8 octobre.
    const limite = calculerDateLimiteDeclaration(instant("2026-10-02T14:30:00.000Z"), "collision");
    expect(cleJour(jourCivilMaroc(limite))).toBe("2026-10-08");
  });

  it("n'accorde que 2 jours ouvrables à un vol", () => {
    const limite = calculerDateLimiteDeclaration(instant("2026-10-02T14:30:00.000Z"), "vol");
    expect(cleJour(jourCivilMaroc(limite))).toBe("2026-10-05");
  });

  it("repousse l'échéance lorsqu'un férié national tombe dans le délai", () => {
    // Sinistre lundi 2026-11-16. Sans férié : 17, 18, 19, 20, 21 → 21/11.
    // Le 18 novembre (Indépendance) ne compte pas, le dimanche 22 non plus
    // → l'échéance glisse au lundi 23.
    const limite = calculerDateLimiteDeclaration(instant("2026-11-16T09:00:00.000Z"), "collision");
    expect(cleJour(jourCivilMaroc(limite))).toBe("2026-11-23");
  });

  it("raisonne en jour civil marocain, pas en UTC", () => {
    // 2026-01-01T00:30 heure du Maroc = 2025-12-31T23:30 UTC : le sinistre
    // doit être rattaché au 1er janvier, pas au 31 décembre.
    expect(cleJour(jourCivilMaroc(instant("2025-12-31T23:30:00.000Z")))).toBe("2026-01-01");
    expect(cleJour(jourCivilMaroc(instant("2025-12-31T12:00:00.000Z")))).toBe("2025-12-31");
  });

  it("ne déborde jamais sur le jour suivant", () => {
    // Piège classique : 23:59:59.999 converti sans précaution bascule au
    // lendemain et offre un jour de plus que la loi.
    for (const iso of ["2026-01-05T09:00:00.000Z", "2026-06-15T09:00:00.000Z", "2026-11-16T09:00:00.000Z"]) {
      const limite = calculerDateLimiteDeclaration(instant(iso), "collision");
      const jour = jourCivilMaroc(limite);
      expect(estJourOuvrable(jour)).toBe(true);
      expect(cleJour(jour)).toBe(cleJour(jourCivilMaroc(new Date(limite.getTime() - 1000))));
    }
  });

  it("expire à la fin du dernier jour ouvrable", () => {
    const limite = calculerDateLimiteDeclaration(instant("2026-10-02T14:30:00.000Z"), "collision");
    const heure = new Intl.DateTimeFormat("fr-MA", {
      timeZone: "Africa/Casablanca",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(limite);
    expect(heure).toBe(`${REGLE_DELAIS.heureLimite}:${REGLE_DELAIS.minuteLimite}`);
  });
});

describe("evaluerDelai — couleur du compte à rebours", () => {
  const sinistre = { dateHeure: instant("2026-10-02T14:30:00.000Z"), type: "collision" };

  it("est VERT tant qu'il reste de la marge", () => {
    const e = evaluerDelai(sinistre, instant("2026-10-03T10:00:00.000Z"));
    expect(e.etat).toBe("ok");
    expect(e.tone).toBe("success");
    expect(e.joursRestants).toBeGreaterThan(REGLE_DELAIS.seuilAlerteJours);
  });

  it("passe au JAUNE à J-2", () => {
    const e = evaluerDelai(sinistre, instant("2026-10-06T10:00:00.000Z"));
    expect(e.joursRestants).toBe(2);
    expect(e.etat).toBe("urgent");
    expect(e.tone).toBe("warning");
  });

  it("reste JAUNE le dernier jour", () => {
    const e = evaluerDelai(sinistre, instant("2026-10-08T10:00:00.000Z"));
    expect(e.joursRestants).toBe(0);
    expect(e.etat).toBe("aujourdhui");
    expect(e.tone).toBe("warning");
  });

  it("passe au ROUGE une fois l'échéance dépassée", () => {
    const e = evaluerDelai(sinistre, instant("2026-10-12T10:00:00.000Z"));
    expect(e.etat).toBe("retard");
    expect(e.tone).toBe("danger");
    expect(e.joursRetard).toBeGreaterThan(0);
  });

  it("arrête le compte à rebours dès que la déclaration est partie", () => {
    const e = evaluerDelai(
      { ...sinistre, dateDeclaration: instant("2026-10-06T09:00:00.000Z") },
      instant("2026-10-30T10:00:00.000Z")
    );
    expect(e.declare).toBe(true);
    expect(e.etat).toBe("declare");
    expect(e.tone).toBe("success");
    expect(e.joursRestants).toBeNull();
  });

  it("fournit un libellé dans les deux langues", () => {
    const e = evaluerDelai(sinistre, instant("2026-10-06T10:00:00.000Z"));
    expect(e.label.fr).toMatch(/jour/);
    expect(e.label.ar.length).toBeGreaterThan(0);
    expect(e.label.ar).not.toBe(e.label.fr);
  });
});

describe("restitution de la règle", () => {
  it("formate l'échéance dans les deux langues", () => {
    const limite = calculerDateLimiteDeclaration(instant("2026-10-02T14:30:00.000Z"), "collision");
    expect(formaterDateLimite(limite, "fr")).toMatch(/2026/);
    expect(formaterDateLimite(limite, "ar")).toMatch(/2026/);
  });

  it("explique d'où vient la date limite", () => {
    expect(expliquerRegle("collision", "fr")).toContain("5 jours ouvrables");
    expect(expliquerRegle("vol", "fr")).toContain("2 jours ouvrables");
    expect(expliquerRegle("collision", "ar")).toContain("5");
  });
});

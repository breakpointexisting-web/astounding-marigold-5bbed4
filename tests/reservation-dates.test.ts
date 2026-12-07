import { describe, expect, it } from "vitest";
import {
  FUSEAU_MAROC,
  ajouterJours,
  champDateHeureMaroc,
  cleJour,
  dateDuJourMaroc,
  decalageMaroc,
  diagnosticFuseauMaroc,
  heureDejaPasseAuMaroc,
  heureMaroc,
  instantEnMaroc,
  jourCivilMaroc,
  normaliserChampDateHeure,
} from "@/lib/date-maroc";
import {
  DUREE_PAR_DEFAUT_JOURS,
  HEURE_DEPART_PAR_DEFAUT,
  alerteDepartDejaPasse,
  champsDatesReservation,
  datesDefautNouvelleReservation,
  datesReservationExistante,
} from "@/lib/reservation-dates";

/* ============================================================
   PRÉ-REMPLISSAGE DE LA DATE DE DÉPART — « NOUVELLE RÉSERVATION »

   Ce qui est verrouillé ici, ce sont les RÈGLES, pas une date donnée :
     1. « aujourd'hui » se lit à l'horloge de Casablanca — jamais en UTC,
        jamais dans le fuseau de l'appareil, jamais via un décalage codé en dur ;
     2. départ = aujourd'hui, retour = aujourd'hui + 1 jour (24 h) ;
     3. le pré-remplissage ne s'applique qu'à la création ;
     4. une heure déjà passée est signalée, jamais bloquée ;
     5. durée, tarif, TVA, caution : non touchés — on vérifie juste que les
        dates proposées donnent bien 1 jour, quel que soit le fuseau.
   ============================================================ */

const CHAMP_DATE_HEURE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Formule de l'API (`/api/reservations`) et de l'aperçu du formulaire. */
function joursLoues(commeLeServeur: string, commeLeServeurFin: string): number {
  const s = new Date(commeLeServeur).getTime();
  const e = new Date(commeLeServeurFin).getTime();
  return Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)));
}

describe("date du jour — fuseau Africa/Casablanca", () => {
  it("utilise le fuseau IANA, pas un décalage fixe", () => {
    expect(FUSEAU_MAROC).toBe("Africa/Casablanca");
    // Deux dates historiques, en UTC+1 et en UTC+0, issues de la même zone IANA.
    expect(decalageMaroc(new Date("2026-08-10T12:00:00Z"))).toBe(60 * 60 * 1000);
    expect(decalageMaroc(new Date("2026-02-20T12:00:00Z"))).toBe(0);
  });

  it("conserve la date civile marocaine à minuit et demi", () => {
    // 00 h 30 à Casablanca = 23 h 30 UTC la VEILLE : un calcul en UTC (ou sur
    // Vercel, où `new Date().getDate()` suit UTC) proposerair le jour d'avant.
    expect(dateDuJourMaroc(new Date("2026-08-10T23:30:00Z"))).toBe("2026-08-11");
    expect(jourCivilMaroc(new Date("2026-08-10T23:30:00Z"))).toEqual({
      annee: 2026,
      mois: 8,
      jour: 11,
    });
    // 31 décembre 23 h 59 min 59 s et 999 ms UTC = 1er janvier au Maroc.
    expect(dateDuJourMaroc(new Date("2025-12-31T23:59:59.999Z"))).toBe("2026-01-01");
  });

  it("ignore le ramadan sans le connaître : UTC+0 pendant, UTC+1 autour", () => {
    // Fenêtre 2026 : du 15 février au 22 mars, le Maroc vit à UTC+0.
    // 23 h 30 UTC y est 23 h 30 local ; un décalage de +1 h codé en dur
    // ferait proposer le 20 février, soit une location décalée d'un jour.
    expect(dateDuJourMaroc(new Date("2026-02-19T23:30:00Z"))).toBe("2026-02-19");
    expect(heureMaroc(new Date("2026-02-19T23:30:00Z"))).toBe("23:30");
    // En août 2026, UTC+1 : le MÊME relevé UTC (23 h 30) est déjà minuit et
    // demi au Maroc, la date proposée bascule donc au lendemain. Une simple
    // lecture UTC, elle, resterait bloquée sur le jour précédent.
    expect(dateDuJourMaroc(new Date("2026-08-10T23:30:00Z"))).toBe("2026-08-11");
    expect(heureMaroc(new Date("2026-08-10T23:30:00Z"))).toBe("00:30");
    expect(datesDefautNouvelleReservation(new Date("2026-08-10T23:30:00Z")).depart).toBe("2026-08-11T12:00");
  });

  it("ajoute les jours sur le calendrier, pas sur 24 h UTC", () => {
    expect(ajouterJours({ annee: 2026, mois: 12, jour: 31 }, 1)).toEqual({
      annee: 2027,
      mois: 1,
      jour: 1,
    });
    expect(cleJour(ajouterJours({ annee: 2028, mois: 2, jour: 28 }, 1))).toBe("2028-02-29");
    expect(cleJour(ajouterJours({ annee: 2026, mois: 3, jour: 1 }, -1))).toBe("2026-02-28");
  });

  it("repasse d'un jour civil à l'instant et inversement", () => {
    const ramadan = { annee: 2026, mois: 2, jour: 20 };
    // 23:59:59.999 marocain, pendant le ramadan (UTC+0) : l'instant doit
    // rester le 20, et non basculer au 21 comme le ferait un +1 h supposé.
    expect(jourCivilMaroc(instantEnMaroc(ramadan, 23, 59, 59, 999))).toEqual(ramadan);
    expect(instantEnMaroc(ramadan, 0, 0).toISOString()).toBe("2026-02-20T00:00:00.000Z");
    // En août 2026 (UTC+1), minuit civil est la veille en UTC.
    expect(instantEnMaroc({ annee: 2026, mois: 8, jour: 10 }, 0, 0).toISOString()).toBe(
      "2026-08-09T23:00:00.000Z"
    );
  });

  it("normalise la valeur d'un champ datetime-local", () => {
    expect(normaliserChampDateHeure("2026-08-10T12:00:30")).toBe("2026-08-10T12:00");
    expect(normaliserChampDateHeure("2026-08-10 12:00")).toBe("2026-08-10T12:00");
    for (const invalide of [
      "",
      "   ",
      "2026-13-01T10:00", // mois inexistant
      "2026-02-30T10:00", // jour inexistant
      "2027-02-29T10:00", // 2027 n'est pas bissextile
      "2026-08-10T24:00", // heure hors bornes
      "abc",
      "2026-08-10", // date seule : pas de valeur d'heure
    ]) {
      expect(normaliserChampDateHeure(invalide)).toBeNull();
    }
    // 2028 EST bissextile : le 29 février reste une valeur valide.
    expect(normaliserChampDateHeure("2028-02-29T10:00")).toBe("2028-02-29T10:00");
  });

  it("écrit exactement ce qu'attend <input type=\"datetime-local\">", () => {
    const valeur = champDateHeureMaroc(new Date("2026-08-10T22:30:00Z"), 12, 0, 1);
    expect(valeur).toBe("2026-08-11T12:00");
    expect(valeur).toMatch(CHAMP_DATE_HEURE);
  });
});

describe("pré-remplissage « Nouvelle réservation »", () => {
  // Les heures de vérification demandées, exprimées en instants UTC avec la
  // date civile marocaine attendue et son lendemain.
  const INSTANTS_CASABLANCA: Array<[label: string, instant: string, jour: string, lendemain: string]> = [
    ["10 h 00", "2026-08-10T09:00:00Z", "2026-08-10", "2026-08-11"],
    ["23 h 30", "2026-08-10T22:30:00Z", "2026-08-10", "2026-08-11"],
    ["00 h 30", "2026-08-10T23:30:00Z", "2026-08-11", "2026-08-12"],
    ["00 h 00 pile", "2026-08-10T23:00:00Z", "2026-08-11", "2026-08-12"],
    ["23 h 59", "2026-08-10T22:59:00Z", "2026-08-10", "2026-08-11"],
    ["fin de mois", "2026-08-31T22:30:00Z", "2026-08-31", "2026-09-01"],
    ["fin d'année", "2025-12-31T23:30:00Z", "2026-01-01", "2026-01-02"],
    ["avant le 29 février 2028", "2028-02-28T22:30:00Z", "2028-02-28", "2028-02-29"],
  ];

  it.each(INSTANTS_CASABLANCA)("à %s au Maroc, le départ proposé est le jour local", (_label, instant, jour) => {
    const dates = datesDefautNouvelleReservation(new Date(instant));
    expect(dates.depart).toBe(`${jour}T12:00`);
    expect(dates.retour).toMatch(CHAMP_DATE_HEURE);
  });

  it.each(INSTANTS_CASABLANCA)("à %s, le retour est le lendemain du jour local", (_label, instant, _jour, lendemain) => {
    const dates = datesDefautNouvelleReservation(new Date(instant));
    expect(dates.retour).toBe(`${lendemain}T12:00`);
    expect(dates.retour).not.toBe(dates.depart);
  });

  it("ignore totalement le fuseau de l'appareil", () => {
    const instant = new Date("2026-08-10T23:30:00Z"); // 00 h 30 au Maroc
    const attendu = datesDefautNouvelleReservation(instant);
    const tzOrigine = process.env.TZ;
    for (const tz of ["UTC", "Asia/Tokyo", "America/Los_Angeles", "Europe/Paris", "America/Sao_Paulo"]) {
      process.env.TZ = tz;
      try {
        // Preuve que le fuseau local n'entre nulle part : un téléphone à
        // Tokyo (UTC+9) ou à Los Angeles (UTC-7) propose la MÊME date.
        expect(datesDefautNouvelleReservation(instant)).toEqual(attendu);
        expect(dateDuJourMaroc(instant)).toBe("2026-08-11");
      } finally {
        process.env.TZ = tzOrigine ?? "";
      }
    }
  });

  it("propose 24 h, donc une location d'un jour, quel que soit le fuseau", () => {
    const dates = datesDefautNouvelleReservation(new Date("2026-08-10T09:00:00Z"));
    expect(joursLoues(dates.depart, dates.retour)).toBe(DUREE_PAR_DEFAUT_JOURS);
    // Le navigateur et le serveur ne lisent pas la chaîne de la même façon ;
    // la durée proposée doit sortir identique dans les deux conventions.
    expect(joursLoues(`${dates.depart}Z`, `${dates.retour}Z`)).toBe(1);
    expect(joursLoues(`${dates.depart}-07:00`, `${dates.retour}-07:00`)).toBe(1);
  });

  it("garde la même heure aux deux bouts, quel que soit le réglage client", () => {
    const { heures, minutes } = HEURE_DEPART_PAR_DEFAUT;
    expect(heures).toBe(12); // ⚠️ valeur à confirmer avec le client
    expect(minutes).toBe(0);
    const dates = datesDefautNouvelleReservation(new Date("2026-08-10T23:30:00Z"));
    expect(dates.depart.slice(11)).toBe("12:00");
    expect(dates.retour.slice(11)).toBe("12:00");
  });

  it("se recalcule à chaque ouverture mais jamais en cours de saisie", () => {
    const premier = datesDefautNouvelleReservation(new Date("2026-08-10T22:30:00Z"));
    // Le formulaire garde la valeur choisie : seule une nouvelle ouverture
    // (nouvel instant) change la proposition. `useState` paresseux + aucun
    // `useEffect` de recalage côté composant.
    expect(premier.depart).toBe("2026-08-10T12:00");
    expect(datesDefautNouvelleReservation(new Date("2026-08-10T23:30:00Z")).depart).toBe("2026-08-11T12:00");
  });
});

describe("dates autour du 20 septembre 2026", () => {
  // La prévision de décalage peut évoluer avec IANA ; le formulaire doit
  // toujours proposer le jour local et son lendemain.
  it.each([
    ["2026-09-19", "2026-09-20"],
    ["2026-09-20", "2026-09-21"],
    ["2026-09-21", "2026-09-22"],
  ])("le %s à midi, propose le jour même puis le lendemain", (jour, lendemain) => {
    // À 11 h UTC, le jour civil reste identique des deux côtés du changement.
    const dates = datesDefautNouvelleReservation(new Date(`${jour}T11:00:00Z`));
    expect(dates.depart).toBe(`${jour}T12:00`);
    expect(dates.retour).toBe(`${lendemain}T12:00`);
    expect(joursLoues(dates.depart, dates.retour)).toBe(1);
  });

  it.each(["2026-09-19T23:30:00Z", "2026-09-20T23:30:00Z", "2026-12-31T23:30:00Z"])(
    "suit l’horloge IANA à %s sans supposer un décalage", (iso) => {
      const instant = new Date(iso);
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
      const get = (type: string) => parts.find(part => part.type === type)?.value;
      expect(dateDuJourMaroc(instant)).toBe(`${get("year")}-${get("month")}-${get("day")}`);
    },
  );

  it("garde une durée d’un jour de part et d’autre du 20/09/2026", () => {
    const avant = datesDefautNouvelleReservation(new Date("2026-09-19T22:30:00Z"));
    const apres = datesDefautNouvelleReservation(new Date("2026-09-21T22:30:00Z"));
    expect(avant).toEqual({ depart: "2026-09-19T12:00", retour: "2026-09-20T12:00" });
    expect(apres).toEqual({ depart: "2026-09-21T12:00", retour: "2026-09-22T12:00" });
    // Même forme, même écart, même durée : rien ne s'est inversé.
    expect(joursLoues(avant.depart, avant.retour)).toBe(joursLoues(apres.depart, apres.retour));
  });
});

describe("réservation existante : jamais retouchée", () => {
  const existante = {
    startDate: "2026-09-01T09:00:00.000Z",
    endDate: "2026-09-05T17:30:00.000Z",
  };

  it("rend les dates enregistrées à l'identique", () => {
    expect(champsDatesReservation(existante, new Date("2026-08-10T22:30:00Z"))).toEqual({
      depart: "2026-09-01T09:00",
      retour: "2026-09-05T17:30",
    });
    expect(datesReservationExistante(existante)).toEqual({
      depart: "2026-09-01T09:00",
      retour: "2026-09-05T17:30",
    });
  });

  it("ne pré-remplit rien à la modification, même à minuit et demi", () => {
    const modif = champsDatesReservation(existante, new Date("2026-08-10T23:30:00Z"));
    expect(modif.depart).not.toContain("2026-08-11");
    // …et la durée/montants d'origine se recalculent comme avant la bascule.
    expect(joursLoues(modif.depart, modif.retour)).toBe(5);
  });

  it("pré-remplit, elle, à la création", () => {
    expect(datesReservationExistante(null)).toBeNull();
    expect(champsDatesReservation(null, new Date("2026-08-10T22:30:00Z"))).toEqual({
      depart: "2026-08-10T12:00",
      retour: "2026-08-11T12:00",
    });
  });
});

describe("heure de départ déjà passée : avertissement, pas blocage", () => {
  it("signale un départ déjà écoulé, avec l'heure du Maroc", () => {
    const maintenant = new Date("2026-08-10T22:30:00Z"); // 23 h 30 au Maroc
    const alerte = alerteDepartDejaPasse(datesDefautNouvelleReservation(maintenant).depart, maintenant);
    expect(alerte).not.toBeNull();
    expect(alerte?.horloge).toBe("23:30");
  });

  it("reste muet le matin, avant l'heure par défaut", () => {
    const maintenant = new Date("2026-08-10T09:00:00Z"); // 10 h au Maroc
    expect(alerteDepartDejaPasse(datesDefautNouvelleReservation(maintenant).depart, maintenant)).toBeNull();
  });

  it("se tait dès que l'agent pousse la date plus loin", () => {
    const maintenant = new Date("2026-08-10T22:30:00Z");
    expect(alerteDepartDejaPasse("2026-08-12T12:00", maintenant)).toBeNull();
    // Égalité à la minute près : le départ est « maintenant », pas « passé ».
    expect(alerteDepartDejaPasse("2026-08-10T23:30", maintenant)).toBeNull();
    expect(heureDejaPasseAuMaroc("2026-08-10T23:29", maintenant)).toBe(true);
  });

  it("ne signale rien sur une valeur vide ou partielle", () => {
    const maintenant = new Date("2026-08-10T22:30:00Z");
    for (const valeur of ["", "   ", "2026-08-10", "au secours"]) {
      expect(alerteDepartDejaPasse(valeur, maintenant)).toBeNull();
    }
  });

  it("ignore le fuseau de l'appareil y compris pour l'avertissement", () => {
    const maintenant = new Date("2026-08-10T22:30:00Z");
    const attendu = alerteDepartDejaPasse("2026-08-10T12:00", maintenant);
    const tzOrigine = process.env.TZ;
    for (const tz of ["UTC", "Asia/Tokyo", "America/Los_Angeles"]) {
      process.env.TZ = tz;
      try {
        expect(alerteDepartDejaPasse("2026-08-10T12:00", maintenant)).toEqual(attendu);
      } finally {
        process.env.TZ = tzOrigine ?? "";
      }
    }
  });

  it("laisse le champ modifiable : aucune borne min/max n'est imposée", () => {
    // Un départ passé doit rester saisissable : la valeur calculée est une
    // simple proposition, y compris pour hier.
    const passes = ["2020-01-01T00:00", "2026-02-20T00:00"];
    const maintenant = new Date("2026-08-10T22:30:00Z");
    for (const valeur of passes) {
      expect(normaliserChampDateHeure(valeur)).toBe(valeur);
      expect(heureDejaPasseAuMaroc(valeur, maintenant)).toBe(true);
    }
  });
});

describe("source unique de la date du jour", () => {
  // « Utiliser la MÊME logique partout où la date du jour est calculée pour
  // ce champ » : le formulaire et l'aperçu tarifaire ne doivent jamais pouvoir
  // proposer un jour différent de celui retenu par le module de fuseau.
  const INSTANTS = [
    "2026-08-10T09:00:00Z",
    "2026-08-10T22:30:00Z",
    "2026-08-10T23:30:00Z",
    "2026-02-19T23:30:00Z", // ramadan, UTC+0
    "2026-12-31T23:59:59.999Z",
    "2026-09-20T11:00:00Z",
  ];

  it.each(INSTANTS)("au %s, départ = dateDuJourMaroc et retour = +1 jour civil", (iso) => {
    const instant = new Date(iso);
    const dates = datesDefautNouvelleReservation(instant);
    const jour = dateDuJourMaroc(instant);
    expect(dates.depart.slice(0, 10)).toBe(jour);
    expect(dates.retour.slice(0, 10)).toBe(cleJour(ajouterJours(jourCivilMaroc(instant), 1)));
    expect(dates.depart.slice(11)).toBe(dates.retour.slice(11)); // même heure aux deux bouts
  });

  it("le diagnostic décrit le même relevé que le formulaire", () => {
    const instant = new Date("2026-08-10T23:30:00Z");
    const diag = diagnosticFuseauMaroc(instant);
    expect(diag.fuseau).toBe("Africa/Casablanca");
    expect(diag.intlSupporte).toBe(true);
    expect(diag.dateMaroc).toBe(datesDefautNouvelleReservation(instant).depart.slice(0, 10));
    expect(diag.heureMaroc).toBe("00:30");
    expect(diag.decalageHeures).toBe(1);
    expect(diag.utcDerape).toBe(true); // l'UTC, lui, bien d'un jour à côté
    expect(diag.dateUtc).toBe("2026-08-10");
  });

  it("le diagnostic n'annonce aucune anomalie sur une date ordinaire", () => {
    const diag = diagnosticFuseauMaroc(new Date("2026-06-15T09:00:00Z"));
    expect(diag.utcDerape).toBe(false);
    expect(diag.decalageHeures).toBe(1);
  });
});

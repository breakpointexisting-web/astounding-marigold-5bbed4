import { describe, it, expect } from "vitest";
import {
  CANAUX_VALIDES,
  CIRCONSTANCES_VIDES,
  ETAPES_DECLARATION,
  TIERS_VIDE,
  construireMessageAssureur,
  libelleOption,
  normaliserCirconstances,
  normaliserPieces,
  normaliserTiers,
  objetMessageAssureur,
  piecesAttendues,
  piecesManquantes,
  TYPES_SINISTRE,
  type ContextePieces,
  type DonneesDeclaration,
} from "@/lib/sinistres/declaration";
import { segmenterBidi, segmentsVisuels, contientRtl } from "@/lib/sinistres/bidi";

const BASE: ContextePieces = {
  type: "collision",
  blesses: false,
  pvPolice: false,
  constatAmiable: true,
  avecTiers: true,
};

const DOSSIER: DonneesDeclaration = {
  reference: "SIN-2026-0007",
  dateHeure: "2026-10-02T14:30:00.000Z",
  ville: "Casablanca",
  adresse: "Bd Zerktouni",
  type: "collision",
  responsabilite: "a_determiner",
  blesses: false,
  constatAmiable: true,
  pvPolice: true,
  pvNumero: "PV-2026-8841",
  pvAutorite: "police",
  vehicule: { marque: "Dacia", modele: "Logan", plaque: "12345-A-6", annee: 2024 },
  conducteurNom: "Youssef El Amrani",
  conducteurCin: "BK123456",
  reservationReference: "RES-2026-0145",
  assureurNom: "Wafa Assurance",
  numeroPolice: "POL-998877",
  numeroDossierAssureur: null,
  montantEstime: 18500,
  franchise: 2500,
  circonstances: { ...CIRCONSTANCES_VIDES, meteo: "pluie", recit: "Feu rouge grillé par le tiers." },
  tiers: [{ ...TIERS_VIDE, nom: "Mohamed Benali", vehicleImmatriculation: "55667-B-12" }],
  pieces: [{ id: "constat_amiable", fournie: true, reference: "n° 2026-554" }],
  agence: { nom: "AHMED-RED-CARS", ville: "Casablanca", telephone: "+212 522 000 000" },
};

describe("assistant de déclaration", () => {
  it("compte exactement quatre étapes, dans l'ordre demandé", () => {
    expect(ETAPES_DECLARATION.map((e) => e.id)).toEqual([
      "circonstances",
      "tiers",
      "documents",
      "recapitulatif",
    ]);
  });

  it("n'accepte que les canaux de déclaration connus", () => {
    expect(CANAUX_VALIDES).toContain("email");
    expect(CANAUX_VALIDES).toContain("agence");
    expect(CANAUX_VALIDES).not.toContain("pigeon");
  });
});

describe("check-list des pièces", () => {
  it("s'adapte au contexte du sinistre", () => {
    const sansTiers = piecesAttendues({ ...BASE, avecTiers: false, constatAmiable: false });
    expect(sansTiers.map((p) => p.id)).not.toContain("coordonnees_tiers");

    const avecTiers = piecesAttendues(BASE);
    expect(avecTiers.map((p) => p.id)).toContain("coordonnees_tiers");
    expect(avecTiers.map((p) => p.id)).toContain("constat_amiable");
  });

  it("exige le certificat médical dès qu'il y a des blessés", () => {
    const ids = piecesAttendues({ ...BASE, blesses: true }).map((p) => p.id);
    expect(ids).toContain("certificat_medical");
    expect(ids).toContain("pv_autorite");
  });

  it("exige un récépissé de plainte pour un vol et retire les photos", () => {
    const ids = piecesAttendues({ ...BASE, type: "vol" }).map((p) => p.id);
    expect(ids).toContain("recepisse_plainte");
    expect(ids).not.toContain("photos_degats");
  });

  it("liste les pièces obligatoires non cochées", () => {
    const manquantes = piecesManquantes(BASE, [{ id: "constat_amiable", fournie: true, reference: "" }]);
    const ids = manquantes.map((p) => p.id);
    expect(ids).toContain("carte_grise");
    expect(ids).not.toContain("constat_amiable");
    // Une pièce facultative n'apparaît jamais comme manquante.
    expect(ids).not.toContain("photos_degats");
  });
});

describe("normalisation des colonnes JSONB", () => {
  it("rejette les valeurs inconnues et borne les nombres", () => {
    const c = normaliserCirconstances({
      meteo: "tempête de sable",
      luminosite: "nuit_eclairee",
      vitesseEstimee: 9999,
      vehiculeRoulant: "oui",
      recit: 42,
    });
    expect(c.meteo).toBeNull();
    expect(c.luminosite).toBe("nuit_eclairee");
    expect(c.vitesseEstimee).toBeNull();
    expect(c.vehiculeRoulant).toBeNull();
    expect(c.recit).toBe("");
  });

  it("ignore les pièces inconnues et dédoublonne", () => {
    const p = normaliserPieces([
      { id: "carte_grise", fournie: true },
      { id: "carte_grise", fournie: false },
      { id: "licorne", fournie: true },
      "n'importe quoi",
    ]);
    expect(p).toHaveLength(1);
    expect(p[0]).toEqual({ id: "carte_grise", fournie: true, reference: "" });
  });

  it("écarte les tiers sans nom et plafonne la liste", () => {
    const t = normaliserTiers([
      { nom: "  ", telephone: "0600000000" },
      { nom: "Salma Idrissi", typePartie: "temoin" },
      { nom: "Inconnu", typePartie: "extraterrestre" },
    ]);
    expect(t).toHaveLength(2);
    expect(t[0].typePartie).toBe("temoin");
    expect(t[1].typePartie).toBe("tiers"); // type invalide → repli
  });

  it("accepte n'importe quelle entrée sans lever d'exception", () => {
    expect(() => normaliserCirconstances(null)).not.toThrow();
    expect(normaliserPieces(null)).toEqual([]);
    expect(normaliserTiers("boum")).toEqual([]);
  });
});

describe("message prêt à envoyer", () => {
  it("compose un objet exploitable en français et en arabe", () => {
    const fr = objetMessageAssureur(DOSSIER, "fr");
    expect(fr).toContain("SIN-2026-0007");
    expect(fr).toContain("12345-A-6");
    expect(fr).toContain("POL-998877");

    const ar = objetMessageAssureur(DOSSIER, "ar");
    expect(ar).toContain("SIN-2026-0007");
    expect(contientRtl(ar)).toBe(true);
  });

  it("reprend les faits, le délai et les tiers dans le corps du message", () => {
    const fr = construireMessageAssureur(DOSSIER, "fr");
    expect(fr).toContain("Dacia Logan");
    expect(fr).toContain("Mohamed Benali");
    expect(fr).toContain("Feu rouge grillé par le tiers.");
    expect(fr).toContain("PV-2026-8841");
    // L'échéance doit figurer noir sur blanc dans le message.
    expect(fr).toMatch(/2026/);
  });

  it("produit une version arabe distincte et non vide", () => {
    const ar = construireMessageAssureur(DOSSIER, "ar");
    expect(ar.length).toBeGreaterThan(200);
    expect(contientRtl(ar)).toBe(true);
    expect(ar).not.toBe(construireMessageAssureur(DOSSIER, "fr"));
  });

  it("traduit les libellés d'option", () => {
    expect(libelleOption(TYPES_SINISTRE, "vol", "fr")).toBe("Vol");
    expect(libelleOption(TYPES_SINISTRE, "vol", "ar")).toBe("سرقة");
    // Valeur inconnue : on montre l'identifiant brut plutôt que de masquer
    // une donnée que l'assureur verra passer.
    expect(libelleOption(TYPES_SINISTRE, "inconnu", "fr")).toBe("inconnu");
    expect(libelleOption(TYPES_SINISTRE, null, "fr")).toBe("");
  });
});

describe("ordonnancement bidirectionnel (PDF arabe)", () => {
  it("isole un nombre latin au milieu d'un texte arabe", () => {
    const segments = segmenterBidi("الوثيقة رقم 1234", true);
    const latin = segments.find((s) => !s.rtl);
    expect(latin?.texte.trim()).toBe("1234");
  });

  it("rend les segments dans l'ordre visuel : le latin passe à gauche", () => {
    const visuels = segmentsVisuels("الوثيقة رقم 1234", true);
    expect(visuels[0].rtl).toBe(false);
    expect(visuels[0].texte.trim()).toBe("1234");
  });

  it("garde une ligne purement latine intacte, ponctuation finale comprise", () => {
    // Une phrase française affichée dans un document arabe ne doit pas
    // voir son point final partir à l'autre bout de la ligne.
    const segments = segmenterBidi("Aile avant droite enfoncée.", true);
    expect(segments).toHaveLength(1);
    expect(segments[0].rtl).toBe(false);
    expect(segments[0].texte).toBe("Aile avant droite enfoncée.");
  });

  it("colle un signe de bord au voisin plutôt qu'au contexte", () => {
    // Le « + » d'un numéro de téléphone doit rester avec le numéro.
    const visuels = segmentsVisuels("+212 522 000 000 · المغرب", true);
    const latin = visuels.find((s) => !s.rtl);
    expect(latin?.texte).toContain("+212");
  });

  it("applique le miroir aux parenthèses d'un segment arabe", () => {
    const segments = segmenterBidi("محضر ودي (إلزامي)", true);
    const arabe = segments.find((s) => s.rtl);
    expect(arabe?.texte).toContain("(");
    expect(arabe?.texte).toContain(")");
  });

  it("supprime les marques de direction invisibles", () => {
    const segments = segmenterBidi("\u200Fالحادث\u200E", true);
    expect(segments.map((s) => s.texte).join("")).toBe("الحادث");
  });

  it("détecte la présence d'arabe", () => {
    expect(contientRtl("الحادث")).toBe(true);
    expect(contientRtl("Collision")).toBe(false);
  });
});

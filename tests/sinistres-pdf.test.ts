import { describe, it, expect } from "vitest";
import zlib from "node:zlib";
import { genererPdfDeclaration, policesArabesDisponibles } from "@/lib/sinistres/pdf";
import { CIRCONSTANCES_VIDES, TIERS_VIDE, type DonneesDeclaration } from "@/lib/sinistres/declaration";

/**
 * Déclaration PDF bilingue (module Sinistres, phase 2).
 *
 * Objectif : garantir qu'un PDF valide et non trivial sort dans les DEUX
 * langues, que la police arabe est bien embarquée et que les champs
 * saisis arrivent réellement dans le document. Le rendu visuel, lui, se
 * contrôle à l'œil — il n'est pas verrouillé ici.
 */

const DOSSIER: DonneesDeclaration = {
  reference: "SIN-2026-0007",
  dateHeure: "2026-10-02T14:30:00.000Z",
  ville: "Casablanca",
  adresse: "Bd Zerktouni, angle rue Ibnou Mounir",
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
  circonstances: {
    ...CIRCONSTANCES_VIDES,
    meteo: "pluie",
    luminosite: "jour",
    typeVoie: "voie_urbaine",
    etatChaussee: "mouille",
    pointChoc: "avant_droit",
    vitesseEstimee: 40,
    vehiculeRoulant: true,
    remorquage: false,
    recit:
      "Le véhicule circulait boulevard Zerktouni lorsqu'un véhicule venant de la droite a grillé le feu rouge.",
    degatsApparents: "Aile avant droite enfoncée, optique cassé, pare-chocs fendu.",
  },
  tiers: [
    { ...TIERS_VIDE, nom: "Mohamed Benali", cin: "AB998877", telephone: "0612345678", vehicleImmatriculation: "55667-B-12", assureur: "AXA Assurance Maroc", numeroPolice: "AX-5566" },
    { ...TIERS_VIDE, typePartie: "temoin", nom: "Salma Idrissi", telephone: "0699887766", observations: "Piéton présent sur le trottoir" },
  ],
  pieces: [
    { id: "constat_amiable", fournie: true, reference: "n° 2026-554" },
    { id: "carte_grise", fournie: true, reference: "" },
    { id: "permis_conducteur", fournie: false, reference: "" },
  ],
  agence: {
    nom: "AHMED-RED-CARS",
    ville: "Casablanca",
    adresse: "12 Bd Mohammed V",
    telephone: "+212 522 000 000",
    email: "contact@ahmed-red-cars.ma",
    ice: "00245789000047",
  },
};

const EDITION = { dateEdition: new Date("2026-10-05T09:00:00Z"), maintenant: new Date("2026-10-05T09:00:00Z") };

/**
 * Texte dessiné dans le PDF.
 *
 * Deux obstacles : pdfkit compresse les flux de contenu, et il écrit les
 * chaînes sous forme hexadécimale dans des opérateurs `TJ` entrecoupés de
 * valeurs de crénage. On décompresse, puis on recolle les morceaux.
 * Suffisant pour les polices latines — l'arabe, lui, se contrôle à l'œil.
 */
function textePdf(buf: Buffer): string {
  const brut = buf.toString("latin1");
  const flux: string[] = [brut];

  const motif = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(brut)) !== null) {
    const debut = m.index + m[0].length;
    const fin = brut.indexOf("endstream", debut);
    if (fin < 0) continue;
    try {
      flux.push(zlib.inflateSync(Buffer.from(brut.slice(debut, fin), "latin1")).toString("latin1"));
    } catch {
      /* flux non compressé ou police binaire : sans intérêt ici */
    }
  }

  const morceaux: string[] = [];
  for (const contenu of flux) {
    for (const trouve of contenu.matchAll(/<([0-9A-Fa-f\s]+)>/g)) {
      const hex = trouve[1].replace(/\s+/g, "");
      if (hex.length % 2 !== 0) continue;
      morceaux.push(Buffer.from(hex, "hex").toString("latin1"));
    }
    for (const trouve of contenu.matchAll(/\(((?:\\.|[^()\\])*)\)/g)) {
      morceaux.push(trouve[1].replace(/\\([()\\])/g, "$1"));
    }
  }
  return morceaux.join("");
}

describe("PDF de déclaration", () => {
  it("embarque les polices arabes dans le dépôt", () => {
    // Sans ces fichiers la version AR est impossible : le test doit tomber
    // ici, pas en production.
    expect(policesArabesDisponibles()).toBe(true);
  });

  it("produit un PDF français valide et non trivial", async () => {
    const buf = await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION });
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(5000);
    expect(buf.subarray(buf.length - 10).toString("latin1")).toContain("%%EOF");
  });

  it("produit un PDF arabe valide avec la police embarquée", async () => {
    const buf = await genererPdfDeclaration(DOSSIER, { lang: "ar", ...EDITION });
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(5000);
    // Une police non embarquée rendrait des carrés vides chez l'assureur.
    expect(buf.toString("latin1")).toContain("NotoNaskhArabic");
  });

  it("reprend les données saisies dans le document français", async () => {
    const buf = await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION });
    const texte = textePdf(buf);
    for (const attendu of [
      "SIN-2026-0007",
      "12345-A-6",
      "POL-998877",
      "Mohamed Benali",
      "DÉCLARATION DE SINISTRE",
      "Date limite de déclaration",
    ]) {
      expect(texte).toContain(attendu);
    }
  });

  it("imprime l'échéance calculée et la règle appliquée", async () => {
    const texte = textePdf(await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION }));
    // Sinistre du 2 octobre 2026 (vendredi) + 5 jours ouvrables → 8 octobre.
    expect(texte).toContain("8 octobre 2026");
    expect(texte).toContain("jours ouvrables");
  });

  it("génère deux documents distincts selon la langue", async () => {
    const fr = await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION });
    const ar = await genererPdfDeclaration(DOSSIER, { lang: "ar", ...EDITION });
    expect(fr.length).not.toBe(ar.length);
  });

  it("reste déterministe à date d'édition figée", async () => {
    const a = await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION });
    const b = await genererPdfDeclaration(DOSSIER, { lang: "fr", ...EDITION });
    expect(a.length).toBe(b.length);
  });

  it("supporte un dossier minimal sans tiers ni pièces", async () => {
    const minimal: DonneesDeclaration = {
      ...DOSSIER,
      circonstances: CIRCONSTANCES_VIDES,
      tiers: [],
      pieces: [],
      assureurNom: null,
      numeroPolice: null,
      reservationReference: null,
      conducteurNom: null,
      conducteurCin: null,
      pvPolice: false,
      pvNumero: null,
      pvAutorite: null,
    };
    for (const lang of ["fr", "ar"] as const) {
      const buf = await genererPdfDeclaration(minimal, { lang, ...EDITION });
      expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    }
  });
});

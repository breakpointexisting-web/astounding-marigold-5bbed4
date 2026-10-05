// =============================================================================
// Sinistres — phase 3 : constat amiable numérique (modèle + export PDF).
// =============================================================================

import zlib from "node:zlib";
import { describe, it, expect } from "vitest";
import {
  CIRCONSTANCES_CONSTAT,
  CONSTAT_VIDE,
  MENTION_CONSTAT,
  PARTIE_VIDE,
  casesSensibles,
  constatComplet,
  estCirconstanceValide,
  libelleCirconstance,
  nombreCasesCochees,
  progressionConstat,
  validerConstat,
  type DonneesConstat,
} from "@/lib/sinistres/constat";
import { genererPdfConstat } from "@/lib/sinistres/constat-pdf";
import { policesArabesDisponibles } from "@/lib/sinistres/pdf-base";

// ---------------------------------------------------------------------------
// Extraction du texte d'un PDF pdfkit.
//
// pdfkit écrit le texte des pages sous forme de chaînes HEXADÉCIMALES dans
// des tableaux TJ, à l'intérieur d'un flux compressé Flate : chercher dans
// le buffer brut ne donne rien. Il faut décompresser chaque `stream…
// endstream` puis décoder chaque bloc <hex>. (Repris de sinistres-pdf.test.ts.)
// ---------------------------------------------------------------------------
function textePdf(buf: Buffer): string {
  // Le tableau /ID du trailer est un couple d'octets ALÉATOIRES écrit en
  // hexadécimal : il serait capté par le balayage <hex> ci-dessous et
  // rendrait toute comparaison instable. On l'écarte d'emblée.
  const brut = buf.toString("latin1").replace(/\/ID\s*\[[^\]]*\]/g, "");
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

function nombreDePages(buf: Buffer): number {
  return (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
}

// 1×1 PNG blanc : suffisant pour vérifier l'ancrage des images.
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const CONSTAT: DonneesConstat = {
  ...CONSTAT_VIDE,
  date: "2026-10-02",
  heure: "14:30",
  lieuVille: "Casablanca",
  lieuAdresse: "Boulevard Zerktouni",
  blesses: true,
  degatsAutres: false,
  temoins: [{ nom: "Youssef Alami", adresse: "Casablanca", telephone: "0661223344" }],
  croquis: PNG_1PX,
  A: {
    ...PARTIE_VIDE,
    assureNom: "AHMED RED CARS",
    vehiculeMarque: "Dacia",
    vehiculeType: "Logan",
    vehiculeImmatriculation: "12345-A-6",
    assuranceCompagnie: "Wafa Assurance",
    assuranceNumeroPolice: "POL-998877",
    conducteurNom: "Benjelloun",
    conducteurPrenom: "Karim",
    conducteurPermisNumero: "P-556677",
    pointChoc: "Aile avant droite",
    degatsApparents: "Pare-chocs enfonce",
    circonstances: ["roulait_giratoire"],
    signature: PNG_1PX,
  },
  B: {
    ...PARTIE_VIDE,
    assureNom: "El Fassi",
    vehiculeMarque: "Renault",
    vehiculeType: "Clio",
    vehiculeImmatriculation: "78901-B-12",
    assuranceCompagnie: "RMA Assurance",
    assuranceNumeroPolice: "RMA-445566",
    conducteurNom: "El Fassi",
    conducteurPrenom: "Nadia",
    conducteurPermisNumero: "P-889900",
    pointChoc: "Flanc arriere gauche",
    degatsApparents: "Portiere rayee",
    circonstances: ["changeait_file", "doublait"],
    signature: PNG_1PX,
  },
};

const AGENCE = { nom: "AHMED RED CARS", ville: "Casablanca", telephone: "0522998877" };
const PIN = new Date("2026-10-05T09:00:00Z");

// ---------------------------------------------------------------------------
describe("les 17 circonstances de l'imprimé", () => {
  it("compte exactement 17 cases, numérotées de 1 à 17 dans l'ordre", () => {
    expect(CIRCONSTANCES_CONSTAT).toHaveLength(17);
    expect(CIRCONSTANCES_CONSTAT.map((c) => c.numero)).toEqual(
      Array.from({ length: 17 }, (_, i) => i + 1)
    );
  });

  it("porte un identifiant et un libellé bilingue uniques", () => {
    const ids = new Set(CIRCONSTANCES_CONSTAT.map((c) => c.id));
    expect(ids.size).toBe(17);
    for (const c of CIRCONSTANCES_CONSTAT) {
      expect(c.label.fr.length).toBeGreaterThan(3);
      // Au moins un caractère arabe dans la traduction.
      expect(c.label.ar).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it("marque comme engageantes les cases 2, 4, 8, 10, 14, 15 et 17", () => {
    // Cases que les barèmes des compagnies retiennent le plus souvent.
    const sensibles = CIRCONSTANCES_CONSTAT.filter((c) => c.responsabiliteFrequente);
    expect(sensibles.map((c) => c.numero)).toEqual([2, 4, 8, 10, 14, 15, 17]);
  });

  it("valide et traduit les identifiants", () => {
    expect(estCirconstanceValide("doublait")).toBe(true);
    expect(estCirconstanceValide("faisait_demi_tour")).toBe(false);
    expect(libelleCirconstance("doublait", "fr")).toBe("doublait");
    expect(libelleCirconstance("doublait", "ar")).toContain("التجاوز");
    expect(libelleCirconstance("inconnu", "fr")).toBe("inconnu");
  });

  it("compte les cases cochées et repère les cases sensibles", () => {
    expect(nombreCasesCochees(CONSTAT.A)).toBe(1);
    expect(nombreCasesCochees(CONSTAT.B)).toBe(2);
    // « changeait de file » (10) est engageante, « doublait » (11) non.
    expect(casesSensibles(CONSTAT.B).map((c) => c.numero)).toEqual([10]);
    expect(casesSensibles(CONSTAT.A)).toHaveLength(0);
  });

  it("ne compte pas une circonstance hors nomenclature", () => {
    const bidon = { ...PARTIE_VIDE, circonstances: ["doublait", "n_importe_quoi"] };
    expect(nombreCasesCochees(bidon)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe("validation du constat", () => {
  it("accepte un constat complet", () => {
    expect(constatComplet(CONSTAT)).toBe(true);
    expect(validerConstat(CONSTAT).filter((p) => p.bloquant)).toHaveLength(0);
    expect(progressionConstat(CONSTAT)).toBe(100);
  });

  it("refuse un constat vide et le dit dans les deux langues", () => {
    const problemes = validerConstat(CONSTAT_VIDE);
    expect(constatComplet(CONSTAT_VIDE)).toBe(false);
    expect(problemes.length).toBeGreaterThan(5);
    for (const p of problemes) {
      expect(p.message.fr.length).toBeGreaterThan(3);
      expect(p.message.ar).toMatch(/[\u0600-\u06FF]/);
    }
    expect(progressionConstat(CONSTAT_VIDE)).toBeLessThan(30);
  });

  it("exige immatriculation, assurance, conducteur, circonstance et signature des DEUX côtés", () => {
    const sansB = { ...CONSTAT, B: { ...PARTIE_VIDE } };
    const champs = validerConstat(sansB)
      .filter((p) => p.bloquant)
      .map((p) => p.champ);
    expect(champs).toContain("B.vehiculeImmatriculation");
    expect(champs).toContain("B.assuranceCompagnie");
    expect(champs).toContain("B.assuranceNumeroPolice");
    expect(champs).toContain("B.conducteurNom");
    expect(champs).toContain("B.circonstances");
    expect(champs).toContain("B.signature");
    // Le côté A, lui, reste valide.
    expect(champs.filter((c) => c.startsWith("A."))).toHaveLength(0);
  });

  it("ne bloque pas sur le croquis ni sur le numéro de permis", () => {
    // Un constat se remplit au bord de la route : ces éléments sont
    // souhaitables mais ne doivent pas empêcher la transmission.
    const sansCroquis = { ...CONSTAT, croquis: null };
    expect(constatComplet(sansCroquis)).toBe(true);
    const probleme = validerConstat(sansCroquis).find((p) => p.champ === "croquis");
    expect(probleme?.bloquant).toBe(false);

    const sansPermis = { ...CONSTAT, A: { ...CONSTAT.A, conducteurPermisNumero: "" } };
    expect(constatComplet(sansPermis)).toBe(true);
  });

  it("réclame le détail des autres dégâts sans bloquer", () => {
    const d = { ...CONSTAT, degatsAutres: true, degatsAutresDetail: "" };
    const probleme = validerConstat(d).find((p) => p.champ === "degatsAutresDetail");
    expect(probleme).toBeDefined();
    expect(probleme!.bloquant).toBe(false);
    expect(constatComplet(d)).toBe(true);
  });

  it("rappelle que le constat n'est pas une reconnaissance de responsabilité", () => {
    expect(MENTION_CONSTAT.fr).toMatch(/pas une reconnaissance de responsabilité/i);
    expect(MENTION_CONSTAT.ar).toMatch(/[\u0600-\u06FF]/);
  });
});

// ---------------------------------------------------------------------------
describe("export PDF bilingue", () => {
  const dispo = policesArabesDisponibles();

  it.skipIf(!dispo)("produit un PDF de 2 pages en français", async () => {
    const buf = await genererPdfConstat(CONSTAT, {
      lang: "fr",
      reference: "SIN-2026-0007",
      agence: AGENCE,
      dateEdition: PIN,
    });
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    // Recto / verso, comme l'imprimé papier — et surtout pas de 3e page
    // blanche ajoutée par un dépassement du maxY de pdfkit.
    expect(nombreDePages(buf)).toBe(2);
  });

  it.skipIf(!dispo)("imprime les DEUX langues sur la même feuille", async () => {
    const buf = await genererPdfConstat(CONSTAT, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    const texte = textePdf(buf);
    // Libellés français présents…
    expect(texte).toContain("Constat amiable");
    expect(texte).toContain("CIRCONSTANCES");
    // …et la police arabe réellement embarquée (sous-ensemble Noto Naskh).
    expect(buf.toString("latin1")).toMatch(/NotoNaskhArabic/);
  });

  it.skipIf(!dispo)("reporte les données des deux véhicules", async () => {
    const buf = await genererPdfConstat(CONSTAT, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    const texte = textePdf(buf);
    for (const attendu of [
      "12345-A-6",
      "78901-B-12",
      "Wafa Assurance",
      "RMA Assurance",
      "POL-998877",
      "RMA-445566",
      "Benjelloun",
      "Casablanca",
    ]) {
      expect(texte).toContain(attendu);
    }
  });

  it.skipIf(!dispo)("reporte le nombre de cases cochées de chaque côté", async () => {
    const buf = await genererPdfConstat(CONSTAT, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    const texte = textePdf(buf);
    expect(texte).toContain("Nombre de cases");
    // Les 17 numéros de l'imprimé figurent dans la colonne centrale.
    expect(texte).toContain("17");
  });

  it.skipIf(!dispo)("génère aussi la version à mise en page arabe", async () => {
    const buf = await genererPdfConstat(CONSTAT, {
      lang: "ar",
      reference: "SIN-2026-0007",
      agence: AGENCE,
      dateEdition: PIN,
    });
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    expect(nombreDePages(buf)).toBe(2);
    // Le français reste imprimé : le document est bilingue dans les deux sens.
    expect(textePdf(buf)).toContain("CIRCONSTANCES");
  });

  it.skipIf(!dispo)("reste générable sans croquis ni signatures", async () => {
    const nu: DonneesConstat = {
      ...CONSTAT,
      croquis: null,
      A: { ...CONSTAT.A, signature: null },
      B: { ...CONSTAT.B, signature: null },
    };
    const buf = await genererPdfConstat(nu, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    expect(nombreDePages(buf)).toBe(2);
  });

  it.skipIf(!dispo)("n'explose pas sur une image corrompue", async () => {
    // Une data URL valide en forme mais au contenu illisible ne doit pas
    // faire échouer tout l'export : le cadre reste simplement vide.
    const casse: DonneesConstat = {
      ...CONSTAT,
      croquis: "data:image/png;base64,QUJDREVG",
    };
    const buf = await genererPdfConstat(casse, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
  });

  it.skipIf(!dispo)("produit un document déterministe à date d'édition fixée", async () => {
    const a = await genererPdfConstat(CONSTAT, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    const b = await genererPdfConstat(CONSTAT, { lang: "fr", agence: AGENCE, dateEdition: PIN });
    // On compare le seul TEXTE LISIBLE, en neutralisant les deux éléments
    // qu'un PDF fait forcément varier d'une génération à l'autre :
    // l'identifiant aléatoire du document (/ID) et l'horodatage de création.
    const lisible = (pdf: Buffer) =>
      textePdf(pdf)
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/D:\d{14}Z?/g, "D:<date>"); // horodatage de création du fichier
    expect(lisible(a)).toBe(lisible(b));
    expect(lisible(a)).toContain("Constat amiable");
  });
});

// =============================================================================
// Sinistres — phase 2 : PDF DE DÉCLARATION PRÉ-REMPLI (FR et AR) — SERVEUR.
//
// Un seul générateur produit les deux versions : la mise en page est
// MIROIR en arabe (titres et valeurs calés à droite, colonnes inversées),
// exactement comme l'interface en RTL.
//
// Rendu arabe :
//  - police Noto Naskh Arabic (SIL OFL, public/fonts/) embarquée dans le PDF ;
//    pdfkit/fontkit applique le façonnage contextuel (formes initiale,
//    médiane, finale) et inverse l'ordre des glyphes d'un segment arabe ;
//  - l'algorithme bidirectionnel manquant est fourni par `bidi.ts` : chaque
//    ligne est découpée en segments arabes / latins dessinés séparément,
//    pour que les plaques, dates, montants et numéros de police restent
//    lisibles au milieu d'une phrase arabe ;
//  - le retour à la ligne est calculé à la main (le `LineWrapper` de pdfkit
//    casserait l'ordre visuel des lignes arabes).
//
// Le PDF est un DOCUMENT DE TRAVAIL destiné à être transmis à l'assureur.
// Il ne remplace pas l'imprimé propre à la compagnie lorsqu'elle en impose un.
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

import {
  evaluerDelai,
  expliquerRegle,
  formaterDateLimite,
  type EvaluationDelai,
} from "@/lib/sinistres/delais";
import {
  ETAT_CHAUSSEE,
  LUMINOSITE,
  METEO,
  PIECES_DECLARATION,
  POINT_CHOC,
  RESPONSABILITES,
  TYPES_PARTIE,
  TYPES_SINISTRE,
  TYPE_VOIE,
  libelleOption,
  type DonneesDeclaration,
  type Lang,
} from "@/lib/sinistres/declaration";
import { segmentsVisuels } from "@/lib/sinistres/bidi";

// ----------------------------------------------------------------------------
// Jetons graphiques — repris de DESIGN-SYSTEM.md (thème clair).
// ----------------------------------------------------------------------------
const COULEURS = {
  marque: "#B5122B", // --brand-base
  marqueTexte: "#981024", // --brand-text
  encre: "#061B31", // --neutral-900
  texte: "#273951", // --neutral-800
  attenue: "#5F6F88", // --neutral-600
  bordure: "#E5EDF5", // --border
  surface: "#F6F9FC", // --neutral-100
  blanc: "#FFFFFF",
  succesFond: "#DEF6E7",
  succesTexte: "#0A7D4E",
  alerteFond: "#FFF8E1",
  alerteTexte: "#8A5A00",
  dangerFond: "#FDEDEB",
  dangerTexte: "#C13515",
  accent: "#F5B301", // --accent-secondary (jaune, mise en avant non sémantique)
};

const MARGE = 44;
const A4_LARGEUR = 595.28;
const A4_HAUTEUR = 841.89;
const LARGEUR_UTILE = A4_LARGEUR - MARGE * 2;

const POLICE_AR_REGULIERE = "NotoNaskhArabic";
const POLICE_AR_GRASSE = "NotoNaskhArabic-Bold";

type Doc = InstanceType<typeof PDFDocument>;

/** Chemin des polices arabes : `public/` est copié dans la sortie standalone. */
function cheminPolice(fichier: string): string {
  return path.join(process.cwd(), "public", "fonts", fichier);
}

/** Les polices arabes sont-elles disponibles sur le serveur ? */
export function policesArabesDisponibles(): boolean {
  return (
    fs.existsSync(cheminPolice("NotoNaskhArabic-Regular.ttf")) &&
    fs.existsSync(cheminPolice("NotoNaskhArabic-Bold.ttf"))
  );
}

// ----------------------------------------------------------------------------
// Contexte de dessin : encapsule la direction d'écriture.
// ----------------------------------------------------------------------------
class Page {
  readonly doc: Doc;
  readonly rtl: boolean;
  y = MARGE;

  constructor(doc: Doc, rtl: boolean) {
    this.doc = doc;
    this.rtl = rtl;
  }

  normale(taille: number, couleur: string = COULEURS.texte): this {
    this.doc.font(this.rtl ? POLICE_AR_REGULIERE : "Helvetica").fontSize(taille).fillColor(couleur);
    return this;
  }

  grasse(taille: number, couleur: string = COULEURS.encre): this {
    this.doc.font(this.rtl ? POLICE_AR_GRASSE : "Helvetica-Bold").fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Largeur réelle d'une chaîne avec la police courante. */
  largeur(texte: string): number {
    return this.doc.widthOfString(texte);
  }

  /**
   * Morceaux d'une ligne arabe, du bord gauche vers le bord droit.
   *
   * Deux retournements s'enchaînent :
   *  1. `segmentsVisuels` place les segments arabes / latins dans l'ordre
   *     visuel (cf. bidi.ts) ;
   *  2. chaque segment arabe est redécoupé MOT À MOT, puis inversé.
   *
   * Le second point n'est pas cosmétique : pour accélérer son cache,
   * pdfkit découpe lui-même le texte aux espaces, façonne chaque mot
   * séparément et recolle les mots dans l'ordre LOGIQUE. Sur une phrase
   * arabe de plusieurs mots, cela sort les mots dans le désordre et perd
   * l'espace. En ne lui confiant qu'UN mot par appel, le façonnage reste
   * correct et c'est nous qui plaçons les mots.
   */
  private morceauxVisuels(texte: string): string[] {
    const morceaux: string[] = [];
    for (const segment of segmentsVisuels(texte, true)) {
      if (!segment.rtl) {
        morceaux.push(segment.texte);
        continue;
      }
      const mots = segment.texte.split(/(\s+)/).filter((m) => m.length > 0);
      morceaux.push(...mots.reverse());
    }
    return morceaux;
  }

  /**
   * Dessine UNE ligne dans la boîte [x, x+largeur].
   *
   * `alignFin` cale le texte sur le bord de FIN de lecture : à droite en
   * français, à gauche en arabe. Par défaut le texte part du bord de début.
   *
   * Aucun `width` n'est passé à pdfkit pour les morceaux arabes : l'option
   * déclencherait son `LineWrapper`, qui rogne les espaces de bordure.
   */
  ligne(texte: string, x: number, y: number, largeur: number, alignFin = false): void {
    if (!texte) return;
    if (!this.rtl) {
      this.doc.text(texte, x, y, { width: largeur, align: alignFin ? "right" : "left", lineBreak: false });
      return;
    }
    const morceaux = this.morceauxVisuels(texte);
    const total = morceaux.reduce((sum, m) => sum + this.largeur(m), 0);
    // Base RTL : le texte part du bord DROIT, sauf alignement de fin (gauche).
    let curseur = alignFin ? x : x + largeur - total;
    if (total > largeur) curseur = x; // débordement : on cale à gauche
    for (const morceau of morceaux) {
      // Les blancs ne sont pas dessinés : seule leur chasse est consommée.
      if (morceau.trim()) this.doc.text(morceau, curseur, y, { lineBreak: false });
      curseur += this.largeur(morceau);
    }
  }

  /** Découpe un paragraphe en lignes tenant dans `largeur` (mesure réelle). */
  decouper(texte: string, largeur: number): string[] {
    const lignes: string[] = [];
    for (const paragraphe of texte.split(/\r?\n/)) {
      if (!paragraphe.trim()) {
        lignes.push("");
        continue;
      }
      let courante = "";
      for (const mot of paragraphe.split(/\s+/)) {
        const essai = courante ? `${courante} ${mot}` : mot;
        if (this.largeur(essai) <= largeur || !courante) courante = essai;
        else {
          lignes.push(courante);
          courante = mot;
        }
      }
      if (courante) lignes.push(courante);
    }
    return lignes;
  }

  /** Paragraphe multiligne ; renvoie la hauteur consommée. */
  paragraphe(texte: string, x: number, y: number, largeur: number, interligne = 12): number {
    const lignes = this.decouper(texte, largeur);
    lignes.forEach((l, i) => this.ligne(l, x, y + i * interligne, largeur));
    return lignes.length * interligne;
  }

  /** Nouvelle page si la place manque. */
  verifierPlace(hauteur: number): void {
    if (this.y + hauteur <= A4_HAUTEUR - MARGE - 26) return;
    this.doc.addPage();
    this.y = MARGE;
  }
}

// ----------------------------------------------------------------------------
// Blocs de mise en page
// ----------------------------------------------------------------------------
function enTete(p: Page, d: DonneesDeclaration, lang: Lang, dateEdition: Date): void {
  const { doc, rtl } = p;
  const hauteur = 74;
  doc.rect(0, 0, A4_LARGEUR, hauteur).fill(COULEURS.marque);
  // Filet jaune : accent secondaire du design system, jamais sémantique.
  doc.rect(0, hauteur, A4_LARGEUR, 3).fill(COULEURS.accent);

  const gauche = MARGE;
  const demi = LARGEUR_UTILE / 2 - 8;
  const droite = MARGE + LARGEUR_UTILE / 2 + 8;
  // Le bloc « identité agence » est du côté du début de lecture.
  const xAgence = rtl ? droite : gauche;
  const xTitre = rtl ? gauche : droite;

  p.grasse(14, COULEURS.blanc);
  p.ligne(d.agence.nom, xAgence, 16, demi);
  p.normale(7.5, "#FBD5DB");
  p.ligne(
    [d.agence.adresse, d.agence.ville, lang === "ar" ? "المغرب" : "Maroc"].filter(Boolean).join(" · "),
    xAgence,
    34,
    demi
  );
  p.ligne(
    [
      d.agence.telephone,
      d.agence.email,
      d.agence.ice ? `${lang === "ar" ? "المعرف الموحد" : "ICE"} ${d.agence.ice}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    xAgence,
    46,
    demi
  );

  p.grasse(12, COULEURS.blanc);
  p.ligne(lang === "ar" ? "تصريح بحادث" : "DÉCLARATION DE SINISTRE", xTitre, 16, demi, true);
  p.normale(8, "#FBD5DB");
  p.ligne(
    lang === "ar" ? `المرجع ${d.reference}` : `Référence ${d.reference}`,
    xTitre,
    33,
    demi,
    true
  );
  p.ligne(
    lang === "ar"
      ? `حُرر في ${formaterDateLimite(dateEdition, lang)}`
      : `Établie le ${formaterDateLimite(dateEdition, lang)}`,
    xTitre,
    45,
    demi,
    true
  );
  p.y = hauteur + 18;
}

function bandeauDelai(p: Page, d: DonneesDeclaration, delai: EvaluationDelai, lang: Lang): void {
  const { doc } = p;
  const fond =
    delai.tone === "danger"
      ? COULEURS.dangerFond
      : delai.tone === "warning"
        ? COULEURS.alerteFond
        : COULEURS.succesFond;
  const encre =
    delai.tone === "danger"
      ? COULEURS.dangerTexte
      : delai.tone === "warning"
        ? COULEURS.alerteTexte
        : COULEURS.succesTexte;

  const hauteur = 44;
  doc.roundedRect(MARGE, p.y, LARGEUR_UTILE, hauteur, 6).fillAndStroke(fond, encre);
  const interieur = LARGEUR_UTILE - 24;
  p.grasse(9.5, encre);
  p.ligne(
    lang === "ar"
      ? `آخر أجل للتصريح لدى شركة التأمين: ${formaterDateLimite(delai.dateLimite, lang)} — ${delai.label.ar}`
      : `Date limite de déclaration à l'assureur : ${formaterDateLimite(delai.dateLimite, lang)} — ${delai.label.fr}`,
    MARGE + 12,
    p.y + 11,
    interieur
  );
  p.normale(7.5, encre);
  p.ligne(expliquerRegle(d.type, lang), MARGE + 12, p.y + 26, interieur);
  p.y += hauteur + 14;
}

function titreSection(p: Page, titre: string): void {
  p.verifierPlace(40);
  const { doc, rtl } = p;
  const xFilet = rtl ? MARGE + LARGEUR_UTILE - 3 : MARGE;
  doc.rect(xFilet, p.y, 3, 13).fill(COULEURS.marque);
  p.grasse(9.5, COULEURS.marqueTexte);
  const xTexte = rtl ? MARGE : MARGE + 10;
  p.ligne(titre.toUpperCase(), xTexte, p.y + 1, LARGEUR_UTILE - 10);
  p.y += 20;
}

interface Champ {
  label: string;
  valeur: string;
}

/** Grille de champs sur deux colonnes (ordre miroir en RTL). */
function grille(p: Page, champs: Champ[]): void {
  const colonne = LARGEUR_UTILE / 2;
  const largeurChamp = colonne - 12;
  for (let i = 0; i < champs.length; i += 2) {
    p.verifierPlace(34);
    const paire = [champs[i], champs[i + 1]].filter(Boolean) as Champ[];
    const ordre = p.rtl ? [...paire].reverse() : paire;
    // En RTL la première colonne logique est celle de droite.
    const positions = p.rtl
      ? [MARGE + colonne, MARGE].slice(0, paire.length).reverse()
      : [MARGE, MARGE + colonne].slice(0, paire.length);

    ordre.forEach((champ, index) => {
      const x = positions[index];
      p.grasse(6.8, COULEURS.attenue);
      p.ligne(champ.label.toUpperCase(), x, p.y, largeurChamp);
      p.normale(9, COULEURS.encre);
      p.ligne(champ.valeur || "—", x, p.y + 10, largeurChamp);
    });
    p.y += 26;
  }
  p.y += 4;
}

function blocTexte(p: Page, titre: string, contenu: string): void {
  if (!contenu.trim()) return;
  p.verifierPlace(50);
  p.grasse(6.8, COULEURS.attenue);
  p.ligne(titre.toUpperCase(), MARGE, p.y, LARGEUR_UTILE);
  p.y += 11;
  p.normale(8.8, COULEURS.texte);
  const hauteur = p.paragraphe(contenu, MARGE, p.y, LARGEUR_UTILE, 12);
  p.y += hauteur + 8;
}

/** Case à cocher dessinée (aucun caractère spécial : rendu identique FR/AR). */
function caseAcocher(p: Page, x: number, y: number, cochee: boolean): void {
  const { doc } = p;
  doc.roundedRect(x, y, 8.5, 8.5, 2).lineWidth(0.8).stroke(cochee ? COULEURS.succesTexte : COULEURS.attenue);
  if (cochee) {
    doc
      .moveTo(x + 2, y + 4.4)
      .lineTo(x + 3.6, y + 6.2)
      .lineTo(x + 6.6, y + 2.3)
      .lineWidth(1.3)
      .stroke(COULEURS.succesTexte);
  }
  doc.lineWidth(1);
}

function tableauPieces(p: Page, d: DonneesDeclaration, lang: Lang): void {
  const etats = new Map(d.pieces.map((piece) => [piece.id, piece]));
  const contexte = {
    type: d.type,
    blesses: d.blesses,
    pvPolice: d.pvPolice,
    constatAmiable: d.constatAmiable,
    avecTiers: d.tiers.some((t) => t.typePartie === "tiers"),
  };
  const attendues = PIECES_DECLARATION.filter((piece) => piece.requise(contexte));
  if (!attendues.length) return;

  for (const piece of attendues) {
    p.verifierPlace(20);
    const etat = etats.get(piece.id);
    const fournie = etat?.fournie === true;
    const xCase = p.rtl ? MARGE + LARGEUR_UTILE - 8.5 : MARGE;
    caseAcocher(p, xCase, p.y + 1, fournie);

    const xTexte = p.rtl ? MARGE : MARGE + 15;
    const largeur = LARGEUR_UTILE - 15;
    const libelle = lang === "ar" ? piece.label.ar : piece.label.fr;
    const obligatoire = piece.obligatoire(contexte);
    p.normale(8.6, fournie ? COULEURS.encre : COULEURS.texte);
    p.ligne(
      `${libelle}${obligatoire ? (lang === "ar" ? " (إلزامي)" : " (obligatoire)") : ""}${etat?.reference ? ` — ${etat.reference}` : ""}`,
      xTexte,
      p.y + 1,
      largeur
    );
    p.y += 15;
  }
  p.y += 6;
}

function tableauTiers(p: Page, d: DonneesDeclaration, lang: Lang): void {
  if (!d.tiers.length) {
    p.normale(8.6, COULEURS.attenue);
    p.ligne(lang === "ar" ? "لا يوجد طرف آخر مصرح به." : "Aucun tiers déclaré.", MARGE, p.y, LARGEUR_UTILE);
    p.y += 18;
    return;
  }

  for (const tiers of d.tiers) {
    p.verifierPlace(46);
    const { doc } = p;
    doc.roundedRect(MARGE, p.y, LARGEUR_UTILE, 38, 5).fillAndStroke(COULEURS.surface, COULEURS.bordure);
    const interieur = LARGEUR_UTILE - 20;
    p.grasse(8.8, COULEURS.encre);
    p.ligne(
      `${tiers.nom} — ${libelleOption(TYPES_PARTIE, tiers.typePartie, lang)}`,
      MARGE + 10,
      p.y + 7,
      interieur
    );
    p.normale(7.6, COULEURS.texte);
    p.ligne(
      [
        tiers.cin ? `${lang === "ar" ? "ب.ت.و" : "CIN"} ${tiers.cin}` : "",
        tiers.telephone,
        tiers.vehicleImmatriculation ? `${lang === "ar" ? "المركبة" : "Véhicule"} ${tiers.vehicleImmatriculation}` : "",
      ]
        .filter(Boolean)
        .join(" · ") || "—",
      MARGE + 10,
      p.y + 19,
      interieur
    );
    p.ligne(
      [
        tiers.assureur ? `${lang === "ar" ? "شركة التأمين" : "Assureur"} ${tiers.assureur}` : "",
        tiers.numeroPolice ? `${lang === "ar" ? "الوثيقة" : "Police"} ${tiers.numeroPolice}` : "",
        tiers.observations,
      ]
        .filter(Boolean)
        .join(" · ") || "—",
      MARGE + 10,
      p.y + 28,
      interieur
    );
    p.y += 44;
  }
}

function signatures(p: Page, lang: Lang): void {
  p.verifierPlace(90);
  const { doc } = p;
  const largeur = (LARGEUR_UTILE - 16) / 2;
  const hauteur = 62;
  const blocs = [
    {
      titre: lang === "ar" ? "عن الوكالة (الاسم، الصفة، التوقيع)" : "Pour l'agence (nom, qualité, signature)",
    },
    {
      titre: lang === "ar" ? "السائق / المكتري (الاسم، التوقيع)" : "Le conducteur / locataire (nom, signature)",
    },
  ];
  const ordonnes = p.rtl ? [...blocs].reverse() : blocs;
  ordonnes.forEach((bloc, index) => {
    const x = MARGE + index * (largeur + 16);
    doc.roundedRect(x, p.y, largeur, hauteur, 5).lineWidth(0.8).stroke(COULEURS.bordure);
    p.grasse(7, COULEURS.attenue);
    p.ligne(bloc.titre, x + 10, p.y + 8, largeur - 20);
  });
  doc.lineWidth(1);
  p.y += hauteur + 10;
}

function piedDePage(p: Page, d: DonneesDeclaration, lang: Lang): void {
  const { doc } = p;
  const y = A4_HAUTEUR - MARGE - 14;
  doc.moveTo(MARGE, y - 8).lineTo(A4_LARGEUR - MARGE, y - 8).lineWidth(0.5).stroke(COULEURS.bordure);
  p.normale(6.4, COULEURS.attenue);
  p.ligne(
    lang === "ar"
      ? `${d.agence.nom} — وثيقة عمل مُعدّة إلكترونياً. الآجال مبنية على القانون 17-99 ويجب التأكد منها لدى شركة التأمين.`
      : `${d.agence.nom} — Document de travail généré électroniquement. Délais fondés sur la loi 17-99, à valider avec l'assureur.`,
    MARGE,
    y - 2,
    LARGEUR_UTILE
  );
  doc.lineWidth(1);
}

// ----------------------------------------------------------------------------
// Génération
// ----------------------------------------------------------------------------
export interface OptionsPdfDeclaration {
  lang: Lang;
  /** Date d'édition imprimée en en-tête (tests : date figée). */
  dateEdition?: Date;
  /** « Maintenant » utilisé pour le compte à rebours (tests : date figée). */
  maintenant?: Date;
}

/**
 * Produit le PDF de déclaration pré-rempli dans la langue demandée.
 * Lève une erreur explicite si la police arabe est absente du serveur.
 */
export async function genererPdfDeclaration(
  donnees: DonneesDeclaration,
  options: OptionsPdfDeclaration
): Promise<Buffer> {
  const lang = options.lang;
  const rtl = lang === "ar";
  if (rtl && !policesArabesDisponibles()) {
    throw new Error(
      "Police arabe introuvable : public/fonts/NotoNaskhArabic-Regular.ttf est requis pour le PDF en arabe."
    );
  }

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGE, bottom: MARGE, left: MARGE, right: MARGE },
    info: {
      Title: `${lang === "ar" ? "تصريح بحادث" : "Déclaration de sinistre"} ${donnees.reference}`,
      Author: donnees.agence.nom,
      Subject: lang === "ar" ? "تصريح بحادث لدى شركة التأمين" : "Déclaration de sinistre à l'assureur",
    },
    autoFirstPage: true,
  });

  if (rtl) {
    doc.registerFont(POLICE_AR_REGULIERE, cheminPolice("NotoNaskhArabic-Regular.ttf"));
    doc.registerFont(POLICE_AR_GRASSE, cheminPolice("NotoNaskhArabic-Bold.ttf"));
  }

  const morceaux: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => morceaux.push(chunk));
  const termine = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(morceaux))));

  const p = new Page(doc, rtl);
  const delai = evaluerDelai(
    { dateHeure: donnees.dateHeure, type: donnees.type },
    options.maintenant ?? new Date()
  );
  const c = donnees.circonstances;
  const L = (fr: string, ar: string) => (rtl ? ar : fr);
  const ouiNon = (v: boolean) => (rtl ? (v ? "نعم" : "لا") : v ? "Oui" : "Non");
  const dateHeure = new Intl.DateTimeFormat(rtl ? "ar-MA" : "fr-MA", {
    timeZone: "Africa/Casablanca",
    dateStyle: "long",
    timeStyle: "short",
  }).format(typeof donnees.dateHeure === "string" ? new Date(donnees.dateHeure) : donnees.dateHeure);
  const montant = (v: number | null | undefined) =>
    v === null || v === undefined
      ? "—"
      : new Intl.NumberFormat(rtl ? "ar-MA" : "fr-MA", {
          style: "currency",
          currency: "MAD",
          maximumFractionDigits: 2,
        }).format(v);

  enTete(p, donnees, lang, options.dateEdition ?? new Date());
  bandeauDelai(p, donnees, delai, lang);

  titreSection(p, L("1. Identification du sinistre", "أولاً — التعريف بالحادث"));
  grille(p, [
    { label: L("Référence", "المرجع"), valeur: donnees.reference },
    { label: L("Date et heure", "التاريخ والساعة"), valeur: dateHeure },
    { label: L("Ville", "المدينة"), valeur: donnees.ville },
    { label: L("Lieu précis", "المكان بالتحديد"), valeur: donnees.adresse || "—" },
    { label: L("Nature", "الطبيعة"), valeur: libelleOption(TYPES_SINISTRE, donnees.type, lang) },
    { label: L("Responsabilité", "المسؤولية"), valeur: libelleOption(RESPONSABILITES, donnees.responsabilite, lang) },
    { label: L("Blessés", "إصابات"), valeur: ouiNon(donnees.blesses) },
    { label: L("Constat amiable", "محضر ودي"), valeur: ouiNon(donnees.constatAmiable) },
    {
      label: L("PV des autorités", "محضر السلطات"),
      valeur: donnees.pvPolice
        ? [
            donnees.pvAutorite === "police" ? L("Police", "الشرطة") : L("Gendarmerie royale", "الدرك الملكي"),
            donnees.pvNumero ? `${L("n°", "رقم")} ${donnees.pvNumero}` : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : ouiNon(false),
    },
    {
      label: L("Date limite de déclaration", "آخر أجل للتصريح"),
      valeur: formaterDateLimite(delai.dateLimite, lang),
    },
  ]);

  titreSection(p, L("2. Véhicule assuré et contrat", "ثانياً — المركبة المؤمنة والعقد"));
  grille(p, [
    {
      label: L("Véhicule", "المركبة"),
      valeur: `${donnees.vehicule.marque} ${donnees.vehicule.modele}${donnees.vehicule.annee ? ` (${donnees.vehicule.annee})` : ""}`,
    },
    { label: L("Immatriculation", "رقم التسجيل"), valeur: donnees.vehicule.plaque },
    { label: L("Assureur", "شركة التأمين"), valeur: donnees.assureurNom || "—" },
    { label: L("N° de police", "رقم الوثيقة"), valeur: donnees.numeroPolice || "—" },
    { label: L("N° dossier assureur", "رقم ملف شركة التأمين"), valeur: donnees.numeroDossierAssureur || "—" },
    { label: L("Contrat de location", "عقد الكراء"), valeur: donnees.reservationReference || "—" },
    { label: L("Conducteur", "السائق"), valeur: donnees.conducteurNom || "—" },
    { label: L("CIN du conducteur", "ب.ت.و للسائق"), valeur: donnees.conducteurCin || "—" },
  ]);

  titreSection(p, L("3. Circonstances", "ثالثاً — ظروف الحادث"));
  grille(p, [
    { label: L("Météo", "الأحوال الجوية"), valeur: libelleOption(METEO, c.meteo, lang) || "—" },
    { label: L("Luminosité", "الإضاءة"), valeur: libelleOption(LUMINOSITE, c.luminosite, lang) || "—" },
    { label: L("Type de voie", "نوع الطريق"), valeur: libelleOption(TYPE_VOIE, c.typeVoie, lang) || "—" },
    { label: L("État de la chaussée", "حالة الطريق"), valeur: libelleOption(ETAT_CHAUSSEE, c.etatChaussee, lang) || "—" },
    { label: L("Point de choc", "نقطة الصدم"), valeur: libelleOption(POINT_CHOC, c.pointChoc, lang) || "—" },
    {
      label: L("Vitesse estimée", "السرعة التقريبية"),
      valeur: c.vitesseEstimee === null ? "—" : `${c.vitesseEstimee} ${L("km/h", "كلم/س")}`,
    },
    {
      label: L("Véhicule roulant", "المركبة قابلة للسير"),
      valeur: c.vehiculeRoulant === null ? "—" : ouiNon(c.vehiculeRoulant),
    },
    { label: L("Remorquage", "جر المركبة"), valeur: c.remorquage === null ? "—" : ouiNon(c.remorquage) },
  ]);
  blocTexte(p, L("Dégâts apparents", "الأضرار الظاهرة"), c.degatsApparents);
  blocTexte(p, L("Déroulé des faits", "وصف الحادث"), c.recit);

  titreSection(p, L("4. Tiers, témoins et blessés", "رابعاً — الأطراف والشهود والمصابون"));
  tableauTiers(p, donnees, lang);

  titreSection(p, L("5. Pièces jointes", "خامساً — الوثائق المرفقة"));
  tableauPieces(p, donnees, lang);

  titreSection(p, L("6. Montants", "سادساً — المبالغ"));
  grille(p, [
    { label: L("Estimation des dommages", "تقدير الأضرار"), valeur: montant(donnees.montantEstime) },
    { label: L("Franchise", "التحمل"), valeur: montant(donnees.franchise) },
  ]);

  titreSection(p, L("7. Signatures", "سابعاً — التوقيعات"));
  signatures(p, lang);

  piedDePage(p, donnees, lang);

  doc.end();
  return termine;
}

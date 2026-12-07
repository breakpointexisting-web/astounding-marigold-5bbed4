// =============================================================================
// Sinistres — SOCLE DE RENDU PDF PARTAGÉ (SERVEUR UNIQUEMENT).
//
// Extrait de `pdf.ts` (phase 2) pour être réutilisé par le constat amiable
// (phase 3). Rien ici ne connaît le métier : uniquement les jetons graphiques,
// l'embarquement des polices arabes et la classe `Page` qui encapsule la
// direction d'écriture.
//
// RAPPELS DE RENDU ARABE (douloureusement acquis, ne pas « simplifier ») :
//  - fontkit façonne les glyphes mais N'IMPLÉMENTE PAS l'algorithme
//    bidirectionnel Unicode : l'ordre des segments est calculé par `bidi.ts` ;
//  - pdfkit recolle les mots d'une chaîne dans l'ordre LOGIQUE, ce qui sort
//    une phrase arabe dans le désordre : on ne lui confie QU'UN MOT à la fois ;
//  - ne JAMAIS passer `width` à `doc.text()` pour un segment RTL positionné :
//    cela réveille le `LineWrapper`, qui rogne les espaces de bordure ;
//  - tout dessin doit rester au-dessus du `maxY` de pdfkit (797.89 en A4 avec
//    MARGE = 44), sinon une page blanche est ajoutée en fin de document.
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";

import { segmentsVisuels } from "@/lib/sinistres/bidi";

// ----------------------------------------------------------------------------
// Jetons graphiques — repris de DESIGN-SYSTEM.md (thème clair).
// ----------------------------------------------------------------------------
export const COULEURS = {
  marque: "#0F2342", // --brand (Midnight Navy)
  marqueTexte: "#0F2342", // --brand-text
  encre: "#1C1917", // --neutral-900 (stone-900)
  texte: "#44403C", // --neutral-800 (stone-700)
  attenue: "#78716C", // --neutral-600 (stone-500)
  bordure: "#E7E5E4", // --border (stone-200)
  surface: "#F9F8F6", // --neutral-100 (canevas chaud)
  blanc: "#FFFFFF",
  succesFond: "#DEF6E7",
  succesTexte: "#0A7D4E",
  alerteFond: "#FFF8E1",
  alerteTexte: "#8A5A00",
  dangerFond: "#FDEDEB",
  dangerTexte: "#C13515",
  accent: "#F5B301", // --accent-secondary (jaune, mise en avant non sémantique)
};

export const MARGE = 44;
export const A4_LARGEUR = 595.28;
export const A4_HAUTEUR = 841.89;
export const LARGEUR_UTILE = A4_LARGEUR - MARGE * 2;

export const POLICE_AR_REGULIERE = "NotoNaskhArabic";
export const POLICE_AR_GRASSE = "NotoNaskhArabic-Bold";

export type Doc = InstanceType<typeof PDFDocument>;

/** Chemin des polices arabes : `public/` est copié dans la sortie standalone. */
export function cheminPolice(fichier: string): string {
  return path.join(process.cwd(), "public", "fonts", fichier);
}

/** Les polices arabes sont-elles disponibles sur le serveur ? */
export function policesArabesDisponibles(): boolean {
  return (
    fs.existsSync(cheminPolice("NotoNaskhArabic-Regular.ttf")) &&
    fs.existsSync(cheminPolice("NotoNaskhArabic-Bold.ttf"))
  );
}

export interface OptionsDocument {
  /** Mise en page miroir (arabe). */
  rtl: boolean;
  titre: string;
  auteur: string;
  sujet: string;
  paysage?: boolean;
  /**
   * Document BILINGUE : les polices arabes sont embarquées même si la mise
   * en page reste latine (constat amiable, dont chaque libellé est imprimé
   * en français ET en arabe, comme l'imprimé papier marocain).
   */
  bilingue?: boolean;
}

/**
 * Crée le document pdfkit, embarque les polices arabes si nécessaire et
 * renvoie de quoi récupérer le buffer final.
 */
export function creerDocument(options: OptionsDocument): {
  doc: Doc;
  page: Page;
  termine: Promise<Buffer>;
} {
  if ((options.rtl || options.bilingue) && !policesArabesDisponibles()) {
    throw new Error(
      "Police arabe introuvable : public/fonts/NotoNaskhArabic-Regular.ttf est requis pour le PDF en arabe."
    );
  }

  const doc = new PDFDocument({
    size: "A4",
    layout: options.paysage ? "landscape" : "portrait",
    margins: { top: MARGE, bottom: MARGE, left: MARGE, right: MARGE },
    info: { Title: options.titre, Author: options.auteur, Subject: options.sujet },
    autoFirstPage: true,
    lang: options.rtl ? "ar" : "fr",
  });

  if (options.rtl || options.bilingue) {
    doc.registerFont(POLICE_AR_REGULIERE, cheminPolice("NotoNaskhArabic-Regular.ttf"));
    doc.registerFont(POLICE_AR_GRASSE, cheminPolice("NotoNaskhArabic-Bold.ttf"));
  }

  const morceaux: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => morceaux.push(chunk));
  const termine = new Promise<Buffer>((resolve) =>
    doc.on("end", () => resolve(Buffer.concat(morceaux)))
  );

  return { doc, page: new Page(doc, options.rtl, options.paysage === true), termine };
}

// ----------------------------------------------------------------------------
// Contexte de dessin : encapsule la direction d'écriture.
// ----------------------------------------------------------------------------
export class Page {
  readonly doc: Doc;
  readonly rtl: boolean;
  readonly paysage: boolean;
  y = MARGE;

  constructor(doc: Doc, rtl: boolean, paysage = false) {
    this.doc = doc;
    this.rtl = rtl;
    this.paysage = paysage;
  }

  /** Largeur de la page courante (A4, orientation comprise). */
  get largeurPage(): number {
    return this.paysage ? A4_HAUTEUR : A4_LARGEUR;
  }

  /** Hauteur de la page courante (A4, orientation comprise). */
  get hauteurPage(): number {
    return this.paysage ? A4_LARGEUR : A4_HAUTEUR;
  }

  /** Largeur utile entre les marges. */
  get largeurUtile(): number {
    return this.largeurPage - MARGE * 2;
  }

  normale(taille: number, couleur: string = COULEURS.texte): this {
    this.doc.font(this.rtl ? POLICE_AR_REGULIERE : "Helvetica").fontSize(taille).fillColor(couleur);
    return this;
  }

  grasse(taille: number, couleur: string = COULEURS.encre): this {
    this.doc.font(this.rtl ? POLICE_AR_GRASSE : "Helvetica-Bold").fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Police arabe, quelle que soit la direction de la page (document bilingue). */
  normaleAr(taille: number, couleur: string = COULEURS.texte): this {
    this.doc.font(POLICE_AR_REGULIERE).fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Police arabe grasse, quelle que soit la direction de la page. */
  grasseAr(taille: number, couleur: string = COULEURS.encre): this {
    this.doc.font(POLICE_AR_GRASSE).fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Police latine, quelle que soit la direction de la page. */
  normaleFr(taille: number, couleur: string = COULEURS.texte): this {
    this.doc.font("Helvetica").fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Police latine grasse, quelle que soit la direction de la page. */
  grasseFr(taille: number, couleur: string = COULEURS.encre): this {
    this.doc.font("Helvetica-Bold").fontSize(taille).fillColor(couleur);
    return this;
  }

  /** Largeur réelle d'une chaîne avec la police courante. */
  largeur(texte: string): number {
    return this.doc.widthOfString(texte);
  }

  /**
   * Position de DÉBUT de lecture dans une boîte : à gauche en français,
   * à droite en arabe. Évite de répéter le ternaire dans chaque bloc.
   */
  debut(x: number, largeur: number): number {
    return this.rtl ? x + largeur : x;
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
    this.ligneDir(texte, x, y, largeur, this.rtl, alignFin);
  }

  /**
   * Comme `ligne`, mais avec une direction IMPOSÉE : indispensable pour les
   * documents bilingues, où un libellé arabe doit être rendu en RTL au
   * milieu d'une page latine (et inversement). La police reste à la charge
   * de l'appelant (`normaleAr` / `normaleFr`).
   */
  ligneDir(texte: string, x: number, y: number, largeur: number, rtl: boolean, alignFin = false): void {
    if (!texte) return;
    if (!rtl) {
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

  /** Dessine une ligne CENTRÉE dans la boîte [x, x+largeur]. */
  ligneCentree(texte: string, x: number, y: number, largeur: number): void {
    if (!texte) return;
    if (!this.rtl) {
      this.doc.text(texte, x, y, { width: largeur, align: "center", lineBreak: false });
      return;
    }
    const morceaux = this.morceauxVisuels(texte);
    const total = morceaux.reduce((sum, m) => sum + this.largeur(m), 0);
    let curseur = total > largeur ? x : x + (largeur - total) / 2;
    for (const morceau of morceaux) {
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
    if (this.y + hauteur <= this.hauteurPage - MARGE - 26) return;
    this.doc.addPage();
    this.y = MARGE;
  }
}

/** Case à cocher dessinée (aucun caractère spécial : rendu identique FR/AR). */
export function caseAcocher(p: Page, x: number, y: number, cochee: boolean, taille = 8.5): void {
  const { doc } = p;
  doc.roundedRect(x, y, taille, taille, 2).lineWidth(0.8).stroke(cochee ? COULEURS.succesTexte : COULEURS.attenue);
  if (cochee) {
    const k = taille / 8.5;
    doc
      .moveTo(x + 2 * k, y + 4.4 * k)
      .lineTo(x + 3.6 * k, y + 6.2 * k)
      .lineTo(x + 6.6 * k, y + 2.3 * k)
      .lineWidth(1.3)
      .stroke(COULEURS.succesTexte);
  }
  doc.lineWidth(1);
}

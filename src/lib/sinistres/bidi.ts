// =============================================================================
// Sinistres — phase 2 : ORDONNANCEMENT BIDIRECTIONNEL POUR LE PDF ARABE.
//
// pdfkit (via fontkit) sait FAÇONNER l'arabe — les lettres prennent bien
// leurs formes initiale / médiane / finale — et inverse l'ordre des glyphes
// d'un texte entièrement arabe. En revanche il n'implémente PAS l'algorithme
// bidirectionnel d'Unicode : dans « الوثيقة رقم 1234 », les chiffres sont
// inversés et s'affichent « 4321 ».
//
// Ce module découpe une ligne en segments homogènes (arabe / latin) et les
// renvoie dans l'ordre VISUEL (de gauche à droite). Le générateur de PDF
// dessine ensuite chaque segment séparément : fontcit gère l'inversion à
// l'intérieur d'un segment arabe, et les plaques, dates, montants et numéros
// de police restent lisibles.
//
// Module PUR (aucune dépendance) : testé dans tests/sinistres-delais.test.ts.
// =============================================================================

/** Segment homogène : du texte et sa direction d'écriture. */
export interface SegmentBidi {
  texte: string;
  rtl: boolean;
}

/** Marques de direction invisibles : inutiles ici, elles sont retirées. */
const MARQUES_INVISIBLES = /[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/g;

/** Plages droite-à-gauche : arabe, supplément arabe, hébreu, formes de présentation. */
const RTL_REGEX =
  /[\u0590-\u05FF\u0600-\u06FF\u0700-\u074F\u0750-\u077F\u08A0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

/** Latin, chiffres européens et symboles qui se lisent de gauche à droite. */
const LTR_REGEX = /[A-Za-z\u00C0-\u024F0-9\u0660-\u0669]/;

type Classe = "R" | "L" | "N";

function classer(ch: string): Classe {
  if (RTL_REGEX.test(ch)) return "R";
  if (LTR_REGEX.test(ch)) return "L";
  return "N"; // neutre : espace, ponctuation, symbole monétaire…
}

/** Caractères miroir : une parenthèse ouvrante se lit « fermante » en RTL. */
const MIROIR: Record<string, string> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
  "<": ">",
  ">": "<",
  "«": "»",
  "»": "«",
};

function appliquerMiroir(texte: string): string {
  return [...texte].map((c) => MIROIR[c] ?? c).join("");
}

/**
 * Découpe une ligne en segments homogènes, en ordre LOGIQUE.
 * Les neutres (espaces, ponctuation) prennent la direction de leurs voisins
 * lorsqu'ils sont entourés par la même direction, sinon celle du contexte.
 */
export function segmenterBidi(texte: string, baseRtl = true): SegmentBidi[] {
  const nettoye = texte.replace(MARQUES_INVISIBLES, "");
  if (!nettoye) return [];

  // Ligne sans aucun caractère arabe (une phrase française, une plaque, un
  // montant…) : elle se lit intégralement de gauche à droite, ponctuation
  // finale comprise. Sans ce raccourci, le point final d'une phrase latine
  // insérée dans un document arabe partirait se placer tout à gauche.
  if (!RTL_REGEX.test(nettoye)) return [{ texte: nettoye, rtl: false }];

  const chars = [...nettoye];
  const classes = chars.map(classer);

  // Résolution des neutres : on regarde la direction forte la plus proche
  // de part et d'autre. Deux directions identiques → le neutre les rejoint ;
  // sinon il retombe sur la direction de base.
  const resolues: ("R" | "L")[] = classes.map((c, i) => {
    if (c !== "N") return c;
    let avant: Classe = "N";
    for (let j = i - 1; j >= 0; j--) {
      if (classes[j] !== "N") {
        avant = classes[j];
        break;
      }
    }
    let apres: Classe = "N";
    for (let j = i + 1; j < classes.length; j++) {
      if (classes[j] !== "N") {
        apres = classes[j];
        break;
      }
    }
    if (avant !== "N" && avant === apres) return avant as "R" | "L";
    // Neutre en bord de ligne : il n'a qu'un voisin, il le suit. Le « + »
    // de « +212 522 000 000 » reste ainsi collé au numéro au lieu de filer
    // à l'autre extrémité de la ligne.
    if (avant === "N" && apres !== "N") return apres as "R" | "L";
    if (apres === "N" && avant !== "N") return avant as "R" | "L";
    return baseRtl ? "R" : "L";
  });

  const segments: SegmentBidi[] = [];
  for (let i = 0; i < chars.length; i++) {
    const rtl = resolues[i] === "R";
    const dernier = segments[segments.length - 1];
    if (dernier && dernier.rtl === rtl) dernier.texte += chars[i];
    else segments.push({ texte: chars[i], rtl });
  }

  // Les espaces de bordure d'un segment latin encadré d'arabe appartiennent
  // visuellement à la séparation : on les laisse tels quels, pdfkit les
  // dessine à la bonne place puisque chaque segment est positionné.
  return segments.map((s) => (s.rtl ? { ...s, texte: appliquerMiroir(s.texte) } : s));
}

/**
 * Segments dans l'ordre VISUEL, du bord gauche vers le bord droit.
 * En base RTL, le premier segment logique est le plus à DROITE : la liste
 * est donc inversée avant d'être dessinée.
 */
export function segmentsVisuels(texte: string, baseRtl = true): SegmentBidi[] {
  const segments = segmenterBidi(texte, baseRtl);
  return baseRtl ? segments.reverse() : segments;
}

/** Le texte contient-il au moins un caractère droite-à-gauche ? */
export function contientRtl(texte: string): boolean {
  return RTL_REGEX.test(texte);
}

// =============================================================================
// Sinistres — phase 3 : CONSTAT AMIABLE NUMÉRIQUE (modèle pur, FR + AR).
//
// Reproduit fidèlement l'imprimé papier utilisé au Maroc — le même
// formulaire « constat amiable d'accident automobile » bilingue
// arabe / français que distribuent les compagnies, dont la structure est
// commune au constat européen :
//
//   1-5   contexte (date, lieu, blessés, dégâts matériels, témoins)
//   6-9   véhicule A : assuré, véhicule, société d'assurance
//   10-11 conducteur, point de choc initial, dégâts apparents
//   12    LES 17 CASES DE CIRCONSTANCES (le cœur du barème de responsabilité)
//   13    croquis de l'accident au moment du choc
//   14    observations
//   15    signatures des deux conducteurs
//
// ⚠️ PORTÉE JURIDIQUE : le constat amiable est un CONSTAT, pas une
// reconnaissance de responsabilité. La mention est imprimée sur le PDF.
// Au titre de la loi 17-99 (code des assurances), il doit parvenir à
// l'assureur dans le délai de déclaration : cf. `delais.ts`.
//
// Module PUR : aucun import serveur, utilisable côté client comme côté API.
// =============================================================================

import type { Lang, Libelle } from "@/lib/sinistres/declaration";

/** Les deux véhicules de l'imprimé. */
export type VehiculeConstat = "A" | "B";

// ----------------------------------------------------------------------------
// Case 12 — les 17 circonstances
// ----------------------------------------------------------------------------

export interface CirconstanceConstat {
  /** Numéro imprimé sur le formulaire (1 à 17) — jamais réordonné. */
  numero: number;
  id: string;
  label: Libelle;
  /**
   * Case qui engage habituellement une responsabilité totale dans les
   * barèmes des compagnies (2, 4, 8, 10, 14, 15, 17).
   *
   * ⚠️ INDICATIF UNIQUEMENT, à titre pédagogique pour l'agent : la
   * répartition réelle est fixée par l'assureur et la convention entre
   * compagnies, jamais par cette application. Aucun calcul automatique de
   * responsabilité n'est effectué.
   */
  responsabiliteFrequente: boolean;
}

export const CIRCONSTANCES_CONSTAT: readonly CirconstanceConstat[] = [
  {
    numero: 1,
    id: "stationnait",
    label: { fr: "stationnait / à l'arrêt", ar: "كانت متوقفة / في حالة وقوف" },
    responsabiliteFrequente: false,
  },
  {
    numero: 2,
    id: "quittait_stationnement",
    label: { fr: "quittait un stationnement / ouvrait une portière", ar: "كانت تغادر مكان الوقوف / تفتح باباً" },
    responsabiliteFrequente: true,
  },
  {
    numero: 3,
    id: "prenait_stationnement",
    label: { fr: "prenait un stationnement", ar: "كانت تهم بالوقوف" },
    responsabiliteFrequente: false,
  },
  {
    numero: 4,
    id: "sortait_parking",
    label: {
      fr: "sortait d'un parking, d'un lieu privé, d'un chemin de terre",
      ar: "كانت تخرج من موقف أو ملك خاص أو طريق غير معبدة",
    },
    responsabiliteFrequente: true,
  },
  {
    numero: 5,
    id: "engageait_parking",
    label: {
      fr: "s'engageait dans un parking, un lieu privé, un chemin de terre",
      ar: "كانت تدخل إلى موقف أو ملك خاص أو طريق غير معبدة",
    },
    responsabiliteFrequente: false,
  },
  {
    numero: 6,
    id: "engageait_giratoire",
    label: { fr: "s'engageait sur une place à sens giratoire", ar: "كانت تدخل إلى ساحة دوارة" },
    responsabiliteFrequente: false,
  },
  {
    numero: 7,
    id: "roulait_giratoire",
    label: { fr: "roulait sur une place à sens giratoire", ar: "كانت تسير داخل ساحة دوارة" },
    responsabiliteFrequente: false,
  },
  {
    numero: 8,
    id: "heurtait_arriere",
    label: {
      fr: "heurtait à l'arrière, en roulant dans le même sens et sur une même file",
      ar: "اصطدمت من الخلف بمركبة تسير في نفس الاتجاه وعلى نفس المسار",
    },
    responsabiliteFrequente: true,
  },
  {
    numero: 9,
    id: "meme_sens_autre_file",
    label: {
      fr: "roulait dans le même sens et sur une file différente",
      ar: "كانت تسير في نفس الاتجاه وعلى مسار مختلف",
    },
    responsabiliteFrequente: false,
  },
  {
    numero: 10,
    id: "changeait_file",
    label: { fr: "changeait de file", ar: "كانت تغير المسار" },
    responsabiliteFrequente: true,
  },
  {
    numero: 11,
    id: "doublait",
    label: { fr: "doublait", ar: "كانت تقوم بالتجاوز" },
    responsabiliteFrequente: false,
  },
  {
    numero: 12,
    id: "virait_droite",
    label: { fr: "virait à droite", ar: "كانت تنعطف يميناً" },
    responsabiliteFrequente: false,
  },
  {
    numero: 13,
    id: "virait_gauche",
    label: { fr: "virait à gauche", ar: "كانت تنعطف يساراً" },
    responsabiliteFrequente: false,
  },
  {
    numero: 14,
    id: "reculait",
    label: { fr: "reculait", ar: "كانت ترجع إلى الوراء" },
    responsabiliteFrequente: true,
  },
  {
    numero: 15,
    id: "empietait_sens_inverse",
    label: {
      fr: "empiétait sur la voie réservée à la circulation en sens inverse",
      ar: "كانت تتجاوز إلى المسار المخصص للسير في الاتجاه المعاكس",
    },
    responsabiliteFrequente: true,
  },
  {
    numero: 16,
    id: "venait_de_droite",
    label: { fr: "venait de droite (dans un carrefour)", ar: "كانت قادمة من اليمين (في ملتقى الطرق)" },
    responsabiliteFrequente: false,
  },
  {
    numero: 17,
    id: "non_respect_priorite",
    label: {
      fr: "n'avait pas observé un signal de priorité ou un feu rouge",
      ar: "لم تحترم علامة الأولوية أو الضوء الأحمر",
    },
    responsabiliteFrequente: true,
  },
];

export function estCirconstanceValide(id: unknown): id is string {
  return typeof id === "string" && CIRCONSTANCES_CONSTAT.some((c) => c.id === id);
}

export function libelleCirconstance(id: string, lang: Lang): string {
  return CIRCONSTANCES_CONSTAT.find((c) => c.id === id)?.label[lang] ?? id;
}

// ----------------------------------------------------------------------------
// Structure du constat
// ----------------------------------------------------------------------------

export interface PartieConstat {
  /** 6 — Preneur d'assurance / assuré. */
  assureNom: string;
  assurePrenom: string;
  assureAdresse: string;
  assureTelephone: string;
  assureEmail: string;
  /** 7 — Véhicule. */
  vehiculeMarque: string;
  vehiculeType: string;
  vehiculeImmatriculation: string;
  vehiculePays: string;
  /** 8 — Société d'assurance. */
  assuranceCompagnie: string;
  assuranceNumeroPolice: string;
  assuranceAgence: string;
  assuranceAttestationDu: string;
  assuranceAttestationAu: string;
  /** 9 — Conducteur. */
  conducteurNom: string;
  conducteurPrenom: string;
  conducteurAdresse: string;
  conducteurCin: string;
  conducteurPermisNumero: string;
  conducteurPermisCategorie: string;
  conducteurPermisDelivreLe: string;
  /** 10 — Indiquer par une flèche le point de choc initial. */
  pointChoc: string;
  /** 11 — Dégâts apparents. */
  degatsApparents: string;
  /** 12 — Cases cochées. */
  circonstances: string[];
  /** 14 — Observations. */
  observations: string;
  /** 15 — Signature (PNG en data URL). */
  signature: string | null;
}

export interface TemoinConstat {
  nom: string;
  adresse: string;
  telephone: string;
}

export interface DonneesConstat {
  /** 1 — date et heure de l'accident (ISO local). */
  date: string;
  heure: string;
  /** 2 — lieu. */
  lieuVille: string;
  lieuAdresse: string;
  lieuPays: string;
  /** 3 — blessés même légers. */
  blesses: boolean;
  /** 4 — dégâts matériels autres qu'aux véhicules A et B. */
  degatsAutres: boolean;
  degatsAutresDetail: string;
  /** 5 — témoins. */
  temoins: TemoinConstat[];
  /** 13 — croquis au moment du choc (PNG en data URL). */
  croquis: string | null;
  A: PartieConstat;
  B: PartieConstat;
}

export const PARTIE_VIDE: PartieConstat = {
  assureNom: "",
  assurePrenom: "",
  assureAdresse: "",
  assureTelephone: "",
  assureEmail: "",
  vehiculeMarque: "",
  vehiculeType: "",
  vehiculeImmatriculation: "",
  vehiculePays: "Maroc",
  assuranceCompagnie: "",
  assuranceNumeroPolice: "",
  assuranceAgence: "",
  assuranceAttestationDu: "",
  assuranceAttestationAu: "",
  conducteurNom: "",
  conducteurPrenom: "",
  conducteurAdresse: "",
  conducteurCin: "",
  conducteurPermisNumero: "",
  conducteurPermisCategorie: "",
  conducteurPermisDelivreLe: "",
  pointChoc: "",
  degatsApparents: "",
  circonstances: [],
  observations: "",
  signature: null,
};

export const CONSTAT_VIDE: DonneesConstat = {
  date: "",
  heure: "",
  lieuVille: "",
  lieuAdresse: "",
  lieuPays: "Maroc",
  blesses: false,
  degatsAutres: false,
  degatsAutresDetail: "",
  temoins: [],
  croquis: null,
  A: { ...PARTIE_VIDE },
  B: { ...PARTIE_VIDE },
};

/** Nombre de cases cochées (case 12 de l'imprimé : il doit être reporté). */
export function nombreCasesCochees(partie: PartieConstat): number {
  return partie.circonstances.filter(estCirconstanceValide).length;
}

/**
 * Cases cochées qui engagent habituellement la responsabilité.
 * Sert uniquement à AFFICHER UN AVERTISSEMENT à l'agent avant signature.
 */
export function casesSensibles(partie: PartieConstat): CirconstanceConstat[] {
  return CIRCONSTANCES_CONSTAT.filter(
    (c) => c.responsabiliteFrequente && partie.circonstances.includes(c.id)
  );
}

// ----------------------------------------------------------------------------
// Validation
// ----------------------------------------------------------------------------

export interface ProblemeConstat {
  champ: string;
  message: Libelle;
  /** `true` : empêche de considérer le constat comme complet. */
  bloquant: boolean;
}

function vide(v: string | null | undefined): boolean {
  return !v || !v.trim();
}

/**
 * Contrôles de cohérence de l'imprimé. On reste volontairement permissif :
 * un constat se remplit sur le bord de la route, souvent sans toutes les
 * informations du tiers. Seuls les éléments sans lesquels la compagnie
 * refuserait le document sont bloquants.
 */
export function validerConstat(d: DonneesConstat): ProblemeConstat[] {
  const problemes: ProblemeConstat[] = [];
  const ajouter = (champ: string, fr: string, ar: string, bloquant = true) =>
    problemes.push({ champ, message: { fr, ar }, bloquant });

  if (vide(d.date)) ajouter("date", "La date de l'accident est obligatoire.", "تاريخ الحادث إلزامي.");
  if (vide(d.heure)) ajouter("heure", "L'heure de l'accident est obligatoire.", "ساعة الحادث إلزامية.");
  if (vide(d.lieuVille)) ajouter("lieuVille", "Le lieu (ville) est obligatoire.", "مكان الحادث (المدينة) إلزامي.");

  for (const cote of ["A", "B"] as VehiculeConstat[]) {
    const p = d[cote];
    const prefixe = `véhicule ${cote}`;
    const prefixeAr = `المركبة ${cote}`;

    if (vide(p.vehiculeImmatriculation)) {
      ajouter(
        `${cote}.vehiculeImmatriculation`,
        `Immatriculation manquante (${prefixe}).`,
        `رقم التسجيل ناقص (${prefixeAr}).`
      );
    }
    if (vide(p.assuranceCompagnie)) {
      ajouter(
        `${cote}.assuranceCompagnie`,
        `Compagnie d'assurance manquante (${prefixe}).`,
        `شركة التأمين ناقصة (${prefixeAr}).`
      );
    }
    if (vide(p.assuranceNumeroPolice)) {
      ajouter(
        `${cote}.assuranceNumeroPolice`,
        `Numéro de police manquant (${prefixe}).`,
        `رقم وثيقة التأمين ناقص (${prefixeAr}).`
      );
    }
    if (vide(p.conducteurNom)) {
      ajouter(`${cote}.conducteurNom`, `Nom du conducteur manquant (${prefixe}).`, `اسم السائق ناقص (${prefixeAr}).`);
    }
    if (vide(p.conducteurPermisNumero)) {
      ajouter(
        `${cote}.conducteurPermisNumero`,
        `Numéro de permis manquant (${prefixe}).`,
        `رقم رخصة السياقة ناقص (${prefixeAr}).`,
        false
      );
    }
    if (nombreCasesCochees(p) === 0) {
      ajouter(
        `${cote}.circonstances`,
        `Aucune circonstance cochée (${prefixe}).`,
        `لم يتم اختيار أي ظرف (${prefixeAr}).`
      );
    }
    if (!p.signature) {
      ajouter(`${cote}.signature`, `Signature manquante (${prefixe}).`, `التوقيع ناقص (${prefixeAr}).`);
    }
  }

  if (!d.croquis) {
    ajouter(
      "croquis",
      "Le croquis de l'accident n'a pas été tracé.",
      "لم يتم رسم التصميم التوضيحي للحادث.",
      false
    );
  }

  if (d.degatsAutres && vide(d.degatsAutresDetail)) {
    ajouter(
      "degatsAutresDetail",
      "Précisez les dégâts matériels autres que les véhicules A et B.",
      "حدد الأضرار المادية غير المتعلقة بالمركبتين A و B.",
      false
    );
  }

  return problemes;
}

/** Le constat est-il exploitable par la compagnie ? */
export function constatComplet(d: DonneesConstat): boolean {
  return validerConstat(d).every((p) => !p.bloquant);
}

/** Avancement du remplissage (0 → 100), pour la barre de progression. */
export function progressionConstat(d: DonneesConstat): number {
  const bloquants = validerConstat(d).filter((p) => p.bloquant).length;
  // 15 contrôles bloquants au maximum (3 globaux + 6 par véhicule).
  const total = 15;
  return Math.max(0, Math.round(((total - Math.min(bloquants, total)) / total) * 100));
}

/**
 * Mention légale imprimée sur le PDF et affichée dans le formulaire.
 * Formulation reprise de l'imprimé papier.
 */
export const MENTION_CONSTAT: Libelle = {
  fr: "Ce constat n'est pas une reconnaissance de responsabilité, mais un relevé des identités et des faits, servant à l'accélération du règlement.",
  ar: "هذا المحضر ليس اعترافاً بالمسؤولية، بل هو تسجيل للهويات والوقائع يهدف إلى تسريع التسوية.",
};

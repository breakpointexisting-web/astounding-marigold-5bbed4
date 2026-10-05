// =============================================================================
// Sinistres — phase 2 : RÈGLE DE CALCUL DES DÉLAIS DE DÉCLARATION
//
// ⚠️⚠️  FICHIER UNIQUE DE CONFIGURATION — À VALIDER AVEC L'ASSUREUR  ⚠️⚠️
//
// Tout ce qui détermine la date limite de déclaration d'un sinistre à
// l'assureur est réuni ICI, et NULLE PART AILLEURS :
//   • le nombre de jours accordé par type de sinistre        → DELAIS_PAR_TYPE
//   • les jours qui ne comptent pas (repos hebdomadaire)     → JOURS_EXCLUS
//   • les jours fériés marocains                             → JOURS_FERIES_*
//   • le point de départ du décompte                         → REGLE_DELAIS
//   • le seuil de passage au jaune (J-2)                     → REGLE_DELAIS
//
// L'interface (compte à rebours des cartes), les notifications de la cloche,
// le PDF de déclaration et le message à l'assureur consomment tous les
// fonctions exportées plus bas : modifier une valeur de ce fichier suffit à
// changer le comportement de l'application entière.
//
// -----------------------------------------------------------------------------
// CADRE MÉTIER (loi 17-99 formant code des assurances)
// -----------------------------------------------------------------------------
// L'article 20 de la loi 17-99 oblige l'assuré à donner avis à l'assureur de
// tout sinistre de nature à entraîner la garantie « dès qu'il en a eu
// connaissance », le délai usuellement retenu par les compagnies marocaines
// étant de cinq (5) jours ouvrables, ramené à deux (2) jours ouvrables en cas
// de vol. Le non-respect du délai peut entraîner la DÉCHÉANCE de la garantie.
//
// ⚠️ À VALIDER AVEC L'ASSUREUR : la police d'assurance de l'agence peut
// prévoir des délais PLUS LONGS (jamais plus courts), un point de départ
// différent (survenance ou prise de connaissance), et surtout sa propre
// définition du « jour ouvrable » (dimanche seul, ou samedi + dimanche).
// Les valeurs ci-dessous sont des valeurs de départ raisonnables, pas un
// avis juridique : elles doivent être confrontées aux conditions générales
// et particulières de chaque contrat avant mise en production.
// =============================================================================

/** 0 = dimanche … 6 = samedi (convention `Date.prototype.getDay`). */
export type JourSemaine = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Jour civil, indépendant de tout fuseau : { annee, mois 1-12, jour 1-31 }. */
export interface JourCivil {
  annee: number;
  mois: number;
  jour: number;
}

/** Libellé bilingue — le module est utilisé en FR comme en AR (RTL). */
export interface Libelle {
  fr: string;
  ar: string;
}

// -----------------------------------------------------------------------------
// 1. FUSEAU HORAIRE DE RÉFÉRENCE
// -----------------------------------------------------------------------------
// Le serveur tourne en UTC : sans fuseau explicite, un sinistre survenu le
// 1er janvier à 00 h 30 à Casablanca serait daté du 31 décembre. On raisonne
// donc toujours en jours civils marocains. `Africa/Casablanca` gère seul le
// basculement UTC+1 / UTC+0 appliqué pendant le ramadan.
export const FUSEAU_MAROC = "Africa/Casablanca";

// -----------------------------------------------------------------------------
// 2. JOURS EXCLUS DU DÉCOMPTE (repos hebdomadaire)
// -----------------------------------------------------------------------------
// « Jour ouvrable » au sens des compagnies marocaines = tous les jours sauf
// le jour de repos hebdomadaire et les jours fériés. Le dimanche est le seul
// jour exclu par défaut : les agences et de nombreux services d'assurance
// travaillent le samedi.
//
// ⚠️ À VALIDER AVEC L'ASSUREUR : si le contrat raisonne en « jours ouvrés »
// (semaine de 5 jours), remplacer par `[0, 6]` — samedi ET dimanche.
export const JOURS_EXCLUS: readonly JourSemaine[] = [0];

// -----------------------------------------------------------------------------
// 3. JOURS FÉRIÉS MAROCAINS
// -----------------------------------------------------------------------------
// 3.a — Fêtes NATIONALES à date grégorienne fixe (identiques chaque année).
export interface FerieFixe {
  /** Mois 1-12. */
  mois: number;
  /** Jour 1-31. */
  jour: number;
  nom: Libelle;
}

export const JOURS_FERIES_FIXES: readonly FerieFixe[] = [
  { mois: 1, jour: 1, nom: { fr: "Nouvel An", ar: "رأس السنة الميلادية" } },
  { mois: 1, jour: 11, nom: { fr: "Manifeste de l'Indépendance", ar: "ذكرى تقديم وثيقة الاستقلال" } },
  { mois: 1, jour: 14, nom: { fr: "Nouvel An amazigh", ar: "رأس السنة الأمازيغية" } },
  { mois: 5, jour: 1, nom: { fr: "Fête du Travail", ar: "عيد الشغل" } },
  { mois: 7, jour: 30, nom: { fr: "Fête du Trône", ar: "عيد العرش" } },
  { mois: 8, jour: 14, nom: { fr: "Oued Eddahab", ar: "ذكرى استرجاع إقليم وادي الذهب" } },
  { mois: 8, jour: 20, nom: { fr: "Révolution du Roi et du Peuple", ar: "ذكرى ثورة الملك والشعب" } },
  { mois: 8, jour: 21, nom: { fr: "Fête de la Jeunesse", ar: "عيد الشباب" } },
  { mois: 11, jour: 6, nom: { fr: "Marche Verte", ar: "ذكرى المسيرة الخضراء" } },
  { mois: 11, jour: 18, nom: { fr: "Fête de l'Indépendance", ar: "عيد الاستقلال" } },
];

// 3.b — Fêtes RELIGIEUSES, à date lunaire (Aïd al-Fitr, Aïd al-Adha, 1er
// Moharram, Aïd al-Mawlid). Leur date grégorienne n'est confirmée qu'au
// dernier moment par le ministère des Habous et des Affaires islamiques.
//
// ⚠️ LISTE VOLONTAIREMENT VIDE : aucune date lunaire n'est inventée ici.
// L'agence complète ce tableau chaque année, à partir du calendrier OFFICIEL
// publié par le ministère, au format « AAAA-MM-JJ » :
//
//   { date: "2027-03-09", nom: { fr: "Aïd al-Fitr", ar: "عيد الفطر" } },
//   { date: "2027-03-10", nom: { fr: "Aïd al-Fitr (2ᵉ jour)", ar: "عيد الفطر (اليوم الثاني)" } },
//
// Tant qu'une année n'est pas renseignée, le calcul ne retire que le repos
// hebdomadaire et les fêtes nationales fixes : la date limite obtenue est
// alors la plus PRUDENTE (au plus tôt), jamais une date trop optimiste.
export interface FerieMobile {
  /** Date grégorienne exacte, format ISO « AAAA-MM-JJ ». */
  date: string;
  nom: Libelle;
}

export const JOURS_FERIES_MOBILES: readonly FerieMobile[] = [];

// 3.c — Fermetures propres à l'agence (pont, inventaire, congé annuel).
// Même format que 3.b. Prises en compte à l'identique dans le décompte.
export const FERMETURES_AGENCE: readonly FerieMobile[] = [];

// -----------------------------------------------------------------------------
// 4. DÉLAIS PAR TYPE DE SINISTRE (en jours ouvrables)
// -----------------------------------------------------------------------------
// Les clés reprennent EXACTEMENT les types de la table `sinistres`
// (phase 1 : collision, vol, incendie, bris_glace, dommage_corporel,
// vandalisme).
//
// ⚠️ À VALIDER AVEC L'ASSUREUR, type par type : seuls l'accident (5 jours
// ouvrables) et le vol (2 jours ouvrables) sont des usages solidement
// établis. Les autres types reprennent par prudence le délai « accident ».
export const DELAIS_PAR_TYPE: Readonly<Record<string, number>> = {
  collision: 5,
  vol: 2,
  incendie: 5,
  bris_glace: 5,
  dommage_corporel: 5,
  vandalisme: 5,
};

/** Délai appliqué à un type inconnu (nouveau type ajouté en base, import…). */
export const DELAI_PAR_DEFAUT = 5;

// -----------------------------------------------------------------------------
// 5. RÈGLE DE DÉCOMPTE
// -----------------------------------------------------------------------------
export const REGLE_DELAIS = {
  /**
   * Le jour de survenance compte-t-il dans le délai ?
   * `false` = règle « dies a quo non computatur » : le décompte démarre le
   * premier jour ouvrable QUI SUIT le sinistre. C'est la lecture la plus
   * répandue et la plus favorable à l'assuré.
   *
   * ⚠️ À VALIDER AVEC L'ASSUREUR : certaines compagnies comptent le jour même
   * lorsque le sinistre survient le matin.
   */
  compterJourSurvenance: false,

  /**
   * Le délai expire à la FIN du dernier jour ouvrable (23 h 59, heure du
   * Maroc). Mettre par exemple 16 pour un guichet qui ferme à 16 h.
   *
   * ⚠️ À VALIDER AVEC L'ASSUREUR (heure de fermeture du service sinistres).
   */
  heureLimite: 23,
  minuteLimite: 59,

  /**
   * Seuil de passage au JAUNE du compte à rebours : il reste 2 jours
   * ouvrables ou moins avant l'échéance (« J-2 »). Au-delà → vert.
   * Échéance dépassée → rouge.
   */
  seuilAlerteJours: 2,

  /**
   * Nombre maximal de jours parcourus par le moteur de décompte.
   * Garde-fou : si la configuration excluait tous les jours de la semaine,
   * la boucle s'arrêterait au lieu de tourner indéfiniment.
   */
  maxIterations: 400,
} as const;

// =============================================================================
// MOTEUR DE CALCUL — à partir d'ici, plus aucune valeur métier n'est écrite.
// =============================================================================

const MS_JOUR = 24 * 60 * 60 * 1000;

/** Index « AAAA-MM-JJ » → libellé, construit une seule fois. */
const FERIES_MOBILES_INDEX: ReadonlyMap<string, Libelle> = new Map(
  [...JOURS_FERIES_MOBILES, ...FERMETURES_AGENCE].map((f) => [f.date, f.nom])
);

/** « 2026-03-09 » à partir d'un jour civil. */
export function cleJour(j: JourCivil): string {
  return `${String(j.annee).padStart(4, "0")}-${String(j.mois).padStart(2, "0")}-${String(j.jour).padStart(2, "0")}`;
}

/**
 * Décalage (ms) entre le fuseau marocain et UTC à l'instant donné.
 * Calculé via Intl : aucun décalage n'est codé en dur, le basculement du
 * ramadan (UTC+0) est donc pris en compte automatiquement.
 */
function decalageMaroc(instant: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSEAU_MAROC,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asUTC = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
    // Intl ne restitue pas les millisecondes. Un décalage horaire étant
    // toujours un nombre entier de minutes, celles de l'instant sont
    // identiques en local : on les réinjecte. Sans cela le décalage est
    // faux de quelques millisecondes, ce qui suffit à faire basculer
    // 23:59:59.999 au lendemain — et donc l'échéance d'un jour entier.
    instant.getUTCMilliseconds()
  );
  return asUTC - instant.getTime();
}

/** Jour civil marocain correspondant à un instant. */
export function jourCivilMaroc(instant: Date): JourCivil {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSEAU_MAROC,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return { annee: get("year"), mois: get("month"), jour: get("day") };
}

/** Jour de la semaine (0 = dimanche) d'un jour civil. */
export function jourSemaine(j: JourCivil): JourSemaine {
  return new Date(Date.UTC(j.annee, j.mois - 1, j.jour)).getUTCDay() as JourSemaine;
}

/** Jour civil + n jours calendaires. */
export function ajouterJours(j: JourCivil, n: number): JourCivil {
  const d = new Date(Date.UTC(j.annee, j.mois - 1, j.jour) + n * MS_JOUR);
  return { annee: d.getUTCFullYear(), mois: d.getUTCMonth() + 1, jour: d.getUTCDate() };
}

/** Le jour est-il férié (fête nationale fixe, fête mobile ou fermeture agence) ? */
export function ferieDu(j: JourCivil): Libelle | null {
  const fixe = JOURS_FERIES_FIXES.find((f) => f.mois === j.mois && f.jour === j.jour);
  if (fixe) return fixe.nom;
  return FERIES_MOBILES_INDEX.get(cleJour(j)) ?? null;
}

/** Jour ouvrable = ni jour exclu (repos hebdomadaire), ni jour férié. */
export function estJourOuvrable(j: JourCivil): boolean {
  if (JOURS_EXCLUS.includes(jourSemaine(j))) return false;
  return ferieDu(j) === null;
}

/** Premier jour ouvrable à partir de `j` (inclus). */
export function prochainJourOuvrable(j: JourCivil): JourCivil {
  let courant = j;
  for (let i = 0; i < REGLE_DELAIS.maxIterations; i++) {
    if (estJourOuvrable(courant)) return courant;
    courant = ajouterJours(courant, 1);
  }
  return courant; // garde-fou : configuration sans aucun jour ouvrable
}

/**
 * Ajoute `n` jours ouvrables à un jour civil.
 * Le jour de départ n'est jamais compté : `ajouterJoursOuvrables(lundi, 1)`
 * renvoie mardi (ou le premier jour ouvrable suivant).
 */
export function ajouterJoursOuvrables(depart: JourCivil, n: number): JourCivil {
  let courant = depart;
  let restants = Math.max(0, Math.trunc(n));
  let gardeFou = 0;
  while (restants > 0 && gardeFou++ < REGLE_DELAIS.maxIterations) {
    courant = ajouterJours(courant, 1);
    if (estJourOuvrable(courant)) restants--;
  }
  return courant;
}

/**
 * Nombre de jours ouvrables séparant deux jours civils, le jour de départ
 * exclu et le jour d'arrivée inclus. Négatif si `fin` précède `debut`.
 */
export function joursOuvrablesEntre(debut: JourCivil, fin: JourCivil): number {
  const sens = cleJour(fin) >= cleJour(debut) ? 1 : -1;
  let courant = debut;
  let compte = 0;
  let gardeFou = 0;
  while (cleJour(courant) !== cleJour(fin) && gardeFou++ < REGLE_DELAIS.maxIterations) {
    courant = ajouterJours(courant, sens);
    if (estJourOuvrable(courant)) compte += sens;
  }
  return compte;
}

/** Instant exact de fin d'un jour civil marocain (heure limite configurée). */
export function finDeJourneeMaroc(j: JourCivil): Date {
  const approx = new Date(
    Date.UTC(j.annee, j.mois - 1, j.jour, REGLE_DELAIS.heureLimite, REGLE_DELAIS.minuteLimite, 59, 999)
  );
  // Deux passes : la première estime le décalage, la seconde le corrige si
  // l'heure visée tombe juste après un changement d'heure.
  const premierJet = new Date(approx.getTime() - decalageMaroc(approx));
  return new Date(approx.getTime() - decalageMaroc(premierJet));
}

/** Délai (en jours ouvrables) applicable à un type de sinistre. */
export function delaiPourType(type: string | null | undefined): number {
  if (!type) return DELAI_PAR_DEFAUT;
  return DELAIS_PAR_TYPE[type] ?? DELAI_PAR_DEFAUT;
}

/**
 * DATE LIMITE DE DÉCLARATION À L'ASSUREUR.
 *
 * Point de départ : le jour civil marocain de survenance. Le jour même ne
 * compte pas (`REGLE_DELAIS.compterJourSurvenance`), puis on avance du
 * nombre de jours ouvrables accordé au type de sinistre. L'échéance est
 * l'instant de fin du dernier jour ouvrable.
 */
export function calculerDateLimiteDeclaration(
  dateSurvenance: Date | string,
  type: string | null | undefined
): Date {
  const survenance = typeof dateSurvenance === "string" ? new Date(dateSurvenance) : dateSurvenance;
  const jourSurvenance = jourCivilMaroc(survenance);
  const delai = delaiPourType(type);

  // Départ : le jour de survenance s'il compte, sinon le jour ouvrable
  // suivant sert de base au décompte.
  const base = REGLE_DELAIS.compterJourSurvenance
    ? ajouterJours(prochainJourOuvrable(jourSurvenance), -1)
    : jourSurvenance;

  return finDeJourneeMaroc(ajouterJoursOuvrables(base, delai));
}

// -----------------------------------------------------------------------------
// 6. ÉTAT DU COMPTE À REBOURS
// -----------------------------------------------------------------------------

/**
 * `declare`  — la déclaration est partie : le compte à rebours s'arrête.
 * `retard`   — échéance dépassée (ROUGE).
 * `aujourdhui` / `urgent` — il reste ≤ seuilAlerteJours jours ouvrables (JAUNE).
 * `ok`       — dans les temps (VERT).
 */
export type EtatDelai = "declare" | "retard" | "aujourdhui" | "urgent" | "ok";

/** Tons du design system (cf. DESIGN-SYSTEM.md §3). */
export type TonDelai = "success" | "warning" | "danger";

export interface EvaluationDelai {
  /** Échéance calculée. */
  dateLimite: Date;
  /** Jours ouvrables accordés au type de sinistre. */
  delaiJours: number;
  /**
   * Jours ouvrables restants : 0 = dernier jour, négatif = retard.
   * `null` lorsque la déclaration est déjà partie.
   */
  joursRestants: number | null;
  /** Jours ouvrables de retard (0 si aucun retard). */
  joursRetard: number;
  etat: EtatDelai;
  tone: TonDelai;
  /** Déclaration déjà transmise à l'assureur. */
  declare: boolean;
  /** Libellé court du compte à rebours (chip de la carte). */
  label: Libelle;
}

export interface EntreeDelai {
  /** Date et heure de survenance du sinistre. */
  dateHeure: Date | string;
  /** Type de sinistre (clé de DELAIS_PAR_TYPE). */
  type: string | null | undefined;
  /** Date de déclaration effective à l'assureur — arrête le compte à rebours. */
  dateDeclaration?: Date | string | null;
}

function libelleCompteARebours(etat: EtatDelai, jours: number, dateLimite: Date): Libelle {
  const dateFr = new Intl.DateTimeFormat("fr-MA", {
    timeZone: FUSEAU_MAROC,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dateLimite);

  switch (etat) {
    case "declare":
      return { fr: "Déclaré", ar: "تم التصريح" };
    case "retard":
      return jours === 1
        ? { fr: "En retard de 1 jour", ar: "متأخر بيوم واحد" }
        : { fr: `En retard de ${jours} jours`, ar: `متأخر بـ ${jours} أيام` };
    case "aujourdhui":
      return { fr: `Dernier jour — ${dateFr}`, ar: `آخر يوم — ${dateFr}` };
    case "urgent":
      return jours === 1
        ? { fr: "Plus qu'1 jour ouvrable", ar: "يوم عمل واحد متبقٍ" }
        : { fr: `Plus que ${jours} jours ouvrables`, ar: `${jours} أيام عمل متبقية` };
    default:
      return jours === 1
        ? { fr: "1 jour ouvrable restant", ar: "يوم عمل واحد متبقٍ" }
        : { fr: `${jours} jours ouvrables restants`, ar: `${jours} أيام عمل متبقية` };
  }
}

/**
 * Évalue le compte à rebours d'un sinistre : échéance, jours restants,
 * état et TON D'AFFICHAGE (vert / jaune à J-2 / rouge en retard).
 */
export function evaluerDelai(entree: EntreeDelai, maintenant: Date = new Date()): EvaluationDelai {
  const dateLimite = calculerDateLimiteDeclaration(entree.dateHeure, entree.type);
  const delaiJours = delaiPourType(entree.type);

  if (entree.dateDeclaration) {
    return {
      dateLimite,
      delaiJours,
      joursRestants: null,
      joursRetard: 0,
      etat: "declare",
      tone: "success",
      declare: true,
      label: libelleCompteARebours("declare", 0, dateLimite),
    };
  }

  const jourLimite = jourCivilMaroc(dateLimite);
  const jourCourant = jourCivilMaroc(maintenant);
  // Jours ouvrables restants : 0 = l'échéance tombe aujourd'hui.
  const restants =
    maintenant.getTime() > dateLimite.getTime()
      ? -Math.max(1, Math.abs(joursOuvrablesEntre(jourLimite, jourCourant)))
      : joursOuvrablesEntre(jourCourant, jourLimite);

  let etat: EtatDelai;
  if (restants < 0) etat = "retard";
  else if (restants === 0) etat = "aujourdhui";
  else if (restants <= REGLE_DELAIS.seuilAlerteJours) etat = "urgent";
  else etat = "ok";

  const tone: TonDelai = etat === "retard" ? "danger" : etat === "ok" ? "success" : "warning";

  return {
    dateLimite,
    delaiJours,
    joursRestants: restants,
    joursRetard: restants < 0 ? -restants : 0,
    etat,
    tone,
    declare: false,
    label: libelleCompteARebours(etat, Math.abs(restants), dateLimite),
  };
}

/** Échéance formatée pour l'affichage, le PDF et le message à l'assureur. */
export function formaterDateLimite(dateLimite: Date, lang: "fr" | "ar" = "fr"): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
    timeZone: FUSEAU_MAROC,
    dateStyle: "long",
  }).format(dateLimite);
}

/**
 * Phrase explicative de la règle appliquée, affichée sous le compte à rebours
 * et reprise dans le PDF : l'utilisateur doit toujours savoir D'OÙ vient la
 * date limite qu'on lui oppose.
 */
export function expliquerRegle(type: string | null | undefined, lang: "fr" | "ar" = "fr"): string {
  const jours = delaiPourType(type);
  const exclusDimanche = JOURS_EXCLUS.includes(0);
  const exclusSamedi = JOURS_EXCLUS.includes(6);
  if (lang === "ar") {
    const repos = exclusSamedi && exclusDimanche ? "السبت والأحد" : exclusDimanche ? "الأحد" : "—";
    return `${jours} أيام عمل ابتداءً من اليوم الموالي للحادث، باستثناء ${repos} والأعياد الوطنية.`;
  }
  const repos = exclusSamedi && exclusDimanche ? "samedis et dimanches" : exclusDimanche ? "dimanches" : "—";
  return `${jours} jours ouvrables à compter du lendemain du sinistre, ${repos} et jours fériés nationaux exclus.`;
}

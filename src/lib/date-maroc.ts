// =============================================================================
// FUSEAU DE RÉFÉRENCE DE L'AGENCE — source unique de la « date du jour »
//
// Règle de projet : dès qu'un calcul a besoin de « aujourd'hui », il passe
// par ce module. Il est écrit ici, et NULLE PART AILLEURS :
//   • le fuseau IANA de référence                                  → FUSEAU_MAROC
//   • le passage instant ↔ jour civil marocain                     → jourCivilMaroc
//   • la valeur d'un champ `<input type="date|datetime-local">`    → dateDuJourMaroc / champDateHeureMaroc
//
// POURQUOI UN FUSEAU EXPLICITE
// -----------------------------
// Le serveur (Vercel) tourne en UTC et le téléphone de l'agent peut être
// réglé sur n'importe quel fuseau. Dans les deux cas, « aujourd'hui » sans
// fuseau n'est PAS « aujourd'hui à Casablanca » :
//   à 00 h 30 à Casablanca (UTC+1), il est 23 h 30 UTC la VEILLE —
//   une date calculée en UTC propose donc le jour précédent.
// Le Maroc est à UTC+1 toute l'année et repasse à UTC+0 pendant le ramadan
// (2026 : du 15 février au 22 mars). **Aucun décalage n'est donc codé en
// dur** : tout passe par `Intl` et la base IANA, qui connaissent les règles
// et leurs changements.
//
// CE MODULE NE TOUCHE JAMAIS AUX MONTANTS
// ---------------------------------------
// Il ne fournit que des dates et des heures. Le calcul de la durée locative,
// du tarif dégressif, de la TVA, de la caution et de la disponibilité reste
// intégralement dans `src/app/api/reservations/**` et dans `preview` du
// formulaire — inchangés.
// =============================================================================

/**
 * Fuseau IANA de l'agence. À utiliser tel quel dans `timeZone` : c'est la
 * désignation qui porte les règles (UTC+1, et UTC+0 pendant le ramadan),
 * jamais un décalage figé du type `UTC+1` ou `+01:00`.
 */
export const FUSEAU_MAROC = "Africa/Casablanca";

/** Jour civil, indépendant de tout fuseau : { annee, mois 1-12, jour 1-31 }. */
export interface JourCivil {
  annee: number;
  mois: number;
  jour: number;
}

const MS_JOUR = 24 * 60 * 60 * 1000;

/** Deux chiffres : 9 → « 09 ». */
function deuxChiffres(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Décalage (en millisecondes) entre l'heure marocaine et UTC à l'instant
 * donné, estimé via `Intl`. Positif = heures à ajouter à UTC pour obtenir
 * l'heure locale (UTC+1 → 3 600 000 ; ramadan UTC+0 → 0).
 */
export function decalageMaroc(instant: Date): number {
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
    // Selon les versions d'ICU, `hour12: false` rend « 24 » à minuit.
    get("hour") % 24,
    get("minute"),
    get("second"),
    // Intl ne restitue pas les millisecondes. Un décalage horaire étant
    // toujours un nombre entier de minutes, celles de l'instant sont
    // identiques en local : on les réinjecte. Sans cela le décalage est
    // faux de quelques millisecondes, ce qui suffit à faire basculer
    // 23:59:59.999 au lendemain — et donc une date d'un jour entier.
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

/** « 2026-03-09 » à partir d'un jour civil. */
export function cleJour(j: JourCivil): string {
  return `${String(j.annee).padStart(4, "0")}-${deuxChiffres(j.mois)}-${deuxChiffres(j.jour)}`;
}

/** Jour civil + n jours calendaires (n négatif autorisé). */
export function ajouterJours(j: JourCivil, n: number): JourCivil {
  const d = new Date(Date.UTC(j.annee, j.mois - 1, j.jour) + n * MS_JOUR);
  return { annee: d.getUTCFullYear(), mois: d.getUTCMonth() + 1, jour: d.getUTCDate() };
}

/** Heure (HH:mm) de l'horloge marocaine à un instant donné. */
export function heureMaroc(instant: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSEAU_MAROC,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return `${deuxChiffres(get("hour") % 24)}:${deuxChiffres(get("minute"))}`;
}

/** Date du jour au Maroc, au format « AAAA-MM-JJ » (attribut `min`, comparaisons…). */
export function dateDuJourMaroc(instant: Date = new Date()): string {
  return cleJour(jourCivilMaroc(instant));
}

/**
 * Date + heure au Maroc, au format « AAAA-MM-JJTHH:mm » — exactement ce que
 * attend un `<input type="datetime-local">`, qui lit une heure LOCALE et non
 * un instant UTC (`toISOString()` décalerait la valeur de plusieurs heures).
 *
 * `instant` fournit le JOUR, `heures`/`minutes` l'heure imposée : le résultat
 * ne dépend donc pas de l'heure à laquelle le formulaire est ouvert.
 * `joursEnPlus` décale le jour civil (1 = le lendemain) SANS re-consulter
 * l'horloge : départ et retour calculés sur le même `instant` ne peuvent pas
 * se retrouver de part et d'autre de minuit.
 */
export function champDateHeureMaroc(
  instant: Date,
  heures: number,
  minutes = 0,
  joursEnPlus = 0
): string {
  const jour = ajouterJours(jourCivilMaroc(instant), joursEnPlus);
  return `${cleJour(jour)}T${deuxChiffres(heures)}:${deuxChiffres(minutes)}`;
}

/**
 * Jour civil marocain (+ heure) → instant réel.
 *
 * Deux passes : la première estime le décalage, la seconde le corrige si
 * l'heure visée tombe juste après un changement d'heure. Utile pour comparer
 * une date saisie à un instant (alerte, échéance, fin de journée).
 */
export function instantEnMaroc(
  j: JourCivil,
  heures = 0,
  minutes = 0,
  secondes = 0,
  millisecondes = 0
): Date {
  const approx = new Date(Date.UTC(j.annee, j.mois - 1, j.jour, heures, minutes, secondes, millisecondes));
  const premierJet = new Date(approx.getTime() - decalageMaroc(approx));
  return new Date(approx.getTime() - decalageMaroc(premierJet));
}

/**
 * Normalise la valeur d'un champ `datetime-local` en « AAAA-MM-JJTHH:mm ».
 *
 * Le navigateur peut envoyer la même valeur avec ou sans secondes, avec un
 * separateur différent selon les moteurs de rendu ; on ne retient que le
 * couple date + minute. `null` si la valeur n'est pas exploitable — un champ
 * vide ou mal formé ne déclenche AUCUNE alerte.
 */
export function normaliserChampDateHeure(valeur: string | null | undefined): string | null {
  if (!valeur) return null;
  const brut = valeur.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(brut);
  if (!m) return null;
  const [, annee, mois, jour, heures, minutes] = m;
  if (Number(heures) > 23 || Number(minutes) > 59) return null;
  // Le jour doit EXISTER (pas de 31 février ni de 30 février). Le contrôle
  // passe par UTC pour rester indépendant du fuseau de la machine.
  const date = new Date(Date.UTC(Number(annee), Number(mois) - 1, Number(jour)));
  const valide =
    date.getUTCFullYear() === Number(annee) &&
    date.getUTCMonth() + 1 === Number(mois) &&
    date.getUTCDate() === Number(jour);
  return valide ? `${annee}-${mois}-${jour}T${heures}:${minutes}` : null;
}

/**
 * Compare une valeur de champ `datetime-local` (heure locale marocaine) à
 * l'horloge marocaine du moment.
 *
 * Les deux côtés sont dans la MÊME convention — l'heure civile de Casablanca —
 * la comparaison porte donc sur des chaînes à largeur fixe, sans arithmétique
 * de fuseau et sans dépendre du réglage de l'appareil. Renvoie `true` quand
 * l'instant saisi est déjà écoulé, `false` à l'égalité (un départ à l'heure
 * pile n'est pas « passé ») et `false` sur une valeur inutilisable.
 */
export function heureDejaPasseAuMaroc(valeur: string | null | undefined, instant: Date = new Date()): boolean {
  const saisie = normaliserChampDateHeure(valeur);
  if (!saisie) return false;
  const maintenant = `${dateDuJourMaroc(instant)}T${heureMaroc(instant)}`;
  return saisie < maintenant;
}

// -----------------------------------------------------------------------------
// DIAGNOSTIC DE FUSEAU — à quoi a ressemblé le calcul « aujourd'hui »
// -----------------------------------------------------------------------------
// Le pré-remplissage est calculé DANS LE NAVIGATEUR : ce que vaut « aujourd'hui
// » ne dépend donc ni de Vercel, ni du fuseau du téléphone. Ce diagnostic reste
// utile pour deux contrôles en production :
//   1. le runtime Node connaît-il la zone IANA `Africa/Casablanca` ? (une build
//      Node en « small-icu » ne connaît QUE `UTC` et `GMT` : le fuseau demandé
//      serait alors silencieusement ignoré) ;
//   2. de combien le serveur et l'appareil sont-ils à côté, aujourd'hui ?
// Usage : `bun run scripts/verifier-fuseau-casablanca.ts` (ou la route
// `GET /api/diagnostics/fuseau`, protégée par la session).

export interface DiagnosticFuseau {
  /** Fuseau attendu. */
  fuseau: string;
  /** `false` = le runtime ne connaît pas la zone : ne PAS lui confier la date. */
  intlSupporte: boolean;
  /** « 2026-10-10 » — la valeur retenue par l'application. */
  dateMaroc: string;
  /** « 18:53 » — l'heure civile de Casablanca. */
  heureMaroc: string;
  /** Décalage constaté en heures (1 hors ramadan, 0 pendant). JAMAIS une constante. */
  decalageHeures: number;
  /** « 2026-10-09 » : ce qu'un calcul en UTC aurait proposé. */
  dateUtc: string;
  /** Ce que propose le fuseau système de la machine (UTC sur Vercel, réglage client ailleurs). */
  dateSysteme: string;
  /** Le fuseau système est-il d'accord avec le Maroc ? */
  systemeAligne: boolean;
  /** Le calcul en UTC aurait-il proposé un jour différent ? */
  utcDerape: boolean;
}

/** État du fuseau à un instant donné — pour vérifier un environnement précis. */
export function diagnosticFuseauMaroc(instant: Date = new Date()): DiagnosticFuseau {
  let intlSupporte = false;
  try {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: FUSEAU_MAROC, year: "numeric" });
    intlSupporte = fmt.resolvedOptions().timeZone === FUSEAU_MAROC;
  } catch {
    intlSupporte = false;
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  const dateSysteme = `${instant.getFullYear()}-${pad(instant.getMonth() + 1)}-${pad(instant.getDate())}`;
  const dateMaroc = dateDuJourMaroc(instant);
  const dateUtc = `${instant.getUTCFullYear()}-${pad(instant.getUTCMonth() + 1)}-${pad(instant.getUTCDate())}`;

  return {
    fuseau: FUSEAU_MAROC,
    intlSupporte,
    dateMaroc,
    heureMaroc: heureMaroc(instant),
    decalageHeures: decalageMaroc(instant) / 3_600_000,
    dateUtc,
    dateSysteme,
    systemeAligne: dateSysteme === dateMaroc,
    utcDerape: dateMaroc !== dateUtc,
  };
}

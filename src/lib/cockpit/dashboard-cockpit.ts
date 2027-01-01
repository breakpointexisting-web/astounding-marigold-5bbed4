/* ============================================================
   LOGIQUE DU TABLEAU DE BORD — fonctions PURES, testées.
   ------------------------------------------------------------
   Tout ce qui décide « quoi afficher et dans quel ordre » vit ici,
   jamais dans le JSX : gravité des actions, libellé de retard,
   périodes de comparaison, occupation, signature de plaque.

   Aucune dépendance à React ni à la base : importable par le
   serveur (route API), par la démo et par les tests.
   ============================================================ */

import type {
  ActionItemData,
  DashboardSnapshot,
  KpiData,
  Locale,
  MovementRow,
  Severity,
} from "./dashboard-types";

/* ------------------------------------------------------------------
   1. MONNAIE — « 32 544 MAD », espace insécable, jamais de décimales.
   ------------------------------------------------------------------ */
const NBSP = "\u00A0";

export function formatMAD(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "—";
  const rounded = Math.round(amount);
  const digits = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${rounded < 0 ? "-" : ""}${digits}${NBSP}MAD`;
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** Libellé arabe des dossiers à facturer, sans modifier leur valeur. */
export function arabicUnbilledCount(count: number): string {
  const value = Math.round(count);
  const category = new Intl.PluralRules("ar").select(value);
  if (category === "one") return "ملف واحد للفوترة";
  if (category === "two") return "ملفان للفوترة";
  if (category === "few") return `${formatCount(value)} ملفات للفوترة`;
  if (category === "many") return `${formatCount(value)} ملفًا للفوترة`;
  return `${formatCount(value)} ملف للفوترة`;
}

/** « 9 dossiers » — pluriel français correct, jamais « 1 dossier(s) ». */
export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${count}\u00A0${count > 1 ? (pluralForm ?? `${singular}s`) : singular}`;
}

export function formatPct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${Math.round(n)}${NBSP}%`;
}

export function formatSigned(n: number, unit: "pct" | "pp" | "day" = "pct"): string {
  const sign = n > 0 ? "+" : n < 0 ? "−" : "±";
  const value = Math.abs(n);
  const suffix = unit === "pp" ? `${NBSP}pt` : unit === "day" ? `${NBSP}j` : `${NBSP}%`;
  return `${sign}${value}${suffix}`;
}

/** Formate une valeur KPI selon son type déclaré. */
export function formatKpiValue(kpi: Pick<KpiData, "value" | "format">): string {
  if (kpi.format === "mad") return formatMAD(kpi.value);
  if (kpi.format === "pct") return formatPct(kpi.value);
  return formatCount(kpi.value);
}

/* ------------------------------------------------------------------
   2. PLAQUES MAROCAINES
   « 34567-C-8 » se lit numéro | lettre | préfecture, mais ne doit
   jamais être coupé sur deux lignes ni inversé en RTL.
   ------------------------------------------------------------------ */
export interface ParsedPlate {
  number: string;
  letter: string;
  prefecture: string;
  /** Libellé complet à voix haute (accessibilité). */
  spoken: string;
}

const PLATE_SPLIT = /^(\d+)\s*[-–]\s*([A-Za-zÀ-ÿ\u0600-\u06FF]{1,3})\s*[-–]\s*(\d+)$/;
const PLATE_WILAYA = /^([A-Z]{2,6})\s*[-–]\s*(\d+)$/;

export function parsePlate(plate: string | null | undefined): ParsedPlate | null {
  if (!plate) return null;
  const value = plate.trim();
  const classic = value.match(PLATE_SPLIT);
  if (classic) {
    const [, number, letter, prefecture] = classic;
    return {
      number,
      letter: letter.toUpperCase(),
      prefecture,
      spoken: `${number}, ${letter.toUpperCase()}, ${prefecture}`,
    };
  }
  // Ancien format / véhicule W (WIAQI-12345) : on garde le bloc tel quel.
  const legacy = value.match(PLATE_WILAYA);
  if (legacy) {
    return { number: legacy[2], letter: legacy[1], prefecture: "", spoken: value };
  }
  return null;
}

/* ------------------------------------------------------------------
   3. PÉRIODES — un delta n'existe jamais sans sa période de référence.
   Le mois en cours est comparé au MÊME nombre de jours du mois
   précédent (« à date ») : comparer 8 jours à 31 gonflait les deltas.
   ------------------------------------------------------------------ */
export function monthToDateWindow(now: Date, dayOffset = 0): { from: Date; to: Date } {
  const base = new Date(now.getFullYear(), now.getMonth() + dayOffset, 1, 0, 0, 0, 0);
  const to = new Date(now.getFullYear(), now.getMonth() + dayOffset, now.getDate(), 23, 59, 59, 999);
  return { from: base, to };
}

/**
 * Delta de revenus comparable : on rapporte la somme de la période
 * courante à celle de la même fenêtre du mois précédent. Si la fenêtre
 * de référence est vide, on renvoie `null` (pas de « +100 % » inventé).
 */
export function comparableDelta(current: number, reference: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(reference) || reference <= 0) return null;
  return Math.round(((current - reference) / reference) * 100);
}

/** Occupation métier : véhicules loués / flotte hors immobilisations. */
export function occupancyRate(input: {
  rented: number;
  reserved?: number;
  maintenance?: number;
  outOfService?: number;
  total: number;
}): number {
  const usable = input.total - (input.maintenance ?? 0) - (input.outOfService ?? 0);
  if (usable <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((input.rented / usable) * 100)));
}

/** Disponibilité : véhicules prêts à louer / flotte totale. */
export function availabilityRate(input: { available: number; total: number }): number {
  if (input.total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((input.available / input.total) * 100)));
}

/* ------------------------------------------------------------------
   4. URGENCE — l'ordre du centre d'action, et de lui seul.
   ------------------------------------------------------------------ */
export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
};

/**
 * Gravité d'un retard de retour. Volontairement à trois crans :
 * au-delà de 7 jours ce n'est plus « en retard », c'est un contentieux.
 */
export function returnSeverity(overdueDays: number): Severity {
  if (overdueDays >= 7) return "critical";
  if (overdueDays >= 1) return "high";
  return "medium";
}

/** « +23 j » — jamais « il y a 23 jours » dans une colonne de retard. */
export function lateLabel(overdueDays: number): string | undefined {
  if (!Number.isFinite(overdueDays) || overdueDays <= 0) return undefined;
  return `+${Math.round(overdueDays)}${NBSP}j`;
}

/** Nombre de jours pleins entre deux instants (positif = d2 après d1). */
export function daysBetween(d1: string | Date, d2: string | Date): number {
  const a = typeof d1 === "string" ? new Date(d1) : d1;
  const b = typeof d2 === "string" ? new Date(d2) : d2;
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000);
}

/**
 * Trie les actions : gravité d'abord, puis l'ancienneté (le plus vieux
 * d'abord), puis le montant. Un tri stable : deux éléments identiques
 * gardent l'ordre d'entrée, l'écran ne « saute » pas entre deux rendus.
 */
export function sortActions(actions: ActionItemData[]): ActionItemData[] {
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => {
      const bySeverity = SEVERITY_RANK[a.action.severity] - SEVERITY_RANK[b.action.severity];
      if (bySeverity !== 0) return bySeverity;
      const byAge = (b.action.ageDays ?? 0) - (a.action.ageDays ?? 0);
      if (byAge !== 0) return byAge;
      const byAmount = (b.action.amount ?? 0) - (a.action.amount ?? 0);
      if (byAmount !== 0) return byAmount;
      return a.index - b.index;
    })
    .map(({ action }) => action);
}

/** Trie les mouvements du jour : retard le plus ancien d'abord, puis l'heure. */
export function sortMovements(rows: MovementRow[]): MovementRow[] {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const byOffset = a.row.offsetDays - b.row.offsetDays;
      if (byOffset !== 0) return byOffset;
      return a.index - b.index;
    })
    .map(({ row }) => row);
}

/**
 * Une seule ligne de statut. Construite à partir des actions DÉJÀ
 * comptées ailleurs dans l'écran : aucun doublon possible, et elle
 * disparaît quand tout est traité.
 */
export function statusLine(snapshot: Pick<DashboardSnapshot, "actions" | "movements">, lang: Locale): string {
  const critical = snapshot.actions.filter((a) => a.severity === "critical").length;
  const high = snapshot.actions.filter((a) => a.severity === "high").length;
  const overdue = snapshot.movements.returns.filter((row) => row.offsetDays < 0).length;

  // UNE phrase, deux faits maximum, portant uniquement sur le RISQUE.
  // Le volume du jour (départs / retours) vit dans les onglets : le
  // répéter ici créerait exactement le doublon reproché à la v1.
  if (lang === "ar") {
    if (critical === 0 && high === 0) return "لا شيء مستعجل اليوم — اليوم جاهز.";
    return `${critical} ملف حرج · ${high} للمعالجة`;
  }
  if (critical === 0 && high === 0) {
    return overdue > 0
      ? `Aucun dossier critique · ${overdue} retour${overdue > 1 ? "s" : ""} à récupérer`
      : "Rien d’urgent. La journée est prête.";
  }
  return [
    `${critical} dossier${critical > 1 ? "s" : ""} critique${critical > 1 ? "s" : ""}`,
    `${high} à traiter`,
    // Le compte des retours n'est ajouté que s'il apporte un NOMBRE NOUVEAU :
    // répéter « 2 » pour deux faits différents se lit comme une erreur.
    overdue && overdue !== critical && overdue !== high
      ? `${overdue} retour${overdue > 1 ? "s" : ""} dépassé${overdue > 1 ? "s" : ""}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Résout un texte bilingue. Une chaîne simple (nom propre) passe telle quelle. */
export function localized(value: string | Record<Locale, string>, lang: Locale): string {
  if (typeof value === "string") return value;
  return value[lang] ?? value.fr;
}

/* ------------------------------------------------------------------
   5. SALUTATION — avec le prénom, jamais « Bonsoir » tout court.
   Le fuseau de l'agence (Africa/Casablanca) fait foi.
   ------------------------------------------------------------------ */
export function greetingFirst(firstName: string, now: Date, lang: Locale): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: "Africa/Casablanca",
    }).format(now),
  );
  const name = (firstName || "").trim();
  if (lang === "ar") {
    const ar = hour < 12 ? "صباح الخير" : hour < 18 ? "مساء الخير" : "مساء الخير";
    return name ? `${ar} ${name}` : ar;
  }
  const fr = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
  return name ? `${fr}, ${name}` : fr;
}

export function todayLabel(now: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Casablanca",
  }).format(now);
}

/* ------------------------------------------------------------------
   6. ÉTATS DÉRIVÉS — vides, erreurs et extrêmes sont des DONNÉES,
   pas des branches cachées dans le JSX.
   ------------------------------------------------------------------ */
export function isAllClear(snapshot: Pick<DashboardSnapshot, "actions">): boolean {
  return snapshot.actions.length === 0;
}

/** Valeur affichable sans dépasser la largeur : jamais de troncature de chiffre. */
export function compactMAD(amount: number): { value: string; full: string } {
  const full = formatMAD(amount);
  if (Math.abs(amount) >= 1_000_000) {
    const millions = amount / 1_000_000;
    const decimals = Math.abs(millions) >= 10 ? 0 : 1;
    return { value: `${millions.toFixed(decimals).replace(".", ",")}${NBSP}M${NBSP}MAD`, full };
  }
  return { value: full, full };
}

/** Longueur maximale d'un nom affiché avant qu'il ne soit rogné visuellement. */
export const NAME_CLAMP = 34;

export function splitClientName(name: string): { display: string; initials: string } {
  const clean = name.trim().replace(/\s+/g, " ");
  const initials = clean
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return { display: clean, initials };
}

/** Position d'une attente relative à un instant (0 = maintenant, 100 = fin). */
export function progressBetween(startISO: string, endISO: string, now: Date): number {
  const start = new Date(startISO).getTime();
  const end = new Date(endISO).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.max(0, Math.min(100, ((now.getTime() - start) / (end - start)) * 100));
}

/** Dates civiles d'une fenêtre [from, to[, sans heure : « 26 déc. 2026 – 1 janv. 2027 ». */
export function formatPeriodRange(from: string, to: string, lang: Locale): string {
  const start = new Date(from), end = new Date(Math.max(+start, Date.parse(to) - 1));
  return formatDateRange(start, end, lang);
}

/** Node et les navigateurs n'emploient pas les mêmes espaces fines autour du tiret :
 * sans normalisation, le texte du serveur diffère de celui du client (erreur d'hydratation). */
export function formatDateRange(start: Date, end: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Casablanca", numberingSystem: "latn",
  }).formatRange(start, end).replace(/[\u2009\u202f\u00a0]/g, " ");
}

/** Formats de base — Agence de location Maroc
 * Règle de présentation cohérente choisie pour toute l'interface :
 * - Prix journalier : "450 MAD / jour" (HT) — le HT est indiqué en secondaire
 * - Prix total : "1 350 MAD TTC" — TVA 20% incluse
 * - La même présentation est utilisée dans homepage, flotte, fiche, réservation, récapitulatif
 * - Aucune incohérence visuelle entre HT/TTC : HT pour le journalier, TTC pour le total
 */

export function formatMAD(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return new Intl.NumberFormat("fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Format prix journalier cohérent : "450 MAD / jour"
 * Utilisé partout pour le prix à la journée (toujours HT)
 */
export function formatPricePerDay(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const formatted = new Intl.NumberFormat("fr-MA", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formatted} MAD / jour`;
}

/**
 * Format prix TTC cohérent : "1 350 MAD TTC"
 */
export function formatPriceTTC(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const formatted = new Intl.NumberFormat("fr-MA", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formatted} MAD TTC`;
}

/**
 * Format prix HT cohérent : "450 MAD HT"
 */
export function formatPriceHT(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  const formatted = new Intl.NumberFormat("fr-MA", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `${formatted} MAD HT`;
}

export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("fr-MA").format(n);
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function formatDateShort(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function daysBetween(start: Date | string, end: Date | string): number {
  const s = typeof start === "string" ? new Date(start) : start;
  const e = typeof end === "string" ? new Date(end) : end;
  const diff = e.getTime() - s.getTime();
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

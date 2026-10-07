/**
 * Utilitaires formatage — Agence de location Maroc
 */

// Séparateur de milliers : espace insécable (U+00A0), jamais un point.
// fr-FR groupe par espaces insécables fines (U+202F) ; on normalise vers
// l'espace insécable classique, dont le glyphe est présent partout.
// → « 15 876 MAD », jamais « 15.876 MAD ».
function nbsp(text: string): string {
  return text.replace(/\u202F|\u00A0/g, "\u00A0");
}

// Formatage montant en MAD (Dirham marocain)
export function formatMAD(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return nbsp(
    new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: "MAD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  );
}

// Formatage nombre simple
export function formatNumber(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  return nbsp(new Intl.NumberFormat("fr-FR").format(n));
}

// Formatage taille de fichier (Ko / Mo) — module documents Tasrih (phase 3)
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${nbsp(new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(bytes / 1024))} Ko`;
  return `${nbsp(new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(bytes / (1024 * 1024)))} Mo`;
}

// Formatage date courte
export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

// Formatage date + heure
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

// Date relative : "il y a 3 jours", "dans 5 jours"
export function formatRelativeDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  const diff = d.getTime() - now.getTime();
  const days = Math.round(diff / (1000 * 60 * 60 * 24));
  const rtf = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });
  return rtf.format(days, "day");
}

// Nombre de jours entre deux dates
export function daysBetween(start: Date | string, end: Date | string): number {
  const s = typeof start === "string" ? new Date(start) : start;
  const e = typeof end === "string" ? new Date(end) : end;
  const diff = e.getTime() - s.getTime();
  return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

// Calcul TVA 20%
export function computeTVA(ht: number, rate: number = 0.20): { ht: number; tva: number; ttc: number } {
  const tva = Math.round(ht * rate);
  return { ht, tva, ttc: ht + tva };
}

// Vérifie si une date est proche (alerte)
export function daysUntil(date: Date | string | null | undefined): number | null {
  if (!date) return null;
  const d = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

// Classe CSS selon échéance — le rôle reste stable sur tout le dashboard :
// retard = danger rouge ; 0–7 jours = urgence ambre ; à venir = information
// sarcelle ; échéance lointaine = neutre. Le vert reste réservé aux états réussis.
export function urgencyClass(days: number | null): string {
  if (days === null) return "tone-neutral";
  if (days < 0) return "tone-danger";
  if (days <= 7) return "tone-warning";
  if (days <= 30) return "tone-info";
  return "tone-neutral";
}

export function urgencyLabel(days: number | null): string {
  if (days === null) return "—";
  if (days < 0) return "En retard";
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  if (days <= 7) return `Dans ${days} jours`;
  if (days <= 30) return `Dans ${days} jours`;
  return `Dans ${Math.round(days / 30)} mois`;
}

// MAJUSCULES sans accents — saisie sur les formulaires officiels (portail
// Tasrih-Saeq, imprimés administratifs) qui n'acceptent ni minuscules ni
// diacritiques : « Zoé Benaïssa » → « ZOE BENAISSA ».
export function toUpperNoAccents(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[œŒ]/g, "OE")
    .replace(/[æÆ]/g, "AE")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

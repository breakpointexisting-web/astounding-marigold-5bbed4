import { ajouterJours, instantEnMaroc } from "@/lib/date-maroc";

/** Les fenêtres restent dans un mois ; la suivante commence après le dernier jour visible. */
export function shiftCalendarWindow(current: Date, span: number, direction: -1 | 1): Date {
  const year = current.getFullYear();
  const month = current.getMonth();
  const day = current.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  if (direction === 1) return new Date(year, month, day + Math.min(span, daysInMonth - day + 1));
  if (day > 1) return new Date(year, month, Math.max(1, day - span));
  const previousMonthDays = new Date(year, month, 0).getDate();
  return new Date(year, month, 1 - Math.min(span, previousMonthDays));
}

/** Déplace une fenêtre complète sans sauter ni répéter de jours aux changements de mois. */
export function shiftContinuousCalendarWindow(current: Date, span: number, direction: -1 | 1): Date {
  return new Date(current.getFullYear(), current.getMonth(), current.getDate() + span * direction, 12);
}

/** Bornes inclusives d'un jour civil marocain, y compris hors du mois donné. */
export function calendarDayBounds(year: number, month: number, day: number) {
  const normalized = new Date(Date.UTC(year, month, day));
  const civil = { annee: normalized.getUTCFullYear(), mois: normalized.getUTCMonth() + 1, jour: normalized.getUTCDate() };
  return { start: instantEnMaroc(civil), end: new Date(instantEnMaroc(ajouterJours(civil, 1)).getTime() - 1) };
}

/** Géométrie des barres pour laisser une piste distincte à chaque chevauchement. */
export function calendarRowGeometry(lanes: number, compact: boolean, touch = false) {
  const count = Math.max(1, lanes);
  // Les cartes confortables restent lisibles sans rendre les chevauchements
  // invisibles. Le mode tactile conserve une cible de 44 px minimum.
  const barHeight = touch ? 44 : compact ? 26 : 36;
  const gap = compact ? 5 : 8;
  const barsHeight = count * barHeight + (count - 1) * gap;
  const minHeight = touch ? 64 : compact ? 56 : 80;
  const height = Math.max(minHeight, 16 + barsHeight);
  return { height, barHeight, top: (lane: number) => (height - barsHeight) / 2 + lane * (barHeight + gap) };
}

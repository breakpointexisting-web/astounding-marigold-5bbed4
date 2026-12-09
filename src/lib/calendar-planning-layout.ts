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

/** Géométrie des barres pour laisser une piste distincte à chaque chevauchement. */
export function calendarRowGeometry(lanes: number, compact: boolean) {
  const count = Math.max(1, lanes);
  const barHeight = compact ? 23 : 29;
  const gap = compact ? 4 : 6;
  const barsHeight = count * barHeight + (count - 1) * gap;
  const height = Math.max(compact ? 48 : 68, 16 + barsHeight);
  return { height, barHeight, top: (lane: number) => (height - barsHeight) / 2 + lane * (barHeight + gap) };
}

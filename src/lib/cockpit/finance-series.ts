/** Totaux cumulés, sans modifier les valeurs journalières d'origine. */
export function cumulativeRevenue(values: readonly number[]): number[] {
  let sum = 0;
  return values.map(value => (sum += value));
}

/**
 * M-1 est complet sauf son dernier jour comparable, qui doit s'arrêter à la
 * même heure que M. Sans cet agrégat, on masque ce point plutôt que de
 * comparer une journée complète à une journée en cours.
 */
export function comparableRevenue(previousDays: readonly number[], currentDays: number, atDate?: number): number[] {
  if (!currentDays) return [];
  const series = cumulativeRevenue(previousDays.slice(0, currentDays));
  if (!series.length) return series;
  if (atDate != null) series[series.length - 1] = atDate;
  else if (previousDays.length >= currentDays) series.pop();
  return series;
}

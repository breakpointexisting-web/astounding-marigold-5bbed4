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

/** Differences preserve the partial last day of the comparable window. */
export function dailyFromCumulative(values: readonly number[]) {
  return values.map((value, i) => value - (values[i - 1] ?? 0));
}

export function dayShare(value: number, total: number) {
  return total > 0 && Number.isFinite(value / total) ? value / total : null;
}

export function periodHighlights(days: readonly number[]) {
  const peak = Math.max(0, ...days);
  return {
    peak,
    peakIndex: peak > 0 ? days.indexOf(peak) : -1,
    positiveDays: days.filter(value => value > 0).length,
  };
}

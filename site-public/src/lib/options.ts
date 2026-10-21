import { vehicleOptions, type VehicleOption } from "./content";

/**
 * Options tarifées — catalogue + calcul.
 * Les prix sont TTC/jour. Le sous-total des options est ajouté au total
 * sans TVA supplémentaire (les tarifs saisis incluent déjà la TVA 20 %).
 */

export interface OptionSelection {
  id: string;
  label: string;
  pricePerDayHT: number;
  days: number;
  totalHT: number;
}

/** Résout un id d'option vers son entrée catalogue (ou null). */
export function getOptionById(id: string): VehicleOption | null {
  return vehicleOptions.find((o) => o.id === id) ?? null;
}

/** Calcule le total TTC des options sélectionnées pour une durée donnée. */
export function computeOptionsTotal(
  optionsIds: string[],
  days: number,
): number {
  let totalHT = 0;
  for (const id of optionsIds) {
    const opt = getOptionById(id);
    if (opt) totalHT += opt.pricePerDayHT * days;
  }
  return totalHT;
}

/** Retourne la liste détaillée des options sélectionnées (pour affichage + JSON). */
export function describeOptions(
  optionsIds: string[],
  days: number,
): OptionSelection[] {
  return optionsIds
    .map((id) => {
      const opt = getOptionById(id);
      if (!opt) return null;
      return {
        id: opt.id,
        label: opt.label,
        pricePerDayHT: opt.pricePerDayHT,
        days,
        totalHT: opt.pricePerDayHT * days,
      };
    })
    .filter(Boolean) as OptionSelection[];
}

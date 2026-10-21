/**
 * Prix de location — les tarifs saisis sont TTC (TVA 20 % déjà incluse).
 *
 * Règle unique : Total = tarif journalier du palier × nombre de jours.
 * Aucune TVA n'est ajoutée. Les colonnes historiques `dailyPriceHT` /
 * `subtotalHT` conservent leur nom (schéma) mais stockent des montants TTC.
 *
 * `computeTVA` (factures / dépenses saisies en HT) n'est pas utilisé ici.
 */

export const PRICES_INCLUDE_TAX = true;
export const INCLUDED_TVA_RATE = 0.2;

export type VehicleRateSource = {
  priceDay?: number | null;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
  category?: {
    basePriceDay: number;
    price3to6Days?: number | null;
    price7plusDays?: number | null;
  } | null;
};

export type DurationRates = {
  basePriceDay: number;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
};

/** Tarif véhicule prioritaire, sinon tarif de catégorie. */
export function effectiveVehicleRates(vehicle: VehicleRateSource): DurationRates {
  const cat = vehicle.category;
  return {
    basePriceDay: vehicle.priceDay ?? cat?.basePriceDay ?? 0,
    price3to6Days: vehicle.price3to6Days ?? cat?.price3to6Days ?? null,
    price7plusDays: vehicle.price7plusDays ?? cat?.price7plusDays ?? null,
  };
}

/**
 * Palier dégressif : le tarif du palier s'applique à TOUS les jours.
 * 1–2 j : basePriceDay ; 3–6 j : price3to6Days ; 7 j et + : price7plusDays.
 */
export function dailyRateForDuration(rates: DurationRates, days: number): number {
  const d = Math.max(1, Math.trunc(Number(days)) || 1);
  if (d >= 7 && rates.price7plusDays != null) return rates.price7plusDays;
  if (d >= 3 && rates.price3to6Days != null) return rates.price3to6Days;
  return rates.basePriceDay;
}

/**
 * Calcul unique du total de location.
 * Ignore tout montant envoyé par le client : seuls dailyRate et days comptent.
 */
export function computeBookingPrice(
  dailyRate: number,
  days: number,
): { dailyRate: number; days: number; total: number } {
  const safeDays = Math.max(1, Math.trunc(Number(days)) || 1);
  const rate = Math.max(0, Math.round(Number(dailyRate) || 0));
  return { dailyRate: rate, days: safeDays, total: rate * safeDays };
}

/** Caution : 2 jours au tarif journalier du palier (inchangé). */
export function suggestedDeposit(dailyRate: number): number {
  return Math.round(Math.max(0, Number(dailyRate) || 0) * 2);
}

/**
 * Champs persistés sur Reservation. tvaRate/tvaAmount à 0 : les prix sont TTC,
 * une facture générée depuis la réservation ne doit pas rajouter 20 %.
 */
export function reservationPriceFields(
  dailyRate: number,
  days: number,
  optionsTotal = 0,
) {
  const quote = computeBookingPrice(dailyRate, days);
  const options = Math.max(0, Math.round(Number(optionsTotal) || 0));
  const total = quote.total + options;
  return {
    dailyPriceHT: quote.dailyRate,
    days: quote.days,
    subtotalHT: total,
    tvaRate: 0,
    tvaAmount: 0,
    totalTTC: total,
    depositAmount: suggestedDeposit(quote.dailyRate),
    rentalTotal: quote.total,
    optionsTotal: options,
  };
}

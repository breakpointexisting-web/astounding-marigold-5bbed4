export const STATUT_VEHICULE_IMMOBILISE = "out_of_service";
export const STATUTS_RESERVATION_A_SURVEILLER = ["pending", "confirmed", "active"] as const;

export type Periode = {
  debut: Date | string;
  fin?: Date | string | null;
};

function dateValide(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Chevauchement inclusif. Une fin absente signifie que l'immobilisation est
 * ouverte, donc sans limite supérieure.
 */
export function periodesSeChevauchent(a: Periode, b: Periode): boolean {
  const debutA = dateValide(a.debut);
  const debutB = dateValide(b.debut);
  const finA = a.fin ? dateValide(a.fin) : null;
  const finB = b.fin ? dateValide(b.fin) : null;
  if (!debutA || !debutB || (a.fin && !finA) || (b.fin && !finB)) return false;
  return (!finA || debutB <= finA) && (!finB || debutA <= finB);
}

/**
 * Période affichée et bloquée : la fin réelle prime, sinon la fin prévue.
 * Sans aucune fin, le blocage est ouvert. Le statut du véhicule, lui, ne
 * redevient disponible qu'après une libération explicite.
 */
export function finEffectiveImmobilisation(input: {
  immobilisationFinPrevue?: Date | string | null;
  immobilisationFinReelle?: Date | string | null;
}): Date | string | null {
  return input.immobilisationFinReelle ?? input.immobilisationFinPrevue ?? null;
}

/** Valide uniquement un montant soumis ou un passage explicite à « partiel ». */
export function paymentAmountError(status: string, amount: unknown, total: number): string | null {
  const isDecimalString = typeof amount === "string" && /^\d+$/.test(amount.trim());
  const value = typeof amount === "number" || isDecimalString ? Number(amount) : NaN;
  if (!Number.isSafeInteger(value) || value < 0) return "Indiquez un montant encaissé valide en MAD.";
  if (status === "partial" && (value <= 0 || value >= total)) return "Le montant partiel doit être supérieur à zéro et inférieur au total.";
  if (status === "paid" && value < total) return "Le montant encaissé doit couvrir le total pour marquer la réservation payée.";
  return null;
}

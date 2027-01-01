/** Le statut déclaré fait foi ; la période est celle de création du dossier. */
export function reservationRevenue(reservation: { paymentStatus: string; totalTTC: number; paidAmount: number }): number {
  if (reservation.paymentStatus === "paid") return reservation.totalTTC;
  if (reservation.paymentStatus === "partial") return reservation.paidAmount;
  return 0;
}

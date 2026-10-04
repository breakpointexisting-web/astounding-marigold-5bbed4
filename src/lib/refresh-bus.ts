"use client";

/**
 * Bus de rafraîchissement des compteurs.
 *
 * Problème corrigé : la cloche et le tableau de bord ne se rafraîchissaient
 * qu'au montage (ou toutes les 60 s pour la cloche). Après une action —
 * confirmer une réservation, terminer une maintenance, enregistrer un retour,
 * encaisser une facture — les compteurs « à traiter » restaient figés tant
 * qu'on ne rechargeait pas la page.
 *
 * Chaque vue émet `emitCountersRefresh()` après une mutation RÉUSSIE ; les
 * composants qui affichent des compteurs (cloche, tableau de bord) s'abonnent
 * via `onCountersRefresh()` et relisent immédiatement leurs données.
 * Aucune dépendance : un simple CustomEvent sur `window`.
 */

export const COUNTERS_REFRESH_EVENT = "arc:counters-refresh";

/** À appeler après chaque mutation réussie (statut, paiement, retour…). */
export function emitCountersRefresh(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(COUNTERS_REFRESH_EVENT));
}

/** Abonne un composant ; renvoie la fonction de désabonnement (cleanup). */
export function onCountersRefresh(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(COUNTERS_REFRESH_EVENT, listener);
  return () => window.removeEventListener(COUNTERS_REFRESH_EVENT, listener);
}

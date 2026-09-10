/**
 * Notifie le site public (Next.js ISR) qu'une donnée partagée a changé
 * (véhicule, catégorie, paramètres agence) afin qu'il se rafraîchisse
 * immédiatement au lieu d'attendre la revalidation périodique (60 s).
 *
 * Best-effort : n'échoue jamais, ne bloque jamais la réponse de l'API.
 * Requiert SITE_PUBLIC_URL et REVALIDATE_SECRET (identique côté site).
 */
export function notifySitePublic(reason: string): void {
  const base = process.env.SITE_PUBLIC_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!base || !secret) return;
  const url = `${base.replace(/\/$/, "")}/api/revalidate?secret=${encodeURIComponent(secret)}`;
  fetch(url, {
    method: "POST",
    headers: { "x-revalidate-reason": reason },
    signal: AbortSignal.timeout(4000),
  }).catch(() => {
    /* silencieux : le site se resynchronise de lui-même sous 60 s */
  });
}

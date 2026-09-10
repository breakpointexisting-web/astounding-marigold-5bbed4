/**
 * Notifie le site public (Next.js ISR) qu'une donnée partagée a changé
 * (véhicule, catégorie, paramètres agence) afin qu'il se rafraîchisse
 * immédiatement au lieu d'attendre la revalidation périodique (60 s).
 *
 * Best-effort : n'échoue jamais, ne bloque jamais la réponse de l'API.
 * Requiert SITE_PUBLIC_URL et REVALIDATE_SECRET (identique côté site).
 */
let warned = false;

export function notifySitePublic(reason: string): void {
  const base = process.env.SITE_PUBLIC_URL;
  const secret = process.env.REVALIDATE_SECRET;

  if (!base || !secret) {
    // Auparavant totalement silencieux : impossible de savoir que la synchro
    // temps réel était inactive. On avertit une seule fois par instance.
    if (!warned) {
      warned = true;
      console.warn(
        "[site-revalidate] Synchronisation du site public DÉSACTIVÉE : " +
          "renseignez SITE_PUBLIC_URL et REVALIDATE_SECRET dans les variables " +
          "d'environnement (Vercel). Le site se rafraîchira sinon toutes les 60 s."
      );
    }
    return;
  }
  const url = `${base.replace(/\/$/, "")}/api/revalidate?secret=${encodeURIComponent(secret)}`;
  fetch(url, {
    method: "POST",
    headers: { "x-revalidate-reason": reason },
    signal: AbortSignal.timeout(4000),
  }).catch((e) => {
    // Non bloquant : le site se resynchronise de lui-même sous 60 s.
    console.warn(`[site-revalidate] appel ignoré (${reason}) : ${e?.message || e}`);
  });
}

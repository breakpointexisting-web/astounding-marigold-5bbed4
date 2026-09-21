/**
 * Synchronisation app de gestion → site public.
 *
 * Chaque mutation (véhicule, photo, catégorie, paramètres) notifie le site
 * public pour qu'il purge immédiatement ses caches. Le site relit ensuite
 * les données DIRECTEMENT en base (mêmes tables Supabase).
 *
 * Configuration (variables d'environnement de l'app de gestion) :
 *  - SITE_PUBLIC_URL  : URL du site public. Plusieurs URL acceptées,
 *                       séparées par des virgules (ex. preview + production).
 *  - REVALIDATE_SECRET: secret partagé défini aussi côté site.
 *
 * Sans ces variables, la synchronisation immédiate est désactivée (avertissement
 * une seule fois) : les pages du site restent alors rafraîchies en continu car
 * elles relisent la base à chaque requête (rendu dynamique).
 */

const TIMEOUT_MS = 6000;
const RETRIES = 2;

export interface SiteSyncTarget {
  label: string;
  base: string;
  secret: string;
}

/** Liste les cibles configurées (0..n). Exporté pour le diagnostic /api/site-public/sync. */
export function siteSyncTargets(): SiteSyncTarget[] {
  const raw = (process.env.SITE_PUBLIC_URL || "").trim();
  if (!raw) return [];
  const secret = (process.env.REVALIDATE_SECRET || "").trim();
  if (!secret) return [];
  const seen = new Set<string>();
  const targets: SiteSyncTarget[] = [];
  for (const part of raw.split(",")) {
    const base = part.trim().replace(/\/+$/, "");
    if (!base || seen.has(base)) continue;
    seen.add(base);
    targets.push({ label: base.replace(/^https?:\/\//, ""), base, secret });
  }
  return targets;
}

let warned = false;

function warnOnce(): void {
  if (warned) return;
  warned = true;
  console.warn(
    "[site-revalidate] Synchronisation immédiate DÉSACTIVÉE : renseignez " +
      "SITE_PUBLIC_URL et REVALIDATE_SECRET dans les variables d'environnement. " +
      "Le site public relit la base en continu (rendu dynamique), la synchronisation " +
      "n'accélère que la purge des caches CDN.",
  );
}

/** Notifie toutes les cibles configurées (best-effort, n'échoue jamais). */
export function notifySitePublic(reason: string): void {
  const targets = siteSyncTargets();
  if (targets.length === 0) {
    warnOnce();
    return;
  }
  for (const t of targets) {
    void revalidateTarget(t, reason).then((ok) => {
      if (!ok) {
        console.warn(
          `[site-revalidate] purge non confirmée pour ${t.label} (${reason}) — le site reste à jour car il relit la base en continu.`,
        );
      }
    });
  }
}

/** Appelle /api/revalidate d'une cible, avec réessais. Retourne true si confirmé. */
export async function revalidateTarget(
  target: SiteSyncTarget,
  reason = "manual",
): Promise<boolean> {
  const url = `${target.base}/api/revalidate?secret=${encodeURIComponent(target.secret)}`;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "x-revalidate-reason": reason },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Aucun cache : on veut un aller-retour réel vers le site.
        cache: "no-store",
      });
      if (res.ok) return true;
      console.warn(
        `[site-revalidate] ${target.label} a répondu ${res.status} (${reason})`,
      );
    } catch (e) {
      console.warn(
        `[site-revalidate] appel ${target.label} ignoré (${reason}) : ${(e as Error)?.message || e}`,
      );
    }
    if (attempt < RETRIES) await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/**
 * Purge manuelle avec rapport détaillé (bouton « Synchroniser le site »).
 * Retourne l'état de chaque cible pour affichage dans l'UI.
 */
export async function syncSitePublic(
  reason = "manual",
): Promise<{ configured: boolean; results: { target: string; ok: boolean }[] }> {
  const targets = siteSyncTargets();
  if (targets.length === 0) return { configured: false, results: [] };
  const results = await Promise.all(
    targets.map(async (t) => ({
      target: t.label,
      ok: await revalidateTarget(t, reason),
    })),
  );
  return { configured: true, results };
}

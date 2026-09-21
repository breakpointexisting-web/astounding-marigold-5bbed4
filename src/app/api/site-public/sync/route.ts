import { NextResponse } from "next/server";
import { syncSitePublic, siteSyncTargets } from "@/lib/site-revalidate";
import { logAction } from "@/lib/audit";

/**
 * POST /api/site-public/sync — Diagnostic + purge manuelle du site public.
 * Utilisé par le bouton « Synchroniser » de la vue Flotte : vérifie que la
 * liaison app ↔ site est opérationnelle et renvoie l'état de chaque cible.
 * GET — état de la configuration uniquement (sans appel réseau).
 */
export async function GET() {
  const targets = siteSyncTargets();
  return NextResponse.json({
    configured: targets.length > 0,
    targets: targets.map((t) => t.label),
  });
}

export async function POST() {
  const result = await syncSitePublic("manual-sync");
  await logAction({
    action: "status_change",
    entity: "settings",
    details: result.configured
      ? `Synchronisation manuelle du site public : ${result.results.filter((r) => r.ok).length}/${result.results.length} cible(s) OK`
      : "Synchronisation site public testée (non configurée)",
  });
  return NextResponse.json(result);
}

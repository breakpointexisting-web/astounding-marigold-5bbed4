"use client";

/* ============================================================
   VUE DÉMO — /cockpit
   ------------------------------------------------------------
   Composant Client dédié à la lecture du paramètre d'URL `state`.
   `useSearchParams()` impose une frontière <Suspense> lors du
   prérendu statique (Next.js 16) : c'est la page serveur
   `src/app/cockpit/page.tsx` qui la fournit, autour de ce composant.

   La période financière (`?period=month|previous|week`) vient de
   `useDashboardUrl` : changer de période compare les mêmes données
   fictives au même instant figé (`demoNow`), sans réécrire l'écran
   sous les yeux de l'utilisateur.
   ============================================================ */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CockpitApp } from "@/components/cockpit/cockpit-app";
import { buildDemoSnapshot, demoNow } from "@/lib/cockpit/dashboard-demo";
import { useDashboardUrl } from "@/lib/cockpit/dashboard-url";
import { Toaster } from "@/components/ui/sonner";

function retryDemo() {
  const url = new URL(window.location.href);
  if (url.searchParams.get("state") !== "error") return;
  url.searchParams.delete("state", "error");
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("dashboard-url-change"));
}

export function CockpitDemoView() {
  const raw = useSearchParams().get("state") ?? "";
  const { period } = useDashboardUrl();
  // Le snapshot est figé au montage (`demoNow`) : la démo ne doit pas se
  // réécrire sous les yeux de l'utilisateur pendant qu'il lit un écart
  // de retard — seule la période demandée en change la fenêtre.
  const [now] = React.useState(demoNow);
  const snapshot = React.useMemo(() => buildDemoSnapshot({
    empty: raw === "empty",
    extreme: raw === "extreme",
    partial: raw === "partial",
  }, period, now), [raw, period, now]);

  return (
    <>
      {raw === "loading" && <span hidden data-demo-state="loading" />}
      <CockpitApp snapshot={snapshot} loading={raw === "loading"} error={raw === "error"} onRetry={retryDemo} />
      <Toaster />
    </>
  );
}

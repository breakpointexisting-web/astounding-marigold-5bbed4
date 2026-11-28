"use client";

/* ============================================================
   VUE DÉMO — /cockpit
   ------------------------------------------------------------
   Composant Client dédié à la lecture du paramètre d'URL `state`.
   `useSearchParams()` impose une frontière <Suspense> lors du
   prérendu statique (Next.js 16) : c'est la page serveur
   `src/app/cockpit/page.tsx` qui la fournit, autour de ce composant.
   ============================================================ */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CockpitApp } from "@/components/cockpit/cockpit-app";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import { Toaster } from "@/components/ui/sonner";
import type { DashboardSnapshot, DemoFlags } from "@/lib/cockpit/dashboard-types";

export function CockpitDemoView() {
  const params = useSearchParams();
  const raw = params.get("state") ?? "";
  const flags: DemoFlags = {
    loading: raw === "loading",
    error: raw === "error",
    empty: raw === "empty",
    extreme: raw === "extreme",
  };

  // Le snapshot est figé au montage : la démo ne doit pas se réécrire
  // sous les yeux de l'utilisateur pendant qu'il lit un écart de retard.
  const snapshot: DashboardSnapshot = React.useMemo(() => buildDemoSnapshot(flags), [raw]);

  return (
    <>
      <CockpitApp
        snapshot={snapshot}
        loading={flags.loading}
        error={flags.error}
        onRetry={() => window.location.reload()}
      />
      <Toaster />
    </>
  );
}

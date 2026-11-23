"use client";

/* ============================================================
   /cockpit — APERÇU DE LA NOUVELLE DIRECTION
   ------------------------------------------------------------
   Page publique (hors session), alimentée par un jeu de données
   fictives réalistes. Paramètre d'URL `state` pour inspecter les
   états obligatoires :
     ?state=loading · error · empty · extreme
   Sans paramètre : l'écran nominal.
   ============================================================ */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { CockpitApp } from "@/components/cockpit/cockpit-app";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { DashboardSnapshot, DemoFlags } from "@/lib/cockpit/dashboard-types";

const STATES = new Set(["loading", "error", "empty", "extreme"]);

export default function CockpitPage() {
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
    <CockpitApp
      snapshot={snapshot}
      loading={flags.loading}
      error={flags.error}
      onRetry={() => window.location.reload()}
    />
  );
}

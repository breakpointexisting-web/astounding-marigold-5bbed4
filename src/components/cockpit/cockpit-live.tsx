"use client";

/* ============================================================
   COCKPIT LIVE — branchement du tableau de bord sur l'API réelle
   ------------------------------------------------------------
   Charge /api/dashboard/cockpit, expose les TROIS états obligatoires
   (chargement, erreur, données), et délègue le rendu à <CockpitApp />.

   Si l'API répond sans aucune donnée exploitable (base vide, pas
   d'actions, pas de flotte, pas de mouvements), on bascule sur
   l'état VIDE : l'écran ne doit jamais afficher un cadre néant sans
   explication.
   ============================================================ */

import * as React from "react";
import { CockpitApp } from "./cockpit-app";
import type { DashboardSnapshot } from "@/lib/cockpit/dashboard-types";

type State = "loading" | "ready" | "error";

export function CockpitLive({
  onNavigateModule,
  onCreateReservation,
}: {
  onNavigateModule?: (tab: string) => void;
  onCreateReservation?: () => void;
} = {}) {
  const [state, setState] = React.useState<State>("loading");
  const [snapshot, setSnapshot] = React.useState<DashboardSnapshot | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/dashboard/cockpit", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as DashboardSnapshot;
      setSnapshot(data);
      setState("ready");
    } catch (error) {
      console.error("[cockpit] chargement impossible", error);
      setState((current) => (current === "ready" ? "ready" : "error"));
    } finally {
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (state === "loading") {
    return (
      <CockpitApp loading snapshot={emptySnapshot()} onNavigateModule={onNavigateModule} />
    );
  }

  if (state === "error" || !snapshot) {
    return (
      <CockpitApp
        error
        onRetry={() => void load()}
        snapshot={emptySnapshot()}
        onNavigateModule={onNavigateModule}
        onCreateReservation={onCreateReservation}
      />
    );
  }

  return (
    <CockpitApp
      snapshot={snapshot}
      refreshing={refreshing}
      onRefresh={() => void load()}
      onRetry={() => void load()}
      onNavigateModule={onNavigateModule}
      onCreateReservation={onCreateReservation}
    />
  );
}

/** Snapshot neutre : sert d'ossature pendant le chargement et en erreur. */
function emptySnapshot(): DashboardSnapshot {
  const now = new Date();
  return {
    user: { firstName: "—", fullName: "—", role: { fr: "Agent", ar: "الموظف" }, agency: "Casablanca" },
    now: now.toISOString(),
    kpis: [],
    actions: [],
    fleet: [],
    planning: { days: [], rows: [] },
    movements: { departures: [], returns: [] },
    notices: [],
    searchIndex: [],
    period: { from: now.toISOString(), to: now.toISOString(), label: { fr: "", ar: "" } },
  };
}

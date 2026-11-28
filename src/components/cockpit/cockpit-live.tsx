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
import { CockpitApp, type CockpitTab } from "./cockpit-app";
import type { DashboardSnapshot, SearchIndexEntry } from "@/lib/cockpit/dashboard-types";

type State = "loading" | "ready" | "error";

export function CockpitLive({
  onNavigateModule,
  onCreateReservation,
  /* Phase 4, étape 13 — migration de coque : ces props sont relayées
     telles quelles à <CockpitApp /> dans les trois états (chargement,
     erreur, données), pour que la coque reste la même pendant le
     chargement. */
  activeTab,
  children,
  onSearchSelect,
  visibleTabs,
  /* Restauration (audit pertes §4.2) — relayées telles quelles à
     <CockpitApp /> dans les trois états (chargement, erreur, données). */
  onSignOut,
  userMenu,
  footerExtra,
  footer,
}: {
  onNavigateModule?: (tab: string) => void;
  onCreateReservation?: () => void;
  /** Onglet piloté par l'app (page.tsx). */
  activeTab?: CockpitTab;
  /** Contenu des onglets autres que le tableau de bord (vues de l'app). */
  children?: React.ReactNode;
  /** Branchement réel de la palette ⌘K. */
  onSearchSelect?: (entry: SearchIndexEntry) => void;
  /** Onglets visibles dans la navigation (filtrage par rôle). */
  visibleTabs?: string[];
  /** Branchement réel : déconnexion de l'app. */
  onSignOut?: () => void;
  /** Menu profil réel de l'app. */
  userMenu?: React.ReactNode;
  /** Contenu additionnel en pied de sidebar. */
  footerExtra?: React.ReactNode;
  /** Pied de page sous `main` (desktop seul). */
  footer?: React.ReactNode;
} = {}) {
  const [state, setState] = React.useState<State>("loading");
  const [snapshot, setSnapshot] = React.useState<DashboardSnapshot | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const fetchSnapshot = React.useCallback(async () => {
    const response = await fetch("/api/dashboard/cockpit", {
      credentials: "include",
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as DashboardSnapshot;
  }, []);

  const load = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const data = await fetchSnapshot();
      setSnapshot(data);
      setState("ready");
    } catch (error) {
      console.error("[cockpit] chargement impossible", error);
      setState((current) => (current === "ready" ? "ready" : "error"));
    } finally {
      setRefreshing(false);
    }
  }, [fetchSnapshot]);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchSnapshot();
        if (!cancelled) {
          setSnapshot(data);
          setState("ready");
        }
      } catch (error) {
        console.error("[cockpit] chargement impossible", error);
        if (!cancelled) {
          setState((current) => (current === "ready" ? "ready" : "error"));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchSnapshot]);

  if (state === "loading") {
    return (
      <CockpitApp
        loading
        snapshot={emptySnapshot()}
        onNavigateModule={onNavigateModule}
        activeTab={activeTab}
        onSearchSelect={onSearchSelect}
        visibleTabs={visibleTabs}
        onSignOut={onSignOut}
        userMenu={userMenu}
        footerExtra={footerExtra}
        footer={footer}
      >
        {children}
      </CockpitApp>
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
        activeTab={activeTab}
        onSearchSelect={onSearchSelect}
        visibleTabs={visibleTabs}
        onSignOut={onSignOut}
        userMenu={userMenu}
        footerExtra={footerExtra}
        footer={footer}
      >
        {children}
      </CockpitApp>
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
      activeTab={activeTab}
      onSearchSelect={onSearchSelect}
      visibleTabs={visibleTabs}
      onSignOut={onSignOut}
      userMenu={userMenu}
      footerExtra={footerExtra}
      footer={footer}
    >
      {children}
    </CockpitApp>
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

"use client";

import * as React from "react";
import { CockpitApp } from "./cockpit-app";
import { useDashboardUrl } from "@/lib/cockpit/dashboard-url";
import type { DashboardPeriodKey, DashboardSnapshot } from "@/lib/cockpit/dashboard-types";

type LiveProps = Pick<React.ComponentProps<typeof CockpitApp>,
  | "onNavigateModule" | "onCreateReservation" | "onReserveVehicle" | "activeTab" | "children"
  | "onSearchSelect" | "onSignOut" | "userMenu" | "workspaceAgency" | "footerExtra" | "footer" | "mobileNavigation"
> & {
  visibleTabs: readonly string[];
  onAccessDenied: (status: 401 | 403) => void;
};

type Result = {
  period: DashboardPeriodKey;
  snapshot: DashboardSnapshot | null;
  pending: boolean;
  failed: boolean;
};

export function CockpitLive({ onAccessDenied, ...shell }: LiveProps) {
  const { period } = useDashboardUrl();
  const [result, setResult] = React.useState<Result | null>(null);
  const [placeholder] = React.useState(emptySnapshot);
  const request = React.useRef<AbortController | null>(null);
  const denied = React.useRef(false);

  const denyAccess = React.useCallback((status: 401 | 403) => {
    if (denied.current || request.current?.signal.aborted) return;
    denied.current = true;
    request.current?.abort();
    setResult(null);
    // L’hôte démonte toute la session : profil, palette, panneaux et vues métier.
    onAccessDenied(status);
  }, [onAccessDenied]);

  const load = React.useCallback(async () => {
    if (denied.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    // Une microtâche avant la première mise à jour d'état : `load` est aussi
    // appelée depuis le corps de l'effet de montage, où un `setState`
    // synchrone déclencherait des rendus en cascade
    // (react-hooks/set-state-in-effect).
    await Promise.resolve();
    if (signal.aborted) return;
    setResult(last => last?.period === period
      ? { ...last, pending: true }
      : { period, snapshot: null, pending: true, failed: false });

    // Une panne réseau peut conserver la dernière lecture. Un refus, une
    // réponse incohérente ou une autre erreur client ne le peuvent pas.
    let transient = true;
    try {
      const response = await fetch(`/api/dashboard/cockpit?period=${period}`, {
        signal, credentials: "include", cache: "no-store",
      });
      if (signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        denyAccess(response.status);
        return;
      }
      transient = response.status === 408 || response.status === 429 || response.status >= 500;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const snapshot: DashboardSnapshot = await response.json();
      if (signal.aborted) return;
      if (snapshot.period.key !== period || snapshot.source !== "live" || !Number.isFinite(Date.parse(snapshot.now))) {
        throw new Error("Instantané incompatible");
      }
      setResult({ period, snapshot, pending: false, failed: false });
    } catch {
      if (signal.aborted) return;
      setResult(last => ({ period, pending: false, failed: true,
        snapshot: transient && last?.period === period ? last.snapshot : null }));
    }
  }, [period, denyAccess]);

  React.useLayoutEffect(() => {
    // Le chargement part après le premier rendu de la coque (squelettes
    // visibles immédiatement) et hors du corps de l'effet : un `setState`
    // synchrone y déclencherait des rendus en cascade.
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
  }, [load]);

  // Ne pas attendre l’effet pour cacher les données de la période quittée.
  const current = result?.period === period ? result : null;
  const snapshot = current?.snapshot;
  return (
    <CockpitApp
      {...shell}
      snapshot={snapshot ?? placeholder}
      loading={!snapshot && (!current || current.pending)}
      error={!snapshot && current?.failed && !current.pending}
      refreshing={Boolean(snapshot && current?.pending)}
      staleAt={current?.failed ? snapshot?.now : undefined}
      onAccessDenied={denyAccess}
      onRetry={load}
      onRefresh={load}
    />
  );
}

function emptySnapshot(): DashboardSnapshot {
  const now = new Date().toISOString();
  return {
    source: "live", user: { firstName: "", fullName: "", role: { fr: "", ar: "" }, agency: "" }, now,
    kpis: [], actions: [], fleet: [], planning: { days: [], rows: [] },
    movements: { departures: [], returns: [] }, notices: [], searchIndex: [],
    period: { from: now, to: now, label: { fr: "", ar: "" } },
  };
}

"use client";
import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

type Movement = "departures" | "returns";

export function DispatchHero({snapshot, lang, onNew, onRefresh, pending, stale, loading, error, showMovements, onMovement, attention}: {
  snapshot: DashboardSnapshot; lang: Locale; onNew?: () => void; onRefresh?: () => void; pending?: boolean; stale?: boolean;
  loading?: boolean; error?: boolean; showMovements?: boolean; onMovement?: (movement: Movement) => void;
  attention?: ReactNode;
}) {
  const now = new Date(snapshot.now), fr = lang === "fr";
  return <header className="command-hero">
    <div className="command-scene">
    <div className="command-panorama" aria-hidden="true" />
    <div className="command-vehicle" aria-hidden="true"><span dir="ltr">HYUNDAI <b>/</b> TUCSON</span></div>
    <div className="command-main">
    <div className="command-greeting"><p className="command-eyebrow"><span aria-hidden="true" />{snapshot.user.agency} · {todayLabel(now, lang)}</p><h1>{fr ? "Centre de pilotage" : "مركز القيادة"}</h1><p className="command-welcome">{greetingFirst(snapshot.user.firstName, now, lang)}</p></div>
    <div className="command-controls">
    {showMovements && <div className="hero-movements" role="group" aria-label={fr ? "Mouvements du jour" : "حركات اليوم"}>
      {(["departures", "returns"] as const).map((movement) => {
        const count = loading || error ? null : snapshot.todayCounts?.[movement];
        const label = movement === "departures" ? (fr ? "Départs" : "المغادرات") : (fr ? "Retours" : "الإرجاعات");
        const Icon = movement === "departures" ? ArrowUpRight : ArrowDownLeft;
        return <button key={movement} type="button" className="hero-movement" data-has-movements={count != null && count > 0 || undefined} disabled={loading || error || !onMovement}
          aria-label={`${label} · ${fr ? "aujourd’hui" : "اليوم"} : ${count == null ? (fr ? "indisponible" : "غير متاح") : formatCount(count)}`}
          aria-controls={onMovement && !loading && !error ? "ck-activity" : undefined}
          onClick={() => onMovement?.(movement)}>
          <span className="hero-movement-icon" data-movement={movement}><Icon size={16} aria-hidden="true" /></span>
          <span className="hero-movement-copy"><span>{label}</span><small>{fr ? "Aujourd’hui" : "اليوم"}</small></span>
          <strong dir="ltr">{count == null ? "—" : formatCount(count)}</strong>
        </button>;
      })}
    </div>}
    {stale && <small>{fr ? "Données à actualiser" : "يجب تحديث البيانات"}</small>}
    {onNew && <button type="button" className="hero-create" onClick={onNew}><Plus size={18} aria-hidden="true"/>{fr ? "Nouvelle réservation" : "حجز جديد"}</button>}
    {onRefresh && <button type="button" className="hero-refresh" disabled={pending} onClick={onRefresh} aria-label={pending ? (fr ? "Actualisation en cours" : "جارٍ التحديث") : (fr ? "Actualiser" : "تحديث")}><RefreshCw size={16} className={pending ? "hero-refreshing" : undefined} aria-hidden="true" /></button>}
    <span className="sr-only" role="status">{pending ? (fr ? "Actualisation en cours" : "جارٍ التحديث") : ""}</span></div>
    </div>
    {attention}
    </div>
  </header>;
}

"use client";
import Image from "next/image";
import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import { cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

type Movement = "departures" | "returns";

export function DispatchHero({snapshot, lang, onNew, onRefresh, pending, stale, loading, error, showMovements, onMovement, attention}: {
  snapshot: DashboardSnapshot; lang: Locale; onNew?: () => void; onRefresh?: () => void; pending?: boolean; stale?: boolean;
  loading?: boolean; error?: boolean; showMovements?: boolean; onMovement?: (movement: Movement) => void;
  attention?: ReactNode;
}) {
  const now = new Date(snapshot.now), fr = lang === "fr";
  return <header className="command-hero">
    <div className="shift-heading">
      <div className="shift-console">
        <div className="shift-intro">
          <p className="shift-context"><bdi>{snapshot.user.agency}</bdi><span aria-hidden="true">·</span><time dateTime={cleJour(jourCivilMaroc(now))}>{todayLabel(now, lang)}</time></p>
          <h1>{fr ? "Centre de pilotage" : "مركز القيادة"}</h1>
          <p className="shift-greeting"><bdi>{greetingFirst(snapshot.user.firstName, now, lang)}</bdi></p>
        </div>
        <div className="shift-controls">
          {(onNew || onRefresh) && <div className="shift-primary-actions">
            {onNew && <button type="button" className="shift-create" onClick={onNew}><Plus size={18} aria-hidden="true"/>{fr ? "Nouvelle réservation" : "حجز جديد"}</button>}
            {onRefresh && <button type="button" className="shift-refresh" disabled={pending} onClick={onRefresh} aria-label={pending ? (fr ? "Actualisation en cours" : "جارٍ التحديث") : (fr ? "Actualiser" : "تحديث")}><RefreshCw size={16} className={pending ? "shift-refreshing" : undefined} aria-hidden="true" /></button>}
          </div>}
          {showMovements && <div className="shift-movements" role="group" aria-label={fr ? "Mouvements du jour" : "حركات اليوم"}>
            {(["departures", "returns"] as const).map((movement) => {
              const count = loading || error ? null : snapshot.todayCounts?.[movement];
              const label = movement === "departures" ? (fr ? "Départs" : "المغادرات") : (fr ? "Retours" : "الإرجاعات");
              const Icon = movement === "departures" ? ArrowUpRight : ArrowDownLeft;
              return <button key={movement} type="button" className="shift-movement" data-has-movements={count != null && count > 0 || undefined} disabled={loading || error || !onMovement}
                aria-label={`${label} · ${fr ? "aujourd’hui" : "اليوم"} : ${count == null ? (fr ? "indisponible" : "غير متاح") : formatCount(count)}`}
                aria-controls={onMovement && !loading && !error ? "ck-activity" : undefined}
                onClick={() => onMovement?.(movement)}>
                <span className="shift-movement-icon" data-movement={movement}><Icon size={16} aria-hidden="true" /></span>
                {label}
                <strong dir="ltr">{count == null ? "—" : formatCount(count)}</strong>
              </button>;
            })}
          </div>}
          {stale && <small>{fr ? "Données à actualiser" : "يجب تحديث البيانات"}</small>}
          <span className="sr-only" role="status">{pending ? (fr ? "Actualisation en cours" : "جارٍ التحديث") : ""}</span>
        </div>
      </div>
      <div className="shift-vehicle" aria-hidden="true">
        <div className="shift-vehicle-stage">
          <Image src="/studio/tucson-atlas.webp" loading="eager" unoptimized alt="" width={856} height={385} />
        </div>
      </div>
    </div>
    {attention}
  </header>;
}

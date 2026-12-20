"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import { cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

type Movement = "departures" | "returns";

// CSS selects the first photo before hydration. Keep it behind the alternate
// exposure so rapid toggles can reverse the same opacity transition.
function StudioPhoto() {
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = stage.current;
    if (!node) return;
    const root = document.documentElement;
    const night = () => root.matches(".midnight, .dark");
    const initial = night();
    node.dataset.base = initial ? "night" : "day";
    let disposed = false;
    let incoming: HTMLImageElement | undefined;
    const update = () => {
      const alternate = night() !== initial;
      node.toggleAttribute("data-alternate", alternate);
      if (!alternate || incoming) return;
      const file = "/cockpit/hero/automotive-" + (initial ? "daylight" : "night");
      incoming = new Image();
      incoming.srcset = file + ".webp 1x, " + file + "@2x.webp 2x";
      incoming.decode().then(() => {
        if (!disposed) node.setAttribute("data-ready", "");
      }).catch(() => {
        // Retain the first photograph on a failed request.
      });
    };
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => {
      disposed = true;
      observer.disconnect();
      node.removeAttribute("data-ready");
      node.removeAttribute("data-alternate");
      node.removeAttribute("data-base");
    };
  }, []);
  return <div ref={stage} className="shift-vehicle" aria-hidden="true" />;
}

export function DispatchHero({snapshot, lang, onNew, onRefresh, pending, stale, loading, error, showMovements, onMovement, attention}: {
  snapshot: DashboardSnapshot; lang: Locale; onNew?: () => void; onRefresh?: () => void; pending?: boolean; stale?: boolean;
  loading?: boolean; error?: boolean; showMovements?: boolean; onMovement?: (movement: Movement) => void;
  attention?: ReactNode;
}) {
  const now = new Date(snapshot.now), fr = lang === "fr";
  const availability = !loading && !error && !stale && !snapshot.warnings?.includes("fleet")
    ? snapshot.kpis.find(kpi => kpi.id === "available")
    : undefined;
  const summary = availability && availability.totalActive != null && availability.totalActive > 0
    ? fr
      ? `${formatCount(availability.value)} ${availability.value === 1 ? "véhicule disponible" : "véhicules disponibles"} sur ${formatCount(availability.totalActive)} aujourd’hui.`
      : `المركبات المتوفرة اليوم: ${formatCount(availability.value)} من أصل ${formatCount(availability.totalActive)}`
    : null;
  return <header className="command-hero">
    <div className="shift-heading">
      <div className="shift-console">
        <div className="shift-intro">
          {!loading && !error && <p className="shift-context"><bdi>{snapshot.user.agency}</bdi><span aria-hidden="true">·</span><time dateTime={cleJour(jourCivilMaroc(now))}>{todayLabel(now, lang)}</time></p>}
          <h1><bdi>{loading || error ? (fr ? "Tableau de bord" : "لوحة التحكم") : greetingFirst(snapshot.user.firstName, now, lang)}</bdi></h1>
          {summary && <p className="shift-summary">{summary}</p>}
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
      <StudioPhoto />
    </div>
    {attention}
  </header>;
}

"use client";

import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

export function DispatchHero({
  snapshot,
  lang,
  status,
  tone,
  loading,
  error,
  refreshing,
  onRefresh,
  onNew,
  children,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  status: string;
  tone: string;
  loading?: boolean;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onNew?: () => void;
  children?: React.ReactNode;
}) {
  const now = new Date(snapshot.now);
  const date = todayLabel(now, lang);
  const available = snapshot.kpis.find((kpi) => kpi.id === "available")?.value;
  const occupancy = snapshot.kpis.find((kpi) => kpi.id === "occupancy")?.value;

  return (
    <section className="rb-hero" aria-labelledby="dispatch-title">
      <div className="rb-hero-main">
        <div className="rb-hero-eyebrow">
          <span className="rb-hero-dot" aria-hidden="true" />
          <span>{snapshot.user.agency || "AHMED RED CARS"}</span>
          <span aria-hidden="true">·</span>
          <span>{date}</span>
        </div>

        <div className="rb-hero-title-row">
          <h1 id="dispatch-title" className="rb-hero-title">
            {lang === "fr" ? "Centre de pilotage" : "مركز القيادة"}
          </h1>
          <p className="rb-hero-greeting">
            {snapshot.user.firstName
              ? greetingFirst(snapshot.user.firstName, now, lang)
              : lang === "fr"
                ? "Pilotage de l’agence"
                : "إدارة الوكالة"}
          </p>
        </div>

        {!loading && !error && (
          <div className="rb-hero-status-bar">
            <span className="rb-hero-status-pill" data-tone={tone}>
              <span className="rb-hero-dot" aria-hidden="true" />
              {status}
            </span>
            {children}
          </div>
        )}

        <div className="rb-hero-actions">
          {onNew && (
            <button type="button" className="rb-btn-primary" onClick={onNew}>
              <Plus size={17} aria-hidden="true" />
              <span>{lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              className="rb-btn-ghost-hero"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={lang === "fr" ? "Actualiser les données" : "تحديث البيانات"}
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : undefined} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="rb-hero-visual" aria-hidden="true">
        <img
          src="/studio/tucson.webp"
          width={856}
          height={385}
          fetchPriority="high"
          alt=""
          className="rb-hero-car"
        />
        <div className="rb-hero-telemetry-chips">
          {available != null && (
            <span className="rb-hero-chip">
              <strong dir="ltr">{formatCount(available)}</strong>
              <span>{lang === "fr" ? "disponibles" : "متوفرة"}</span>
            </span>
          )}
          {occupancy != null && (
            <span className="rb-hero-chip">
              <span>{lang === "fr" ? "Occupation" : "الإشغال"}</span>
              <strong dir="ltr">{formatCount(occupancy)} %</strong>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

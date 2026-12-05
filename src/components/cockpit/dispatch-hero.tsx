"use client";

import { AlertTriangle, Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst, statusLine, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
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
  const agency = (snapshot.user.agency || "AHMED RED CARS").trim();
  const greeting = snapshot.user.firstName
    ? greetingFirst(snapshot.user.firstName, now, lang)
    : lang === "fr"
      ? "Pilotage de l’agence"
      : "إدارة الوكالة";
  const hasActionWarning = snapshot.warnings?.some((key) => key.startsWith("actions."));
  const rawSituation = statusLine(snapshot, lang);
  const situation = hasActionWarning
    ? status
    : `${rawSituation.replace(/\.\s+/g, " — ").replace(/[.。]+$/, "")}.`;
  const criticalCount = snapshot.actions.filter((action) => action.severity === "critical").length;

  return (
    <section className="rb-hero" aria-labelledby="dispatch-title">
      <div className="rb-hero-main">
        <div className="rb-hero-head">
          <div className="rb-hero-eyebrow">
            <span className="rb-hero-brand-mark" aria-hidden="true" />
            <span>{agency}</span>
            <span className="rb-hero-sep" aria-hidden="true">·</span>
            <span>{date}</span>
          </div>

          <h1 id="dispatch-title" className="rb-hero-title">
            {lang === "fr" ? "Centre de pilotage" : "مركز القيادة"}
          </h1>

          <p className="rb-hero-greeting">{greeting}</p>
        </div>

        {!loading && !error && situation && (
          <p className="rb-hero-situation" data-tone={tone} role="status">
            {situation}
          </p>
        )}

        <div className="rb-hero-footer">
          {(onNew || onRefresh) && (
            <div className="rb-hero-actions">
              {onNew && (
                <button type="button" className="rb-btn-primary" onClick={onNew}>
                  <Plus size={16} aria-hidden="true" />
                  <span>{lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}</span>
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
                  <RefreshCw size={15} className={refreshing ? "animate-spin" : undefined} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {!loading && !error && children && (
            <>
              {(onNew || onRefresh) && <span className="rb-hero-footer-divider" aria-hidden="true" />}
              {children}
            </>
          )}

          {!loading && !error && criticalCount > 0 && (
            <nav className="rb-hero-critical-nav" aria-label={lang === "fr" ? "Priorités critiques" : "الأولويات الحرجة"}>
              <a className="rb-hero-critical-link" href="#ck-actions-title">
                <AlertTriangle size={13} aria-hidden="true" />
                <span>
                  {lang === "fr"
                    ? `Priorités critiques (${formatCount(criticalCount)})`
                    : `أولويات حرجة (${formatCount(criticalCount)})`}
                </span>
              </a>
            </nav>
          )}
        </div>
      </div>

      <div className="rb-hero-visual" aria-hidden="true">
        <div className="rb-hero-spotlight" />
        <div className="rb-hero-car-stage">
          <img
            src="/studio/tucson.webp"
            width={856}
            height={385}
            fetchPriority="high"
            alt=""
            className="rb-hero-car"
          />
          <span className="rb-hero-car-shadow" />
          <span className="rb-hero-car-reflection" />
        </div>
      </div>
    </section>
  );
}

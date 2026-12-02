"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

export function DispatchHero({ snapshot, lang, status, tone, loading, error, refreshing, onRefresh, onNew, children }: {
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
  const reduceMotion = useReducedMotion();
  const now = new Date(snapshot.now);
  const date = todayLabel(now, lang);
  return (
    <section className="dispatch-hero" aria-labelledby="dispatch-title">
      <svg className="dispatch-route-art" viewBox="0 0 450 300" fill="none" aria-hidden="true">
        <defs>
          <pattern id="dispatch-road-grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <path d="M22 0H0V22" stroke="currentColor" strokeOpacity=".16" />
          </pattern>
        </defs>
        <path d="M0 0h450v300H0z" fill="url(#dispatch-road-grid)" />
        <g stroke="currentColor" strokeOpacity=".31">
          <path d="M211 306 141 185a52 52 0 0 1 19-71L380-13M236 306 160 174a30 30 0 0 1 11-42L417-10M270 311 217 221a24 24 0 0 1 9-33L457 55M294 309 239 216a12 12 0 0 1 4-16L457 77" />
          <path d="m89 303 29-96a40 40 0 0 0-31-51L0 140m0 36 76 13a12 12 0 0 1 9 16l-31 99M241 0l22 41m27 48 47 82 116 32m-80-48 30-17m-32 53-37 104M63 0l49 85 40 9M330 1l62 100 61 13" />
          <circle cx="324" cy="125" r="79" strokeDasharray="3 5" />
          <circle cx="324" cy="125" r="112" strokeDasharray="2 5" />
          <path d="M324 0v300M450 125H0" strokeDasharray="4 8" />
        </g>
        <motion.path className="dispatch-route-line" d="m239 266-37-64a40 40 0 0 1 15-55L391 46" strokeWidth="2" strokeLinecap="round"
          initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: .7, ease: "easeOut" }} />
        <circle cx="239" cy="266" r="5" className="dispatch-route-point" />
        <circle cx="391" cy="46" r="11" className="dispatch-route-point-ring" />
        <circle cx="391" cy="46" r="4" className="dispatch-route-point" />
        <path d="m348 138 33 19m-43-14 33 19m-44-13 33 19" stroke="currentColor" strokeOpacity=".5" />
      </svg>
      <div className="dispatch-hero-content">
        <div className="dispatch-hero-meta"><span />{snapshot.user.agency ? `${snapshot.user.agency} / ` : ""}{date}</div>
        <h1 id="dispatch-title">{lang === "fr" ? "Tableau de bord" : "لوحة التحكم"}</h1>
        <p className="dispatch-hero-greeting">
          {snapshot.user.firstName
            ? greetingFirst(snapshot.user.firstName, now, lang)
            : lang === "fr" ? "Pilotage de l’agence" : "إدارة الوكالة"}
        </p>
        {!loading && !error && <p className="dispatch-hero-status" data-tone={tone}><span />{status}</p>}
        <div className="dispatch-hero-actions">
          {onNew && <button type="button" className="dispatch-create" onClick={onNew}>
            <Plus size={18} aria-hidden="true" />
            {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>}
          {onRefresh && <button type="button" className="dispatch-refresh" onClick={onRefresh} disabled={refreshing}
            aria-label={lang === "fr" ? "Actualiser les données" : "تحديث البيانات"}>
            <RefreshCw size={17} aria-hidden="true" />
          </button>}
        </div>
        {children}
      </div>
    </section>
  );
}

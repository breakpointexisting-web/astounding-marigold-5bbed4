"use client";


import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCount, greetingFirst, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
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

  const now = new Date(snapshot.now);
  const date = todayLabel(now, lang);
  const available = snapshot.kpis.find(kpi => kpi.id === "available")?.value;
  const occupancy = snapshot.kpis.find(kpi => kpi.id === "occupancy")?.value;
  return (
    <section className="dispatch-hero midnight-card midnight-card-tier-a" data-card-tier="a" aria-labelledby="dispatch-title">
      <div className="studio-showroom" aria-hidden="true">
        <div className="studio-orbit" /><div className="studio-vehicle"><img src="/studio/tucson.webp" width={856} height={385} fetchPriority="high" alt="" /></div>
        <small>HYUNDAI　 /　 TUCSON</small>
        <small className="vivid-only vivid-caption">ARC / FLEET STUDIO</small>
        {available != null && <span className="vivid-only dispatch-hero-chip" data-kind="available">
          <i />{formatCount(available)} {lang === "fr" ? "véhicules disponibles" : "مركبات متوفرة"}
        </span>}
        {occupancy != null && <span className="vivid-only dispatch-hero-chip" data-kind="occupancy">
          <i />{lang === "fr" ? "Occupation" : "الإشغال"} <b dir="ltr">{formatCount(occupancy)} %</b>
        </span>}
      </div>
      <div className="dispatch-hero-content">
        <div className="dispatch-hero-meta"><span />{snapshot.user.agency ? `${snapshot.user.agency} / ` : ""}{date}</div>
        <h1 id="dispatch-title">{lang === "fr" ? "Centre de pilotage" : "مركز القيادة"}</h1>
        <p className="dispatch-hero-greeting">
          {snapshot.user.firstName
            ? greetingFirst(snapshot.user.firstName, now, lang)
            : lang === "fr" ? "Pilotage de l’agence" : "إدارة الوكالة"}
        </p>
        {!loading && !error && <p className="dispatch-hero-status" data-tone={tone}><span />{status}</p>}
        <div className="dispatch-hero-actions">
          {onNew && <Button type="button" className="dispatch-create" onClick={onNew}>
            <Plus size={18} aria-hidden="true" />
            {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
            <ArrowUpRight size={15} aria-hidden="true" />
          </Button>}
          {onRefresh && <Button type="button" variant="outline" size="icon" onClick={onRefresh} disabled={refreshing}
            aria-label={lang === "fr" ? "Actualiser les données" : "تحديث البيانات"}>
            <RefreshCw size={17} aria-hidden="true" />
          </Button>}
        </div>
        {children}
      </div>
    </section>
  );
}

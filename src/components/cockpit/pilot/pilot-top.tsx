"use client";

import Image from "next/image";
import * as React from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, ReceiptText, FileClock, CircleCheck, CarFront, CalendarDays, ChevronDown, Phone, RefreshCw, Plus, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ActionItemData, DashboardSnapshot, KpiData, Locale, MovementRow, PlanningRow } from "@/lib/cockpit/dashboard-types";
import { formatCount, formatMAD, formatPct, formatSigned, greetingFirst, localized, todayLabel, arabicUnbilledCount } from "@/lib/cockpit/dashboard-cockpit";
import { FLEET_STATUS_LABEL, orderedFleet } from "@/lib/cockpit/fleet-rules";
import { cumulativeRevenue } from "@/lib/cockpit/finance-series";
import { useChartMotion } from "../chart-motion";
import { KPI_MOTION, useInstrumentMotion } from "./instrument-motion";
import { FleetStatusVisual, fleetStatusColor } from "./fleet-status-visual";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import { LedgerSeal } from "../operations-instruments";
import { MoroccanPlate, isolatePlates } from "./moroccan-plate";

import { DateAvailability } from "../date-availability";
import type { CollectionFilter } from "@/lib/cockpit/receivables";
import type { AvailabilityDates } from "@/lib/rental-availability";
import { buildDemoPlanning } from "@/lib/cockpit/dashboard-demo";
import { freeVehiclesOn, layoutFleetPlanning } from "@/lib/cockpit/fleet-planning";

type L = Record<Locale, string>;
const t = (record: L, lang: Locale) => record[lang] ?? record.fr;

/* ------------------------------------------------------------------ */
/*  HERO                                                              */
/* ------------------------------------------------------------------ */
export function PilotHero({ snapshot, lang, onNew, onRefresh, refreshing, stale }: {
  snapshot: DashboardSnapshot; lang: Locale; onNew?: () => void; onRefresh?: () => void; refreshing?: boolean; stale?: boolean;
}) {
  const now = new Date(snapshot.now);
  const refreshName = t({ fr: "Actualiser les données", ar: "تحديث البيانات" }, lang);
  return (
    <section className="pilot-hero" aria-labelledby="pilot-hero-title">
      <LedgerSeal />
      <div className="pilot-hero-copy">
        <p className="pilot-eyebrow pilot-hero-date">
          {snapshot.user.agency && <><bdi>{snapshot.user.agency.trim()}</bdi> · </>}
          <time dateTime={cleJour(jourCivilMaroc(now))}>{todayLabel(now, lang)}</time>
          {stale && <span className="pilot-hero-stale"> · {t({ fr: "Données à actualiser", ar: "بيانات تحتاج إلى تحديث" }, lang)}</span>}
        </p>
        <h1 id="pilot-hero-title">{greetingFirst(snapshot.user.firstName, now, lang)}</h1>
      </div>
      <div className="pilot-hero-actions">
        {onRefresh && (
          <button type="button" className="pilot-icon-btn pilot-on-dark" onClick={onRefresh} disabled={refreshing}
            aria-label={refreshName} title={refreshName} data-refreshing={refreshing || undefined}>
            <RefreshCw size={18} aria-hidden="true" />
          </button>
        )}
        {onNew && (
          <button type="button" className="pilot-cta pilot-cta-dark" onClick={onNew}>
            <Plus size={18} aria-hidden="true" />{t({ fr: "Nouvelle réservation", ar: "حجز جديد" }, lang)}
          </button>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  KPI                                                               */
/* ------------------------------------------------------------------ */
function RevenueTrace({ points, from, lang, scope }: { points: number[]; from: string; lang: Locale; scope: string }) {
  const [cursor, setCursor] = React.useState<number | null>(null);
  const fillId = React.useId();
  const clipId = React.useId();
  const [motionRef, settleMotion] = useChartMotion({ mode: "spark", scope, period: from, series: points.length > 1 ? points.join(",") : null });
  const active = Math.min(cursor ?? points.length - 1, points.length - 1);
  if (points.length < 2) return null;
  const fr = lang === "fr";
  const totals = cumulativeRevenue(points);
  const w = 300, h = 90, max = Math.max(1, ...totals), min = Math.min(0, ...totals);
  const x = (i: number) => 6 + i * (w - 12) / (points.length - 1);
  const y = (n: number) => h - 8 - (n - min) / (max - min) * (h - 16);
  const path = totals.map((total, i) => `${i ? "L" : "M"}${x(i)},${y(total)}`).join(" ");
  const formatter = new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { day: "numeric", month: "short", timeZone: "UTC" });
  const start = jourCivilMaroc(new Date(from));
  const dateLabel = (i: number) => formatter.format(new Date(`${cleJour(ajouterJours(start, i))}T12:00:00Z`));
  const label = fr ? "Réservations TTC cumulées" : "الحجوزات التراكمية شاملة الضريبة";
  const summary = `${dateLabel(active)} · ${fr ? "Cumul" : "تراكمي"} ${formatMAD(totals[active])} · ${fr ? "Jour" : "اليوم"} ${formatMAD(points[active])}`;

  return <div className="revenue-trace" dir="ltr">
    <div className="revenue-plot" ref={motionRef}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={fillId} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient><clipPath id={clipId}><rect data-chart-clip="" data-width={w} data-height={h} width={w} height={h} /></clipPath></defs>
        <path className="revenue-grid" d={`M0,${y(0)} H${w}`} />
        <g clipPath={`url(#${clipId})`}>
        <path fill={`url(#${fillId})`} d={`${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} />
        <path className="revenue-stroke" d={path} />
        </g>
        {cursor != null && <path className="revenue-cursor" d={`M${x(active)},8 V82`} />}
      </svg>
      <span aria-hidden="true" className="revenue-marker" style={{ left: `${100 * x(active) / w}%`, top: `${100 * y(totals[active]) / h}%` }} />
      <input type="range" min={0} max={points.length - 1} value={active} aria-label={label}
        aria-valuetext={summary} onChange={e => { settleMotion(); setCursor(e.currentTarget.valueAsNumber); }}
        onKeyDown={event => { if (event.key === "Escape") setCursor(null); }}
        onFocus={() => { settleMotion(); setCursor(active); }} onBlur={() => setCursor(null)}
        onPointerMove={event => {
          if (event.pointerType !== "mouse") return;
          settleMotion();
          const rect = event.currentTarget.getBoundingClientRect();
          const fraction = ((event.clientX - rect.left) / rect.width * w - 6) / (w - 12);
          setCursor(Math.max(0, Math.min(points.length - 1, Math.round(fraction * (points.length - 1)))));
        }} onPointerLeave={event => { if (document.activeElement !== event.currentTarget) setCursor(null); }} />
      {cursor != null && <span className="revenue-tooltip" dir={fr ? "ltr" : "rtl"} aria-hidden="true">{summary}</span>}
    </div>
    <div className="revenue-trace-caption" aria-hidden="true"><span>{dateLabel(0)}</span><span>{dateLabel(points.length - 1)}</span></div>
  </div>;
}

// The scale and the terminal index share a 180° sweep, from left to right.
function dialPoint(percent: number, radius: number) {
  const angle = Math.PI * (1 - percent / 100);
  return {
    x: (110 + Math.cos(angle) * radius).toFixed(3),
    y: (110 - Math.sin(angle) * radius).toFixed(3),
  };
}

const gaugeMotion = {
  entry: KPI_MOTION.gaugeEntry,
  update: KPI_MOTION.gaugeUpdate,
  origin: () => [0],
  paint(svg: SVGSVGElement, [position]: number[]) {
    const arc = svg.querySelector(".dial-progress");
    const marker = svg.querySelector(".dial-endpoint");
    const point = dialPoint(position, 88);
    arc?.setAttribute("stroke-dasharray", `${position} 100`);
    marker?.setAttribute("cx", point.x);
    marker?.setAttribute("cy", point.y);
    const visibility = position > 0 ? "visible" : "hidden";
    arc?.setAttribute("visibility", visibility);
    marker?.setAttribute("visibility", visibility);
  },
};

function OccupancyDial({ value, context }: { value?: number; context: string }) {
  const progress = value != null && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : undefined;
  const motionRef = useInstrumentMotion(progress == null ? null : String(progress), context, gaugeMotion);
  const arc = "M 22,110 A 88,88 0 0,1 198,110";
  const marker = dialPoint(progress ?? 0, 88);
  return <div className="pilot-dial" dir="ltr" data-unavailable={progress == null || undefined}
    {...(progress != null && {
      role: "meter", "aria-labelledby": "pilot-kpi-occupancy", "aria-valuenow": progress,
      "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuetext": formatPct(progress),
    })}>
    <svg ref={motionRef} viewBox="0 0 220 116" aria-hidden="true">
      <path className="dial-track" d={arc} />
      {progress != null && <>
        <path className="dial-progress" pathLength="100" strokeDasharray={`${progress} 100`} visibility={progress === 0 ? "hidden" : undefined} d={arc} />
        <circle className="dial-endpoint" cx={marker.x} cy={marker.y} r={4.5} visibility={progress === 0 ? "hidden" : undefined} />
      </>}
      {Array.from({ length: 41 }, (_, step) => {
        const percent = step * 2.5;
        const major = step % 4 === 0;
        const outer = dialPoint(percent, major ? 109 : 104);
        const inner = dialPoint(percent, 99);
        return <line key={step} className="dial-scale" data-major={major || undefined}
          data-passed={progress != null && progress > 0 && percent <= progress || undefined}
          x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />;
      })}
    </svg>
    <p className="pilot-kpi-value">{formatPct(progress)}</p>
    <div className="dial-labels" aria-hidden="true"><span>0</span><span>100</span></div>
  </div>;
}

function KpiInformation({ label, lang, children }: { label: string; lang: Locale; children: React.ReactNode }) {
  return <Popover>
    <PopoverTrigger asChild><button type="button" className="pilot-kpi-info" aria-label={label}>
      <Info size={16} aria-hidden="true" />
    </button></PopoverTrigger>
    <PopoverContent className="pilot-kpi-info-content" align="end" collisionPadding={12} dir={lang === "fr" ? "ltr" : "rtl"}>
      <h4>{label}</h4>{children}
    </PopoverContent>
  </Popover>;
}

function Money({ value }: { value: number }) {
  return <bdi dir="ltr" className="pilot-money" data-wide-amount={Math.abs(Math.round(value)) >= 10_000_000 || undefined}>{formatMAD(value).replace(/\u00a0MAD$/, "")} <small>MAD</small></bdi>;
}

/** Decorative artwork only: its pixels do not represent fleet or financial data. */
const INSTRUMENT_PIXELS = [
  [10, 80, .1], [26, 80, .2], [42, 80, .34], [58, 80, .14], [74, 80, .4], [90, 80, .22], [106, 80, .5], [122, 80, .3], [138, 80, .38], [154, 80, .2], [170, 80, .12],
  [10, 64, .12], [26, 64, .25], [42, 64, .4], [58, 64, .18], [74, 64, .5], [90, 64, .32], [106, 64, .65], [122, 64, .3], [138, 64, .45], [154, 64, .2],
  [26, 48, .1], [42, 48, .2], [58, 48, .42], [74, 48, .18], [90, 48, .48], [106, 48, .24], [122, 48, .6], [138, 48, .28], [154, 48, .4], [170, 48, .16],
  [58, 32, .16], [74, 32, .27], [90, 32, .12], [106, 32, .35], [122, 32, .2], [138, 32, .48], [154, 32, .22], [170, 32, .35],
  [106, 16, .14], [122, 16, .24], [138, 16, .12], [154, 16, .3], [170, 16, .2],
  [138, 0, .1], [154, 0, .16], [170, 0, .1],
];
function InstrumentPixels() {
  return <svg className="pilot-instrument-pixels" viewBox="0 0 192 96" aria-hidden="true" focusable="false">
    {INSTRUMENT_PIXELS.map(([x, y, opacity], index) => <rect key={index} x={x} y={y} width="9" height="9" data-accent={index % 3 === 0 ? "secondary" : undefined} opacity={opacity} />)}
  </svg>;
}

/** Véhicules libres un jour donné, à partir du même aperçu planning que le
 * live et la démo. Décision conservatrice : un véhicule immobilisé ou hors
 * service n'est jamais compté libre, et une barre « maintenance » non plus. */
export function freeOnDay(snapshot: Pick<DashboardSnapshot, "fleet" | "planning">, dayIndex: number) {
  const total = snapshot.fleet.reduce((s, f) => s + f.count, 0);
  const blocked = snapshot.fleet.filter(f => f.id === "maintenance" || f.id === "out").reduce((s, f) => s + f.count, 0);
  const busy = new Set(snapshot.planning.rows.filter((r: PlanningRow) => r.state !== "maintenance" && r.start <= dayIndex && r.end >= dayIndex).map(r => r.plate));
  return Math.max(0, total - blocked - busy.size);
}

const FLEET_PLURAL = { available: "Disponibles", rented: "Loués", reserved: "Réservés", maintenance: "Maintenance", out: "Hors service" };

export function PilotKpis({ snapshot, lang, onFleetStatus, onBill, onInvoices, onCollections, onAvailability, onAvailabilitySearch, access }: {
  snapshot: DashboardSnapshot; lang: Locale;
  access?: { fleet: boolean; reservations: boolean; invoices: boolean };
  onFleetStatus?: (status: "rented" | "reserved" | "available" | "maintenance" | "out") => void;
  onInvoices?: () => void;
  onBill?: () => void;
  onCollections?: (scope: CollectionFilter) => void;
  onAvailability?: (dayKey: string) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
}) {
  const fr = lang === "fr";
  const showFleet = access?.fleet ?? true;
  const showReservations = access?.reservations ?? true;
  const showInvoices = access?.invoices ?? true;
  const now = new Date(snapshot.now);
  const today = jourCivilMaroc(now);
  const kpi = (id: KpiData["id"]) => snapshot.kpis.find(k => k.id === id);
  const available = kpi("available"), occupancy = kpi("occupancy"), revenue = kpi("revenue"), unpaid = kpi("unpaid");
  // Display order belongs to this KPI; other fleet views keep their order.
  const fleet = orderedFleet(snapshot.fleet);
  const statusOrder = ["available", "rented", "maintenance", "reserved", "out"] as const;
  const distribution = [...fleet].sort((a, b) => statusOrder.indexOf(a.id) - statusOrder.indexOf(b.id));
  const total = fleet.reduce((s, f) => s + f.count, 0);
  const [day, setDay] = React.useState(1);
  const days = Array.from({ length: 7 }, (_, i) => ajouterJours(today, i));
  const dayFmt = new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const keys = days.map(cleJour);
  const demo = snapshot.source === "demo" ? buildDemoPlanning(now) : null;
  // Le planning de démonstration complet inclut les retards et immobilisations.
  const free = demo ? freeVehiclesOn(layoutFleetPlanning(demo.vehicles, demo.calendar, keys, keys[0], snapshot.now), day) : null;
  const dayOfMonth = Number(cleJour(today).slice(8, 10));
  // Delta neutre tant que le mois a moins de 10 jours : trop peu de jours
  // pour qu'une variation soit un signal (règle produit).
  const delta = revenue?.delta;
  const showDelta = delta != null && Number.isFinite(delta) && revenue?.prevTotal !== 0;
  const deltaTone = delta == null || delta === 0 || dayOfMonth < 10 ? "neutral" : delta > 0 ? "success" : "danger";
  const TrendIcon = !delta ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
  const unbilled = snapshot.unbilledReservations;
  const showUnbilled = showReservations && (!!unbilled || !showInvoices || !!snapshot.warnings?.includes("kpis.unbilledReservations"));
  const showUnpaid = showInvoices && (!!unpaid || !showUnbilled || !!snapshot.warnings?.includes("kpis.unpaid"));
  const invoices = snapshot.actions.filter(item => item.kind === "unpaid");
  const unpaidCount = unpaid?.unpaidCount;
  const unpaidIncomplete = snapshot.warnings?.includes("kpis.unpaid");
  const unbilledIncomplete = snapshot.warnings?.includes("kpis.unbilledReservations");
  const overduePreview = invoices.filter(item => (item.invoiceDueInDays ?? 0) < 0);
  const overdue = snapshot.overdueInvoices;
  const overdueBalance = overdue?.amount ?? (overduePreview.every(item => item.amount != null)
    ? overduePreview.reduce((total, item) => total + (item.amount ?? 0), 0) : 0);
  // Sans indicateur autorisé, une liste vide ne prouve pas que le parc est vide.
  const fleetKnown = !!available && !snapshot.warnings?.includes("fleet");
  const financialScope = JSON.stringify([snapshot.source, snapshot.user.agency, snapshot.user.fullName, snapshot.user.role.fr]);
  const instrumentContext = JSON.stringify([snapshot.source, snapshot.user.agency, snapshot.user.fullName,
    snapshot.user.role.fr, snapshot.period.key]);

  if (!showFleet && !showReservations && !showInvoices) return null;

  return (
    <section className="pilot-kpis" aria-label={fr ? "Indicateurs clés" : "المؤشرات الرئيسية"}>
      {showFleet && <article className="pilot-kpi" data-kpi="available" aria-labelledby="pilot-kpi-available">
        <InstrumentPixels />
        <h3 id="pilot-kpi-available">{fr ? "Disponibilité de la flotte" : "توفر الأسطول"}</h3>
        <div className="pilot-fleet-stage">
          <div className="pilot-fleet-reading">
            <p className="pilot-kpi-value">{available && fleetKnown
              ? <bdi dir="ltr">{formatCount(available.value)} <span className="pilot-kpi-of">/ {formatCount(total)} <span className="sr-only">{fr ? "véhicules" : "مركبة"}</span></span></bdi>
              : "—"}</p>
            {available && fleetKnown && <p>{fr ? (available.value === 1 ? "véhicule disponible" : "véhicules disponibles") : "مركبات متوفرة"}</p>}
          </div>
          {available && fleetKnown && total > 0 && (
            <div className="pilot-fleet-art" aria-hidden="true">
              <Image className="fleet-rear" src="/cockpit/fleet/suv-black-side.webp" alt="" width={900} height={328}
                unoptimized draggable={false} />
              <Image className="fleet-front" src="/cockpit/fleet/suv-white-side.webp" alt="" width={900} height={329}
                unoptimized draggable={false} />
            </div>
          )}
        </div>
        {fleetKnown && <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="pilot-fleet-trigger"
              aria-label={`${fr ? "Répartition du parc" : "توزيع الأسطول"} : ${distribution.map(f => `${t(FLEET_STATUS_LABEL[f.id], lang)} : ${formatCount(f.count)}`).join(", ")}`}>
              <span className="pilot-fleet-caption">{fr ? "Répartition du parc" : "توزيع الأسطول"}<ChevronDown size={15} aria-hidden="true" /></span>
              <FleetStatusVisual fleet={distribution} context={instrumentContext} />
              {total === 0 && <span className="pilot-fleet-empty">{fr ? "Aucun véhicule" : "لا توجد مركبات"}</span>}
              <span className="pilot-fleet-summary" aria-hidden="true">
                {distribution.filter(f => f.count > 0 || ["available", "rented", "maintenance"].includes(f.id)).map(f => <span key={f.id}>
                  <span><i data-fleet={f.id} style={{ background: fleetStatusColor(f.id) }} />{fr ? FLEET_PLURAL[f.id] : t(FLEET_STATUS_LABEL[f.id], lang)}</span><b dir="ltr">{formatCount(f.count)}</b>
                </span>)}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" dir={fr ? "ltr" : "rtl"} className="pilot-fleet-popover">
            <p>{fr ? "Répartition du parc" : "توزيع الأسطول"}</p>
            {distribution.map(f => <button key={f.id} type="button" className="distribution-option"
              onClick={() => onFleetStatus?.(f.id)} disabled={!onFleetStatus}>
              <i style={{ background: fleetStatusColor(f.id) }} aria-hidden="true" />
              <span>{t(FLEET_STATUS_LABEL[f.id], lang)}</span><b dir="ltr">{formatCount(f.count)}</b>
            </button>)}
          </PopoverContent>
        </Popover>}
        {onAvailabilitySearch ? (
          <DateAvailability today={cleJour(today)} lang={lang} onApply={onAvailabilitySearch} />
        ) : free != null ? <Popover>
          <PopoverTrigger className="pilot-check"><CalendarDays size={15} aria-hidden="true" />{fr ? "Vérifier une date" : "التحقق من تاريخ"}<ArrowRight size={15} className="pilot-dir" aria-hidden="true" /></PopoverTrigger>
          <PopoverContent className="pilot-date-popover" dir={fr ? "ltr" : "rtl"} align="start">
          <label className="pilot-free-on">
          <span>{fr ? "Libres le" : "متاحة يوم"}</span>
          <select value={day} onChange={e => { const d = Number(e.target.value); setDay(d); onAvailability?.(cleJour(days[d])); }}
            aria-label={fr ? "Choisir la date" : "اختيار التاريخ"}>
            {days.map((d, i) => <option key={i} value={i}>{i === 0 ? (fr ? "aujourd’hui" : "اليوم") : dayFmt.format(new Date(`${cleJour(d)}T12:00:00Z`))}</option>)}
          </select>
          <span className="pilot-free-on-n"><b dir="ltr">{formatCount(free)}</b> {fr ? (free > 1 ? "véhicules" : "véhicule") : "مركبة"}</span>
        </label>
          </PopoverContent>
        </Popover> : null}
      </article>}

      {showFleet && <article className="pilot-kpi" data-kpi="occupancy" aria-labelledby="pilot-kpi-occupancy">
        <InstrumentPixels />
        <div className="pilot-kpi-heading">
          <h3 id="pilot-kpi-occupancy"><span className="pilot-desktop-label">{fr ? "Taux d’occupation" : "نسبة الإشغال"}</span><span className="pilot-mobile-label" aria-hidden="true">{fr ? "Occupation" : "الإشغال"}</span></h3>
          <KpiInformation lang={lang} label={fr ? "Comprendre le taux d’occupation" : "فهم نسبة الإشغال"}>
            <p>{fr ? "Taux d’occupation" : "نسبة الإشغال"} : <bdi dir="ltr">{formatPct(fleetKnown && occupancy?.usableVehicles != null ? occupancy.value : undefined)}</bdi></p>
            {fleetKnown && occupancy?.occupiedCount != null && occupancy.usableVehicles != null && <p>{formatCount(occupancy.occupiedCount)} / {formatCount(occupancy.usableVehicles)} {fr ? "véhicules utilisables" : "مركبات قابلة للاستعمال"}</p>}
            <p>{fr ? "Les véhicules immobilisés sont exclus du parc utilisable." : "تُستثنى المركبات المتوقفة من الأسطول القابل للاستعمال."}</p>
          </KpiInformation>
        </div>
        <OccupancyDial context={occupancy?.usableVehicles === 0 ? instrumentContext + ":empty" : instrumentContext} value={fleetKnown && occupancy?.usableVehicles != null ? occupancy.value : undefined} />
        <div className="pilot-occupancy-caption">
          {fleetKnown && occupancy?.occupiedCount != null && occupancy.usableVehicles != null
            ? occupancy.usableVehicles === 0 ? (fr ? "Aucun véhicule utilisable" : "لا توجد مركبات قابلة للاستعمال")
              : (fr ? `${formatCount(occupancy.occupiedCount)} loués sur ${formatCount(occupancy.usableVehicles)} utilisables`
                : `${formatCount(occupancy.occupiedCount)} مكتراة من ${formatCount(occupancy.usableVehicles)} قابلة للاستعمال`)
            : fleetKnown && occupancy?.compareLabel ? t(occupancy.compareLabel, lang) : undefined}
          <small>{fr ? "Hors véhicules immobilisés" : "دون المركبات المتوقفة"}</small>
        </div>
      </article>}

      {showReservations && <article className="pilot-kpi" data-kpi="revenue" data-wide-comparison={revenue?.prevTotal != null && Math.abs(Math.round(revenue.prevTotal)) >= 10_000_000 || undefined} aria-labelledby="pilot-kpi-revenue">
        <InstrumentPixels />
        <header>
          <div className="pilot-kpi-heading">
            <h3 id="pilot-kpi-revenue"><span className="pilot-desktop-label">{snapshot.period.key && snapshot.period.key !== "month" ? t(snapshot.period.label, lang) : fr ? "Réservations du mois (TTC)" : "حجوزات الشهر (شاملة الضريبة)"}</span><span className="pilot-mobile-label" aria-hidden="true">{fr ? "Réservations" : "الحجوزات"}<small>{snapshot.period.key && snapshot.period.key !== "month" ? `${t(snapshot.period.label, lang)} · ${fr ? "TTC" : "شامل الضريبة"}` : fr ? "Ce mois · TTC" : "هذا الشهر · شامل الضريبة"}</small></span></h3>
            <KpiInformation lang={lang} label={fr ? "Comprendre les réservations TTC" : "فهم الحجوزات شاملة الضريبة"}>
              <p>{fr ? "Montant des réservations TTC" : "مبلغ الحجوزات شامل الضريبة"} : {revenue ? <bdi dir="ltr">{formatMAD(revenue.value)}</bdi> : "—"}</p>
              <p>{t(snapshot.period.label, lang)} : <bdi dir="ltr">{new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date(snapshot.period.from))} – {new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date(snapshot.period.to))}</bdi> {fr ? "(fin exclue)" : "(النهاية مستثناة)"}</p>
              {revenue?.compareLabel && <p>{t(revenue.compareLabel, lang)}{revenue.prevTotal != null && <> : <bdi dir="ltr">{formatMAD(revenue.prevTotal)}</bdi></>}{showDelta && <> · <bdi dir="ltr">{formatSigned(delta, revenue.deltaUnit ?? "pct")}</bdi></>}</p>}
              {showDelta && dayOfMonth < 10 && <p>{fr ? "Mois trop récent pour conclure" : "الشهر حديث جدًا للحكم"}</p>}
              <p>{fr ? "Cumul par date de départ · hors encaissements" : "حسب تاريخ المغادرة · تراكمي دون التحصيلات"}</p>
            </KpiInformation>
          </div>
          <div className="pilot-kpi-reading">
            <p className="pilot-kpi-value">{revenue ? <Money value={revenue.value} /> : "—"}</p>
            {showDelta && <span className="pilot-delta" data-tone={deltaTone} dir="ltr">
              <TrendIcon size={14} aria-hidden="true" />
              {formatSigned(delta, revenue?.deltaUnit ?? "pct")}
            </span>}
          </div>
          {revenue?.compareLabel && <p className="pilot-revenue-comparison">
            {revenue.prevTotal != null && <strong><bdi dir="ltr">{formatMAD(revenue.prevTotal)}</bdi></strong>}
            {t(revenue.compareLabel, lang)}
          </p>}
          {showDelta && dayOfMonth < 10 && <p className="pilot-kpi-note">{fr ? "Mois trop récent pour conclure" : "الشهر حديث جدًا للحكم"}</p>}
        </header>
        {revenue?.spark && <RevenueTrace scope={financialScope} points={revenue.spark} from={snapshot.period.from} lang={lang} />}
        {revenue && <p className="pilot-kpi-note">{fr ? "Cumul par date de départ · hors encaissements" : "حسب تاريخ المغادرة · تراكمي دون التحصيلات"}</p>}
      </article>}

      {(showUnpaid || showUnbilled) && <article className="pilot-kpi pilot-billing" data-kpi="collect" aria-label={fr ? "Facturation" : "الفوترة"}>
        {showUnpaid && <section className="pilot-billing-side" aria-labelledby="pilot-kpi-unpaid">
          <InstrumentPixels />
          <h3 id="pilot-kpi-unpaid"><ReceiptText size={17} aria-hidden="true" /><span><span className="pilot-desktop-label">{fr ? "Factures impayées" : "فواتير غير مسددة"}</span><span className="pilot-mobile-label" aria-hidden="true">{fr ? "Impayées" : "فواتير غير مسددة"}</span></span></h3>
          <p className="pilot-kpi-value">{unpaid ? <Money value={unpaid.value} /> : "—"}</p>
          <div className="pilot-billing-status">
            {unpaidIncomplete ? <p>{fr ? "Données incomplètes" : "بيانات غير مكتملة"}</p> : unpaidCount === 0 && unpaid?.value === 0
              ? <p className="pilot-billing-clear"><CircleCheck size={14} aria-hidden="true" /><span><span className="pilot-desktop-label">{fr ? "Aucune facture impayée" : "لا توجد فواتير غير مسددة"}</span><span className="pilot-mobile-label" aria-hidden="true">{fr ? "Aucune facture" : "لا توجد فواتير غير مسددة"}</span></span></p>
              : unpaidCount != null && <div>{formatCount(unpaidCount)} {fr ? (unpaidCount === 1 ? "facture impayée" : "factures impayées") : "فواتير غير مسددة"}</div>}
            {overdueBalance > 0 && unpaid && <p className="pilot-overdue">
              {overdue || unpaidCount === invoices.length ? (fr ? "Dont factures en retard" : "منها متأخرة") : (fr ? "Factures en retard (aperçu)" : "متأخرة في المعاينة")} <bdi>{formatMAD(overdueBalance)}</bdi>
              {onCollections && <button type="button" className="pilot-billing-action" onClick={() => onCollections("overdue")}>
                {fr ? "Voir les factures en retard" : "عرض الفواتير المتأخرة"}<ArrowRight size={14} className="pilot-dir" aria-hidden="true" />
              </button>}
            </p>}
          </div>
          {(onCollections || onInvoices) && <button type="button" className="pilot-billing-action" onClick={onCollections ? () => onCollections("outstanding") : onInvoices} aria-label={fr ? "Voir les factures impayées" : "عرض الفواتير غير المسددة"}>
            <span>{fr ? "Voir les factures" : "عرض الفواتير"}</span><ArrowRight size={14} className="pilot-dir" aria-hidden="true" />
          </button>}
        </section>}
        {showUnbilled && <section className="pilot-billing-side" aria-labelledby="pilot-kpi-unbilled">
          <InstrumentPixels />
          <h3 id="pilot-kpi-unbilled"><FileClock size={17} aria-hidden="true" />{fr ? "À facturer" : "للفوترة"}</h3>
          <p className="pilot-kpi-value">{unbilled ? <Money value={unbilled.amount} /> : "—"}</p>
          <div className="pilot-billing-status pilot-billing-count">{unbilledIncomplete ? (fr ? "Données incomplètes" : "بيانات غير مكتملة") : unbilled && <>{unbilled.count === 0 && unbilled.amount === 0 && <CircleCheck size={14} aria-hidden="true" />}{fr ? (unbilled.count === 0 && unbilled.amount === 0 ? "Aucun dossier à facturer" : `${formatCount(unbilled.count)} ${unbilled.count === 1 ? "dossier" : "dossiers"} à facturer`) : unbilled.count === 0 && unbilled.amount === 0 ? "لا توجد ملفات للفوترة" : arabicUnbilledCount(unbilled.count)}</>}</div>
          {unbilled && unbilled.count > 0 && onBill && <button type="button" className="pilot-billing-action" onClick={onBill}
            aria-label={fr ? (unbilled.count === 1 ? "Voir le dossier à facturer" : `Voir les ${formatCount(unbilled.count)} dossiers à facturer`) : `عرض ${arabicUnbilledCount(unbilled.count)}`}>
            <span>{fr ? (unbilled.count === 1 ? "Voir le dossier" : "Voir les dossiers") : "عرض الملفات"}</span>
            <ArrowRight size={14} className="pilot-dir" aria-hidden="true" />
          </button>}
        </section>}
      </article>}
    </section>
  );
}


/* ------------------------------------------------------------------ */
/*  ACTIONS PRIORITAIRES                                              */
/* ------------------------------------------------------------------ */
const ACTION_LIMIT = 4;
const SEVERITY_LABEL: Record<ActionItemData["severity"], L> = {
  critical: { fr: "Critique", ar: "حرج" }, high: { fr: "Urgent", ar: "عاجل" }, medium: { fr: "À surveiller", ar: "للمتابعة" },
};
// Verbe contextuel unique par type d'action (la donnée peut le préciser
// via actionLabel ; sinon on retombe sur ce verbe).
const FALLBACK_VERB: Partial<Record<ActionItemData["kind"], L>> = {
  late_return: { fr: "Traiter le retour", ar: "معالجة الإرجاع" },
  document: { fr: "Renouveler le document", ar: "تجديد الوثيقة" },
  unpaid: { fr: "Relancer le client", ar: "تذكير العميل" },
};

export function PilotActions({ actions, lang, onAction, partial }: {
  actions: ActionItemData[]; lang: Locale; onAction: (item: ActionItemData) => void; partial?: boolean;
}) {
  const fr = lang === "fr";
  const [expanded, setExpanded] = React.useState(false);
  const shown = expanded ? actions : actions.slice(0, ACTION_LIMIT);
  const remaining = actions.length - ACTION_LIMIT;
  return (
    <section className="pilot-panel pilot-actions" aria-labelledby="ck-actions-title">
      <header className="pilot-panel-head">
        <div>
          <p className="pilot-eyebrow">{fr ? "Actions prioritaires" : "إجراءات ذات أولوية"}</p>
          <h2 id="ck-actions-title" tabIndex={-1}>
            {fr ? `${formatCount(actions.length)} ${actions.length > 1 ? "actions" : "action"}` : `${formatCount(actions.length)} إجراءات`}
          </h2>
        </div>
      </header>
      {partial && <p className="pilot-notice" role="status">{fr ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}</p>}
      {actions.length === 0 ? (
        <div className="pilot-empty"><strong>{fr ? "Rien d’urgent" : "لا شيء عاجل"}</strong><span>{fr ? "Aucune action en attente." : "لا توجد إجراءات معلقة."}</span></div>
      ) : (
        <ol className="pilot-action-list">
          {shown.map(item => {
            const verb = item.actionLabel ? t(item.actionLabel, lang) : FALLBACK_VERB[item.kind] ? t(FALLBACK_VERB[item.kind]!, lang) : (fr ? "Ouvrir" : "فتح");
            const title = isolatePlates(localized(item.title, lang));
            return (
              <li key={item.id} className="pilot-action" data-severity={item.severity}>
                {/* Ligne entière cliquable : bouton étiré sous le contenu. */}
                <button type="button" className="pilot-row-hit" onClick={() => onAction(item)} aria-label={`${title} — ${verb}`} />
                <span className="pilot-sev" aria-hidden="true" />
                <div className="pilot-action-copy">
                  <span className="pilot-action-meta">{t(SEVERITY_LABEL[item.severity], lang)}</span>
                  <strong>{title}</strong>
                  <span className="pilot-action-detail">{isolatePlates(localized(item.detail, lang))}</span>
                </div>
                <div className="pilot-action-side">
                  {item.amount != null && <span className="pilot-amount" dir="ltr">{formatMAD(item.amount)}</span>}
                  <button type="button" className="pilot-btn" onClick={() => onAction(item)}>{verb}</button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {remaining > 0 && (
        <button type="button" className="pilot-more" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
          {expanded ? (fr ? "Réduire la liste" : "تقليص القائمة")
            : fr ? `Afficher les ${formatCount(remaining)} actions restantes` : `عرض ${formatCount(remaining)} إجراءات متبقية`}
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  MOUVEMENTS DU JOUR                                                */
/* ------------------------------------------------------------------ */
type MoveTab = "all" | "departures" | "returns" | "late";
const TONE_ROLE: Record<string, string> = { danger: "danger", warning: "warning", info: "info", success: "success", neutral: "neutral", brand: "neutral" };

export function PilotMovements({ snapshot, lang, onRow, onAll }: {
  snapshot: DashboardSnapshot; lang: Locale; onRow: (row: MovementRow) => void; onAll?: () => void;
}) {
  const fr = lang === "fr";
  const [tab, setTab] = React.useState<MoveTab>("all");
  const controlsId = React.useId();
  const { departures, returns } = snapshot.movements;
  const todayReturns = returns.filter(r => r.offsetDays === 0);
  const late = returns.filter(r => r.offsetDays < 0);
  const lists: Record<MoveTab, MovementRow[]> = {
    all: [...late, ...departures, ...todayReturns],
    departures, returns: todayReturns, late,
  };
  const rows = [...lists[tab]].sort((a, b) => (a.offsetDays < 0 ? -1 : 0) - (b.offsetDays < 0 ? -1 : 0) || a.at.localeCompare(b.at));
  const tabs: { id: MoveTab; label: L }[] = [
    { id: "all", label: { fr: "Tous", ar: "الكل" } },
    { id: "departures", label: { fr: "Départs", ar: "المغادرات" } },
    { id: "returns", label: { fr: "Retours", ar: "العودات" } },
    { id: "late", label: { fr: "Retards", ar: "التأخيرات" } },
  ];
  const empty: Record<MoveTab, L> = {
    all: { fr: "Aucun mouvement aujourd’hui", ar: "لا توجد حركات اليوم" },
    departures: { fr: "Aucun départ aujourd’hui", ar: "لا توجد مغادرات اليوم" },
    returns: { fr: "Aucun retour aujourd’hui", ar: "لا توجد عودات اليوم" },
    late: { fr: "Aucun retour en retard", ar: "لا توجد عودات متأخرة" },
  };
  const time = new Intl.DateTimeFormat("fr-MA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" });
  const hourOf = (iso: string) => {
    const [h, m] = time.format(new Date(iso)).split(":").map(Number);
    return h + m / 60;
  };
  const todayEvents = [...departures, ...todayReturns];
  const nowHour = hourOf(snapshot.now);

  return (
    <section className="pilot-panel pilot-moves" aria-labelledby="ck-activity-title">
      <header className="pilot-panel-head">
        <div>
          <p className="pilot-eyebrow">{fr ? "Aujourd’hui" : "اليوم"}</p>
          <h2 id="ck-activity-title" tabIndex={-1}>{fr ? "Mouvements du jour" : "حركات اليوم"}</h2>
        </div>
        {onAll && <button type="button" className="pilot-link" onClick={onAll}>{fr ? "Réservations" : "الحجوزات"}<ArrowRight size={16} className="pilot-dir" aria-hidden="true" /></button>}
      </header>
      {/* Frise 24 h : un marqueur par mouvement du jour, trait « maintenant ».
          Axe logique : 00h à droite en arabe (RTL), chiffres latins conservés. */}
      <div className="pilot-frieze" role="img"
        aria-label={fr ? `${todayEvents.length} mouvements prévus aujourd’hui` : `${todayEvents.length} حركات مبرمجة اليوم`}>
        {[0, 6, 12, 18, 24].map(h => <span key={h} className="pilot-frieze-tick" style={{ insetInlineStart: `${h / 24 * 100}%` }}>{String(h).padStart(2, "0")}h</span>)}
        <i className="pilot-frieze-now" style={{ insetInlineStart: `${nowHour / 24 * 100}%` }} />
        {todayEvents.map(e => <b key={`${e.kind}:${e.id}`} data-kind={e.kind} style={{ insetInlineStart: `${hourOf(e.at) / 24 * 100}%` }} />)}
      </div>
      <div className="pilot-tabs" role="tablist" aria-label={fr ? "Filtrer les mouvements" : "تصفية الحركات"}>
        {tabs.map(x => (
          <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} aria-controls={controlsId} onClick={() => setTab(x.id)}>
            {t(x.label, lang)} <span className="pilot-count" dir="ltr">{lists[x.id].length}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="pilot-empty" role="tabpanel" id={controlsId}><strong>{t(empty[tab], lang)}</strong></div>
      ) : (
        <ol className="pilot-move-list" role="tabpanel" id={controlsId}>
          {rows.map(row => {
            const isLate = row.offsetDays < 0;
            const wa = whatsappLink(row, lang);
            return (
              <li key={`${row.kind}:${row.id}`} className="pilot-move">
                <button type="button" className="pilot-row-hit" onClick={() => onRow(row)}
                  aria-label={`${row.vehicle} · ${row.client} · ${t(row.status.label, lang)}`} />
                <time className="pilot-move-time" dateTime={row.at} dir="ltr">{isLate ? row.lateLabel : time.format(new Date(row.at))}</time>
                <span className="pilot-thumb" aria-hidden="true"><CarFront size={18} /></span>
                <div className="pilot-move-copy">
                  <strong>{row.vehicle} <MoroccanPlate plate={row.plate} size="sm" /></strong>
                  <span><bdi>{row.client}</bdi>{row.balance ? <> · <span className="pilot-amount" dir="ltr">{formatMAD(row.balance)}</span></> : null}</span>
                </div>
                <span className="pilot-badge" data-role={TONE_ROLE[row.status.tone]}>{t(row.status.label, lang)}</span>
                <div className="pilot-move-contact">
                  {row.phone && <a className="pilot-icon-btn" href={`tel:${row.phone.replace(/\s/g, "")}`}
                    aria-label={fr ? `Appeler ${row.client}` : `الاتصال بـ ${row.client}`}><Phone size={16} aria-hidden="true" /></a>}
                  {wa && <a className="pilot-icon-btn pilot-wa" href={wa} target="_blank" rel="noreferrer"
                    aria-label={fr ? `Écrire à ${row.client} sur WhatsApp` : `مراسلة ${row.client} عبر واتساب`}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2.1.7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>
                  </a>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

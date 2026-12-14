"use client";

/* ============================================================
   CENTRE DE PILOTAGE — haut de page (refonte premium, phase 2)
   ------------------------------------------------------------
   · une seule navigation (la sidebar) : plus de menu d'ancres dans
     le hero ni de barre d'onglets ;
   · hero compact (≤ 120 px), seule surface sombre de la page ;
   · 4 KPI au même gabarit ;
   · deux colonnes 7/5 : actions prioritaires / mouvements du jour.
   Toutes les valeurs viennent du snapshot : aucune n'est recalculée
   ici sauf les comptages d'affichage (N restantes, compteurs d'onglets).
   ============================================================ */

import * as React from "react";
import { ArrowRight, CarFront, ChartNoAxesCombined, ChevronDown, Gauge, Phone, RefreshCw, Plus, Wallet } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ActionItemData, DashboardSnapshot, KpiData, Locale, MovementRow, PlanningRow } from "@/lib/cockpit/dashboard-types";
import { formatCount, formatMAD, formatPct, formatSigned, greetingFirst, localized, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import { FLEET_STATUS_COLOR, FLEET_STATUS_LABEL, orderedFleet } from "@/lib/cockpit/fleet-rules";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";
import { LedgerSeal } from "../operations-instruments";
import { MoroccanPlate, isolatePlates } from "./moroccan-plate";
import { CountUp } from "./count-up";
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
function MiniSpark({ points, label }: { points: number[]; label: string }) {
  if (points.length < 2) return null;
  const w = 72, h = 24, max = Math.max(...points), min = Math.min(...points), span = max - min || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${(i * w / (points.length - 1)).toFixed(1)},${(h - 2 - (p - min) / span * (h - 4)).toFixed(1)}`).join(" ");
  return <svg className="pilot-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}><path d={d} /></svg>;
}

// Autorise le passage de l’unité à la ligne sur mobile, sans séparer les milliers.
const formatKpiMAD = (amount: number) => formatMAD(amount).replace(/\u00a0MAD$/, " MAD");

const KPI_ICONS = { available: CarFront, occupancy: Gauge, revenue: ChartNoAxesCombined, collect: Wallet };

function KpiCard({ id, label, value, context, foot, children }: {
  id: keyof typeof KPI_ICONS; label: string; value: React.ReactNode; context?: React.ReactNode; foot?: React.ReactNode; children?: React.ReactNode;
}) {
  const Icon = KPI_ICONS[id];
  return (
    <article className="pilot-kpi" data-kpi={id} aria-labelledby={`pilot-kpi-${id}`}>
      <div className="pilot-kpi-cover">
        <header className="pilot-kpi-head"><h3 id={`pilot-kpi-${id}`} className="pilot-eyebrow">{label}</h3><span className="pilot-kpi-icon"><Icon size={17} aria-hidden="true" /></span></header>
        <p className="pilot-kpi-value">{value}</p>
      </div>
      {(context || children || foot) && <div className="pilot-kpi-details">
        <span className="pilot-kpi-details-label" aria-hidden="true">{label}</span>
        {context && <p className="pilot-kpi-context">{context}</p>}
        {children}
        {foot && <div className="pilot-kpi-foot">{foot}</div>}
      </div>}
    </article>
  );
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

export function PilotKpis({ snapshot, lang, onFleetStatus, onBill, onCollections, onAvailability, onAvailabilitySearch }: {
  snapshot: DashboardSnapshot; lang: Locale;
  onFleetStatus?: (status: "rented" | "reserved" | "available" | "maintenance" | "out") => void;
  onBill?: () => void;
  onCollections?: (scope: CollectionFilter) => void;
  onAvailability?: (dayKey: string) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
}) {
  const fr = lang === "fr";
  const now = new Date(snapshot.now);
  const today = jourCivilMaroc(now);
  const kpi = (id: KpiData["id"]) => snapshot.kpis.find(k => k.id === id);
  const available = kpi("available"), occupancy = kpi("occupancy"), revenue = kpi("revenue"), unpaid = kpi("unpaid");
  const fleet = orderedFleet(snapshot.fleet);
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
  const deltaTone = revenue?.delta == null || dayOfMonth < 10 ? "neutral" : revenue.delta >= 0 ? "success" : "danger";
  const unbilled = snapshot.unbilledReservations;
  const overdue = snapshot.overdueInvoices;
  const fleetKnown = !snapshot.warnings?.includes("fleet");
  const last7 = (points?: number[] | null) => (points ?? []).slice(-7);

  return (
    <section className="pilot-kpis" aria-label={fr ? "Indicateurs clés" : "المؤشرات الرئيسية"}>
      <KpiCard id="available" label={fr ? "Disponibles" : "المتاحة"}
        value={available && fleetKnown ? <span dir="ltr"><CountUp value={available.value} /><span className="pilot-kpi-of">/{formatCount(total)}</span></span> : "—"}
        foot={onAvailabilitySearch ? <DateAvailability today={cleJour(today)} lang={lang} onApply={onAvailabilitySearch} /> : free != null ? <label className="pilot-free-on">
          <span>{fr ? "Libres le" : "متاحة يوم"}</span>
          <select value={day} onChange={e => { const d = Number(e.target.value); setDay(d); onAvailability?.(cleJour(days[d])); }}
            aria-label={fr ? "Choisir la date" : "اختيار التاريخ"}>
            {days.map((d, i) => <option key={i} value={i}>{i === 0 ? (fr ? "aujourd’hui" : "اليوم") : dayFmt.format(new Date(`${cleJour(d)}T12:00:00Z`))}</option>)}
          </select>
          <span className="pilot-free-on-n"><b dir="ltr">{formatCount(free)}</b> {fr ? (free > 1 ? "véhicules" : "véhicule") : "مركبة"}</span>
        </label> : undefined}>
        {fleetKnown && <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="pilot-fleet-trigger"
              aria-label={`${fr ? "Répartition du parc" : "توزيع الأسطول"} : ${fleet.map(f => `${t(FLEET_STATUS_LABEL[f.id], lang)} : ${formatCount(f.count)}`).join(", ")}`}>
              <ChevronDown className="pilot-fleet-chevron" size={15} aria-hidden="true" />
              <span className="pilot-fleet-bar" aria-hidden="true">
                {fleet.filter(f => f.count > 0).map(f => <i key={f.id} style={{ flexGrow: f.count, background: FLEET_STATUS_COLOR[f.id] }} />)}
              </span>
              <span className="pilot-fleet-summary" aria-hidden="true">
                {fleet.filter(f => f.count > 0).map(f => <span key={f.id}>
                  <i style={{ background: FLEET_STATUS_COLOR[f.id] }} />{t(FLEET_STATUS_LABEL[f.id], lang)} <b dir="ltr">{formatCount(f.count)}</b>
                </span>)}
              </span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" dir={fr ? "ltr" : "rtl"} className="pilot-fleet-popover">
            <p>{fr ? "Répartition du parc" : "توزيع الأسطول"}</p>
            {fleet.map(f => <button key={f.id} type="button" className="distribution-option"
              onClick={() => onFleetStatus?.(f.id)} disabled={!onFleetStatus}>
              <i style={{ background: FLEET_STATUS_COLOR[f.id] }} aria-hidden="true" />
              <span>{t(FLEET_STATUS_LABEL[f.id], lang)}</span><b dir="ltr">{formatCount(f.count)}</b>
            </button>)}
          </PopoverContent>
        </Popover>}
      </KpiCard>

      <KpiCard id="occupancy" label={fr ? "Taux d’occupation" : "نسبة الإشغال"}
        value={occupancy ? <span dir="ltr"><CountUp value={occupancy.value} format={formatPct} /></span> : "—"}
        context={occupancy?.occupiedCount != null && occupancy.usableVehicles != null
          ? (fr ? `${formatCount(occupancy.occupiedCount)} loués sur ${formatCount(occupancy.usableVehicles)} utilisables`
            : `${formatCount(occupancy.occupiedCount)} مكتراة من ${formatCount(occupancy.usableVehicles)} قابلة للاستعمال`)
          : occupancy?.compareLabel ? t(occupancy.compareLabel, lang) : undefined}
        foot={<>
          <span className="pilot-kpi-note">{fr ? "Hors véhicules immobilisés" : "دون المركبات المتوقفة"}</span>
          {occupancy?.spark && <MiniSpark points={last7(occupancy.spark)} label={fr ? "Tendance sur 7 jours" : "المنحى على 7 أيام"} />}
        </>} />

      <KpiCard id="revenue" label={fr ? "CA du mois (TTC)" : "رقم معاملات الشهر (شامل الضريبة)"}
        value={revenue ? <span dir="ltr"><CountUp value={revenue.value} format={formatKpiMAD} /></span> : "—"}
        context={revenue?.compareLabel ? t(revenue.compareLabel, lang) : undefined}
        foot={<>
          {revenue?.delta != null && <span className="pilot-delta" data-tone={deltaTone} dir="ltr">{formatSigned(revenue.delta, revenue.deltaUnit ?? "pct")}</span>}
          {revenue?.delta != null && dayOfMonth < 10 && <span className="pilot-kpi-note">{fr ? "Mois trop récent pour conclure" : "الشهر حديث جدًا للحكم"}</span>}
          {revenue?.spark && <MiniSpark points={last7(revenue.spark)} label={fr ? "CA des 7 derniers jours" : "رقم معاملات آخر 7 أيام"} />}
        </>} />

      <KpiCard id="collect" label={fr ? "Factures à encaisser" : "فواتير للتحصيل"}
        value={unpaid ? <span dir="ltr"><CountUp value={unpaid.value} format={formatKpiMAD} /></span> : "—"}>
        {onCollections && unpaid && <button type="button" className="pilot-collection-link"
          onClick={() => onCollections("outstanding")}>{fr
            ? `Voir les factures à encaisser (${formatCount(unpaid.unpaidCount ?? 0)})`
            : `عرض فواتير التحصيل (${formatCount(unpaid.unpaidCount ?? 0)})`}</button>}
        {(overdue || snapshot.warnings?.includes("kpis.overdueInvoices")) && <CollectionRow
          label={fr ? "Dont factures en retard" : "منها فواتير متأخرة"}
          value={overdue?.amount}
          actionLabel={fr ? "Voir les factures en retard" : "عرض الفواتير المتأخرة"}
          onOpen={overdue && overdue.count > 0 && onCollections ? () => onCollections("overdue") : undefined}
        />}
        {(unbilled || snapshot.warnings?.includes("kpis.unbilledReservations")) && <CollectionRow
          label={fr ? "À facturer · solde des dossiers" : "للفوترة · رصيد الملفات"}
          value={unbilled?.amount}
          actionLabel={fr ? `Voir les ${formatCount(unbilled?.count ?? 0)} dossiers à facturer` : `عرض ${formatCount(unbilled?.count ?? 0)} ملفات للفوترة`}
          onOpen={unbilled && unbilled.count > 0 ? onBill : undefined}
        />}
      </KpiCard>
    </section>
  );
}

function CollectionRow({ label, value, actionLabel, onOpen }: {
  label: string; value?: number; actionLabel: string; onOpen?: () => void;
}) {
  const content = <><span>{label}</span><strong><bdi>{value === undefined ? "—" : formatKpiMAD(value)}</bdi></strong></>;
  return onOpen ? <button type="button" className="pilot-collection-row" aria-label={actionLabel}
    onClick={onOpen}>{content}<ArrowRight size={14} className="pilot-dir" aria-hidden="true" /></button>
    : <div className="pilot-collection-row">{content}</div>;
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

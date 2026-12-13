"use client";

import type { CockpitDestination } from "./cockpit-app";
import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { CaretRight } from "@phosphor-icons/react";
import { CalendarDays, ChartNoAxesColumnIncreasing, ChevronDown, ChevronRight, Clock3, MessageCircle, Phone, RotateCcw, Search, UserRound, X, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PlateBadge } from "./ck-primitives";
import { DashboardReservationPlanning } from "./dashboard-reservation-planning";
import { ACTION_PROBLEM, PRIORITY_LABEL, ActionItem, FleetSplit, KpiBand, actionTiming, formatMovementAge } from "./dashboard-components";
import { MovementScale, CollectionStatement } from "./operations-instruments";
import { PeriodComparison } from "./reading-charts";
import { DailyRevenue } from "./daily-revenue";
import { WorkspaceIndex } from "./workspace-index";
import "./workspace.css";
import "./pilot/pilot.css";
import "./operational-panels.css";
import { PilotKpis } from "./pilot/pilot-top";
import { FinanceSummary } from "./finance-summary";
import { dashboardAttention } from "@/lib/cockpit/dashboard-attention";
import { AttentionBrief } from "./attention-brief";
import { DispatchHero } from "./dispatch-hero";
import { BillingQueue } from "./billing-queue";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { ajouterJours, cleJour, dateDuJourMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import type {
  ActionItemData,
  ActionKind,
  DashboardPeriodKey,
  DashboardSnapshot,
  FleetSlice,
  Locale,
  MovementRow,
} from "@/lib/cockpit/dashboard-types";
import { dashboardPeriod, parseDashboardPeriod } from "@/lib/cockpit/dashboard-period";
import {
  updateDashboardUrl,
  useDashboardUrl,
  type DashboardActionFilter,
  type DashboardMovementTab,
} from "@/lib/cockpit/dashboard-url";
import {
  formatCount,
  formatMAD,
  localized,
  sortActions,
  splitClientName,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

const ACTION_CATEGORIES: readonly { id: DashboardActionFilter; label: Record<Locale, string>; kinds?: ActionKind[] }[] = [
  { id: "critical", label: { fr: "Critiques", ar: "حرجة" } },
  { id: "late", label: { fr: "Départs et retours", ar: "الانطلاق والإرجاع" }, kinds: ["late_departure", "late_return"] },
  { id: "unpaid", label: { fr: "Impayés", ar: "غير مؤداة" }, kinds: ["unpaid"] },
  { id: "due", label: { fr: "Conformité", ar: "الامتثال" }, kinds: ["document", "infraction", "claim"] },
  { id: "maintenance", label: { fr: "Atelier", ar: "الورشة" }, kinds: ["maintenance"] },
];

const ACTION_URGENCIES: readonly { id: DashboardActionFilter; label: Record<Locale, string> }[] = [
  { id: "all", label: { fr: "Tous", ar: "الكل" } },
  { id: "urgent", label: { fr: "Urgents", ar: "عاجلة" } },
  { id: "watch", label: { fr: "À surveiller", ar: "للمتابعة" } },
];

function matchesAction(item: ActionItemData, filter: string) {
  if (filter === "all") return true;
  if (filter === "urgent") return item.severity !== "medium";
  if (filter === "watch") return item.severity === "medium";
  if (filter === "critical") return item.severity === "critical";
  return ACTION_CATEGORIES.some((category) => category.id === filter && category.kinds?.includes(item.kind));
}

const MOVEMENT_TABS = {
  timeline: { fr: "Chronologie", ar: "التسلسل الزمني" },
  departures: { fr: "Départs", ar: "المغادرات" },
  returns: { fr: "Retours", ar: "العودات" },
  overdueReturns: { fr: "Retards antérieurs", ar: "الإرجاعات المتأخرة" },
};
type MovementTab = DashboardMovementTab;
const movementTabs = Object.keys(MOVEMENT_TABS) as MovementTab[];

const ACTION_LIMIT = 2;
const MOVEMENT_LIMIT = 6;
const PERIOD_KEYS: DashboardPeriodKey[] = ["month", "previous", "week"];

function focusRegisterAction(list: HTMLUListElement | null, actionId: string) {
  const row = Array.from(list?.children ?? []).find((element) => element.getAttribute("data-action-id") === actionId);
  const button = row?.querySelector<HTMLButtonElement>(".ops-ticket-open");
  if (!button) return false;
  button.focus({ preventScroll: true });
  button.scrollIntoView({ block: "center", behavior: "instant" });
  return true;
}

export function CockpitDashboard({
  snapshot,
  lang,
  loading,
  error,
  financeDetail, onFinances, onSummary,
  onRetry,
  onNewReservation,
  onNavigate,
  onAction,
  canNavigate,
  onFleetStatus,
  onAvailabilitySearch,
  onMovementAction, onOpenReservation,
  onRefresh,
  stale,
  refreshing,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  loading?: boolean;
  error?: boolean;
  financeDetail?: boolean; onFinances: () => void; onSummary: () => void;
  onRetry?: () => void;
  onNewReservation?: () => void;
  /** Création pré-remplie depuis le planning (véhicule + dates). */
  onReserveVehicle?: (vehicleId: string, dates: AvailabilityDates) => void;
  onNavigate: (tab: string, destination?: CockpitDestination) => void;
  onAction: (item: ActionItemData) => void;
  canNavigate: (tab: string) => boolean;
  onFleetStatus: (status: FleetSlice["id"]) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
  onMovementAction: (row: MovementRow) => void;
  onOpenReservation: (id: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  stale?: boolean;
}) {
  const urlState = useDashboardUrl();
  const movementTab = urlState.movements;
  const todayOnly = urlState.today;
  const actionTab = urlState.actions;
  const [hoveredMovement, setHoveredMovement] = React.useState<MovementRow>();
  const [focusedMovement, setFocusedMovement] = React.useState<MovementRow>();
  const [actionQuery, setActionQuery] = React.useState("");
  const [movementQuery, setMovementQuery] = React.useState("");
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const [movementsExpanded, setMovementsExpanded] = React.useState(false);
  const [billing, setBilling] = React.useState(false);
  const billingReturnFocus = React.useRef<HTMLElement | null>(null);
  const actionListRef = React.useRef<HTMLUListElement>(null);
  const pendingActionFocus = React.useRef<string>(null);
  const actionSearchRef = React.useRef<HTMLInputElement>(null);
  const actionFiltersRef = React.useRef<HTMLDetailsElement>(null);
  const movementSearchRef = React.useRef<HTMLInputElement>(null);
  const now = React.useMemo(() => new Date(snapshot.now), [snapshot.now]);

  const periodKey = parseDashboardPeriod(snapshot.period.key ?? null);
  const periodLabels = React.useMemo(
    () => PERIOD_KEYS.map((key) => ({ key, label: dashboardPeriod(now, key).period.label[lang] })),
    [now, lang],
  );
  const revenue = snapshot.kpis.find((kpi) => kpi.id === "revenue");
  const revenueCompare = revenue?.compareLabel;

  const actions = React.useMemo(() => sortActions(snapshot.actions), [snapshot.actions]);
  const { returns, departures } = snapshot.movements;

  const normalizedActionQuery = normalizeSearch(actionQuery);
  const filteredActions = actions.filter((item) => {
    if (!matchesAction(item, actionTab)) return false;
    if (!normalizedActionQuery) return true;
    const haystack = normalizeSearch(
      [
        localized(item.title, lang),
        localized(item.detail, lang),
        ACTION_PROBLEM[item.kind][lang],
        PRIORITY_LABEL[item.severity][lang],
        actionTiming(item, lang) ?? "",
        item.amount != null ? String(item.amount) : "",
        item.kind,
      ].join(" "),
    );
    return haystack.includes(normalizedActionQuery);
  });
  const hasActiveActionFilters = actionTab !== "all" || normalizedActionQuery.length > 0;
  const category = ACTION_CATEGORIES.find((option) => option.id === actionTab);
  const actionCount = (filter: string) => formatCount(actions.filter((item) => matchesAction(item, filter)).length);
  const hasActionWarning = snapshot.warnings?.some((key) => key.startsWith("actions."));
  const canSeeMovements = canNavigate("reservations");
  const includesOverdue = movementTab === "overdueReturns" || (!todayOnly && movementTab !== "departures");
  const hasMovementWarning = snapshot.warnings?.some(
    (key) =>
      (key === "movements.departures" && (movementTab === "departures" || movementTab === "timeline")) ||
      (key === "movements.returns" && (movementTab === "returns" || movementTab === "timeline")) ||
      (key === "movements.overdueReturns" && includesOverdue),
  );
  const overdueRows = returns.filter((row) => row.offsetDays < 0).sort((a, b) => a.at.localeCompare(b.at));
  const todayReturns = returns.filter((row) => row.offsetDays === 0);
  const todayRows = (
    movementTab === "timeline"
      ? [...departures, ...todayReturns]
      : movementTab === "returns"
        ? [...todayReturns]
        : movementTab === "departures"
          ? [...departures]
          : []
  ).sort((a, b) => a.at.localeCompare(b.at));
  const baseMovements = includesOverdue ? [...todayRows, ...overdueRows] : todayRows;
  const normalizedMovementQuery = normalizeSearch(movementQuery);
  const movements = normalizedMovementQuery
    ? baseMovements.filter((row) =>
        normalizeSearch(
          [row.vehicle, row.plate, row.client, tr(row.status.label, lang), row.lateLabel ?? ""].join(" "),
        ).includes(normalizedMovementQuery),
      )
    : baseMovements;
  const movementTabCounts: Record<MovementTab, number> = {
    timeline: departures.length + todayReturns.length + (todayOnly ? 0 : overdueRows.length),
    departures: departures.length,
    returns: todayReturns.length + (todayOnly ? 0 : overdueRows.length),
    overdueReturns: overdueRows.length,
  };
  const hasActiveMovementFilters =
    movementTab !== "timeline" || !todayOnly || normalizedMovementQuery.length > 0;
  const totalAvailableMovements = departures.length + returns.length;

  const dayCounts = snapshot.todayCounts;
  const expectedToday =
    movementTab === "departures"
      ? dayCounts?.departures
      : movementTab === "returns"
        ? dayCounts?.returns
        : movementTab === "timeline" && dayCounts?.departures != null && dayCounts.returns != null
          ? dayCounts.departures + dayCounts.returns
          : null;
  const partialToday = expectedToday != null && expectedToday > todayRows.length;
  const overdue = snapshot.kpis.find((kpi) => kpi.id === "active")?.overdueCount;
  const partialOverdue = includesOverdue && overdue != null && overdue > overdueRows.length;
  const hasPerformance = snapshot.kpis.some((kpi) => kpi.id !== "available" && kpi.id !== "occupancy");

  const selectActionTab = (tab: DashboardActionFilter) => {
    if (tab === actionTab) return;
    updateDashboardUrl({ actions: tab }, { replace: true });
    setActionsExpanded(false);
  };
  const resetActionFilters = () => {
    setActionQuery("");
    setActionsExpanded(false);
    updateDashboardUrl({ actions: "all" }, { replace: true });
    if (actionFiltersRef.current) actionFiltersRef.current.open = true;
    actionSearchRef.current?.focus();
  };
  React.useEffect(() => {
    if (pendingActionFocus.current && focusRegisterAction(actionListRef.current, pendingActionFocus.current)) {
      pendingActionFocus.current = null;
    }
  }, [actionTab, actionQuery, actionsExpanded]);

  const locateAction = (item: ActionItemData) => {
    if (focusRegisterAction(actionListRef.current, item.id)) return;
    // La recherche ou un filtre peut masquer le premier dossier de la file.
    pendingActionFocus.current = item.id;
    setActionQuery("");
    if (!matchesAction(item, actionTab)) selectActionTab("all");
    setActionsExpanded(true);
  };

  const selectMovementTab = (tab: MovementTab) => {
    if (tab === movementTab) return;
    setHoveredMovement(undefined);
    setFocusedMovement(undefined);
    updateDashboardUrl({ movements: tab }, { replace: true });
    setMovementsExpanded(false);
  };
  const setTodayOnly = (checked: boolean) => {
    updateDashboardUrl({ today: checked }, { replace: true });
    setMovementsExpanded(false);
  };
  const resetMovementFilters = () => {
    setMovementQuery("");
    setHoveredMovement(undefined);
    setFocusedMovement(undefined);
    setMovementsExpanded(false);
    updateDashboardUrl({ movements: "timeline", today: true }, { replace: true });
    (movementSearchRef.current ?? document.getElementById("ck-tab-timeline"))?.focus();
  };

  const today = jourCivilMaroc(now);
  const todayKey = cleJour(today);
  const yesterdayKey = cleJour(ajouterJours(today, -1));
  const movementDate = new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Casablanca",
  });
  const dayKey = (row: MovementRow) => cleJour(jourCivilMaroc(new Date(row.at)));

  const renderMovements = (items: MovementRow[], previous?: MovementRow) => (
    <ol className="rb-timeline">
      {items.map((row, index) => {
        const before = items[index - 1] ?? previous;
        const key = dayKey(row);
        return (
          <React.Fragment key={`${row.kind}:${row.id}`}>
            {(!before || dayKey(before) !== key) && (
              <li className="rb-timeline-day">
                <h3>
                  {key === todayKey ? (
                    lang === "fr" ? "Aujourd’hui" : "اليوم"
                  ) : key === yesterdayKey ? (
                    lang === "fr" ? "Hier" : "أمس"
                  ) : (
                    <time dateTime={key}>{movementDate.format(new Date(row.at))}</time>
                  )}
                </h3>
              </li>
            )}
            <ActivityRow row={row} lang={lang} onAction={onMovementAction} />
          </React.Fragment>
        );
      })}
    </ol>
  );

  const invoiceRows = actions
    .filter((action) => action.kind === "unpaid")
    .sort((a, b) => (a.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER) - (b.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER));
  const isLive = snapshot.source === "live";

  const attention = dashboardAttention(snapshot, canSeeMovements);
  const linkedReturn = attention && "action" in attention && attention.action.kind === "late_return"
    ? returns.find(row => `ret-${row.id}` === attention.action.id)
    : undefined;
  const hero = <DispatchHero snapshot={snapshot} lang={lang} onNew={onNewReservation}
    onRefresh={onRefresh ?? (error ? onRetry : undefined) ?? (isLive ? undefined : () => window.location.reload())}
    pending={loading || refreshing} stale={stale} loading={loading} error={error} showMovements={canSeeMovements}
    attention={!loading && !error && attention ? <AttentionBrief attention={attention} linkedReturn={linkedReturn} lang={lang} canNavigate={canNavigate} onLocateAction={locateAction} onMovement={onMovementAction} /> : undefined}
    onMovement={(movement) => {
      setMovementQuery("");
      setMovementsExpanded(false);
      updateDashboardUrl({ movements: movement, today: true }, { replace: true });
      const heading = document.getElementById("ck-activity-title");
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }} />;

  if (loading) {
    return (
      <div className="rb-dashboard pilot-root" aria-busy="true">
        {hero}
        {/* Skeletons au gabarit exact de la page chargée (4 KPI, colonnes 7/5,
            résumé finances) : aucun saut de mise en page à l'arrivée des données. */}
        <div className="pilot-kpis" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <div className="pilot-kpi pilot-skeleton-card" key={index}>
              <div className="pilot-kpi-cover">
                <div className="pilot-kpi-head"><Skeleton className="h-3 w-24" /><Skeleton className="size-8 rounded-lg" /></div>
                <Skeleton className="h-10 w-32" />
              </div>
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
        <div className="pilot-columns" aria-hidden="true">
          {[3, 2].map((rows, column) => (
            <div className="pilot-panel space-y-3" key={column}>
              <Skeleton className="h-6 w-44" />
              {Array.from({ length: rows }, (_, row) => <Skeleton className="h-14 w-full" key={row} />)}
            </div>
          ))}
        </div>
        <div className="pilot-panel space-y-3" aria-hidden="true">
          <Skeleton className="h-6 w-52" />
          <Skeleton className="h-40 w-full" />
        </div>
        <p className="sr-only" role="status">{lang === "fr" ? "Chargement du tableau de bord…" : "جارٍ تحميل لوحة التحكم…"}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rb-dashboard pilot-root">
        {hero}
        <div className="ops-error" role="alert"><ErrorState
          title={lang === "fr" ? "Le tableau de bord n’a pas pu se charger" : "تعذّر تحميل لوحة التحكم"}
          hint={
            lang === "fr"
              ? "Les données n’ont pas été reçues. Aucune saisie n’est perdue : réessaie, ou ouvre directement Réservations."
              : "لم تصل البيانات. لم يُفقد أي شيء."
          }
          onRetry={onRetry}
          retryLabel={lang === "fr" ? "Réessayer" : "إعادة المحاولة"}
        /></div>
      </div>
    );
  }

  if (financeDetail) return <div className="rb-dashboard"><button className="metric-link" onClick={onSummary}>{lang === "fr" ? "Retour au centre de pilotage" : "العودة إلى مركز القيادة"}</button>{<div className="desk-finance" data-desk-target={hasPerformance ? "ck-kpi-title" : "ck-collections-title"}>
            {hasPerformance && (
              <section className="rb-panel rb-panel-analytical finance-report" aria-labelledby="ck-kpi-title">
                <header className="rb-panel-header">
                  <div className="min-w-0">
                    <span className="instrument-caption finance-caption">{lang === "fr" ? "Relevé de période" : "بيان الفترة"}</span>
                    <h2 id="ck-kpi-title" tabIndex={-1} className="rb-panel-title">
                      <button
                        type="button"
                        disabled={!canNavigate("reservations")}
                        onClick={() => onNavigate("reservations")}
                        className="hover:text-[var(--rb-brand)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rb-brand)] rounded"
                      >
                        {lang === "fr" ? "Performance & Finances" : "الأداء والمالية"}
                      </button>
                    </h2>
                    <p className="rb-panel-subtitle">
                      {tr(snapshot.period.label, lang)}{revenueCompare && <> · {tr(revenueCompare, lang)}</>}
                    </p>
                  </div>

                  <div className="rb-period-switch" role="group" aria-label={lang === "fr" ? "Période" : "الفترة"}>
                    {periodLabels.map(({ key, label }) => (
                      <button
                        key={key}
                        type="button"
                        className="rb-period-btn"
                        onClick={() => updateDashboardUrl({ period: key })}
                        aria-pressed={key === periodKey}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </header>

                <KpiBand
                  kpis={snapshot.kpis.filter((kpi) => kpi.id !== "available" && kpi.id !== "occupancy")}
                  afterRevenue={<>
                    {revenue?.spark && revenue.spark.length > 1 && (
                      <DailyRevenue key={snapshot.period.from} values={revenue.spark} start={snapshot.period.from} lang={lang} />
                    )}
                    {revenue && revenue.prevTotal != null && (
                      <PeriodComparison lang={lang} rows={[
                        { label: tr(snapshot.period.label, lang), amount: revenue.value },
                        { label: revenueCompare ? tr(revenueCompare, lang) : lang === "fr" ? "Période précédente" : "الفترة السابقة", amount: revenue.prevTotal },
                      ]}/>
                    )}
                  </>}
                  lang={lang}
                  refreshing={refreshing}
                  onNavigate={onNavigate}
                  canNavigate={canNavigate}
                />
              </section>
            )}

            {canNavigate("invoices") && <CollectionStatement
              rows={invoiceRows}
              listUnavailable={!!snapshot.warnings?.includes("actions.unpaid")}
              totalAmount={snapshot.kpis.find((kpi) => kpi.id === "unpaid")?.value}
              invoiceCount={snapshot.kpis.find((kpi) => kpi.id === "unpaid")?.unpaidCount}
              unbilledReservations={snapshot.unbilledReservations}
              lang={lang}
              onOpen={() => onNavigate("invoices", { kind: "collections", scope: "outstanding" })}
              onOpenUnbilled={canNavigate("reservations") ? () => onNavigate("reservations") : undefined}
              onAction={onAction}
            />}
          </div>}</div>;
  return (
    <div className="rb-dashboard pilot-root" data-hierarchy={attention?.kind ?? "calm"} aria-busy={refreshing || undefined}>
      {hero}
      {billing && <BillingQueue lang={lang} demo={snapshot.source === "demo"} onClose={(restoreFocus = true) => {
        setBilling(false);
        if (restoreFocus) requestAnimationFrame(() => {
          if (billingReturnFocus.current?.isConnected) billingReturnFocus.current.focus();
        });
      }} onOpen={onOpenReservation} />}
      <PilotKpis snapshot={snapshot} lang={lang}
        onFleetStatus={canNavigate("vehicles") ? onFleetStatus : undefined}
        onAvailabilitySearch={onAvailabilitySearch}
        onCollections={canNavigate("invoices") ? scope => onNavigate("invoices", { kind: "collections", scope }) : undefined}
        onBill={canNavigate("reservations") && canNavigate("invoices") ? () => {
          billingReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setBilling(true);
        } : undefined} />
      <div className="rb-grid-primary">
        <section aria-labelledby="ck-actions-title" className="rb-panel rb-panel-command">
          <header className="priority-head">
            <span className="module-hero-icon" aria-hidden="true"><Zap size={27} /></span>
            <div className="priority-mast">
              <div>
                <h2 id="ck-actions-title" tabIndex={-1}>{lang === "fr" ? "Actions prioritaires" : "إجراءات للمعالجة"}</h2>
                <p>{lang === "fr" ? "Vos actions essentielles pour aujourd’hui" : "إجراءاتك الأساسية لهذا اليوم"}</p>
              </div>
              <div className="priority-total" role="status">
                <strong dir="ltr">{formatCount(actions.length)}</strong>
                <span>{lang === "fr" ? "actions" : "إجراءات"}</span>
              </div>
            </div>
          </header>

          {hasActionWarning && (
            <p role="status" className="dispatch-data-notice mb-3">
              {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}
            </p>
          )}

          {actions.length > 0 && (
            <details className="priority-filter-disclosure" ref={actionFiltersRef}>
              <summary>{lang === "fr" ? "Filtres et recherche" : "الفلاتر والبحث"}<ChevronDown size={16} aria-hidden="true" /></summary>
              <div className="rb-action-toolbar priority-controls">
                <div className="rb-pill-group" role="group" aria-label={lang === "fr" ? "Urgence" : "الأولوية"}>
                  {ACTION_URGENCIES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="rb-pill-btn" data-urgency={option.id}
                      aria-pressed={actionTab === option.id}
                      onClick={() => selectActionTab(option.id)}
                    >
                      <span>{option.label[lang]}</span>
                      <span dir="ltr">{actionCount(option.id)}</span>
                    </button>
                  ))}
                </div>
                <select
                  className="rb-select"
                  aria-label={lang === "fr" ? "Catégorie" : "الفئة"}
                  value={category?.id ?? ""}
                  onChange={(event) => selectActionTab((event.target.value || "all") as DashboardActionFilter)}
                >
                  <option value="">{lang === "fr" ? "Toutes catégories" : "كل الفئات"}</option>
                  {ACTION_CATEGORIES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label[lang]} ({actionCount(option.id)})
                    </option>
                  ))}
                </select>
                <div className="ops-search-field">
                  <Search size={14} aria-hidden="true" />
                  <input
                    ref={actionSearchRef}
                    type="search"
                    value={actionQuery}
                    onChange={(event) => {
                      setActionQuery(event.target.value);
                      setActionsExpanded(false);
                    }}
                    placeholder={lang === "fr" ? "Rechercher…" : "بحث…"}
                    aria-label={lang === "fr" ? "Rechercher dans les actions à traiter" : "البحث في الإجراءات المطلوبة"}
                  />
                  {actionQuery && (
                    <button
                      type="button"
                      className="ops-search-clear"
                      onClick={() => { setActionQuery(""); actionSearchRef.current?.focus(); }}
                      aria-label={lang === "fr" ? "Effacer la recherche" : "مسح البحث"}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {hasActiveActionFilters && (
                  <button
                    type="button"
                    className="ops-reset-btn"
                    onClick={resetActionFilters}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{lang === "fr" ? "Réinitialiser" : "إعادة الضبط"}</span>
                  </button>
                )}
              </div>
            </details>
          )}

          {actions.length > 0 && hasActiveActionFilters && (
            <p className="ops-filter-status" role="status">
              {lang === "fr"
                ? `${formatCount(filteredActions.length)} sur ${formatCount(actions.length)} actions affichées`
                : `عرض ${formatCount(filteredActions.length)} من أصل ${formatCount(actions.length)} إجراءات`}
            </p>
          )}

          {filteredActions.length === 0 ? (
            <div className="py-4">
              <EmptyState
                compact
                icon={actions.length || hasActionWarning ? "attention" : "success"}
                title={
                  actions.length
                    ? lang === "fr"
                      ? "Aucune action pour ce filtre"
                      : "لا توجد إجراءات لهذا الفلتر"
                    : hasActionWarning
                      ? lang === "fr"
                        ? "Dossiers indisponibles"
                        : "الملفات غير متاحة"
                      : lang === "fr"
                        ? "Aucune action requise"
                        : "لا يلزم أي إجراء"
                }
                hint={
                  actions.length
                    ? lang === "fr"
                      ? "Essayez un autre terme ou réinitialisez les filtres actifs."
                      : "جرّب عبارة أخرى أو أعد ضبط الفلاتر النشطة."
                    : !hasActionWarning
                      ? lang === "fr"
                        ? "Les dossiers qui nécessitent votre attention s’afficheront ici."
                        : "ستظهر هنا الملفات التي تتطلب انتباهك."
                      : undefined
                }
              />
              {actions.length > 0 && hasActiveActionFilters && (
                <div className="ops-empty-reset">
                  <button type="button" className="ops-reset-btn" onClick={resetActionFilters}>
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{lang === "fr" ? "Réinitialiser les filtres" : "إعادة ضبط الفلاتر"}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul ref={actionListRef} key={actionTab} className="rb-action-list" id="ck-queue-items">
              {filteredActions.slice(0, actionsExpanded ? undefined : ACTION_LIMIT).map((item) => (
                <ActionItem
                  key={item.id}
                  item={item}
                  lang={lang}
                  onAction={onAction}
                />
              ))}
            </ul>
          )}

          {actions.length > 0 && (
            <div className="priority-timeline-footer">
              <span><Zap size={17} aria-hidden="true" /> {lang === "fr" ? `${formatCount(filteredActions.length)} action${filteredActions.length === 1 ? "" : "s"} pour ce filtre` : `${formatCount(filteredActions.length)} إجراءات لهذا الفلتر`}</span>
              {filteredActions.length > ACTION_LIMIT && (
                <button
                  className="rb-show-more-btn"
                  type="button"
                  aria-expanded={actionsExpanded}
                  aria-controls="ck-queue-items"
                  onClick={() => setActionsExpanded((value) => !value)}
                >
                  <span>{actionsExpanded
                    ? lang === "fr" ? "Réduire la liste" : "طي القائمة"
                    : lang === "fr" ? `Voir les ${formatCount(filteredActions.length - ACTION_LIMIT)} autres actions` : `عرض ${formatCount(filteredActions.length - ACTION_LIMIT)} إجراءات أخرى`}</span>
                  <ChevronDown size={16} aria-hidden="true" className={actionsExpanded ? "rotate-180" : undefined} />
                </button>
              )}
            </div>
          )}
        </section>

        {canSeeMovements && (
          <section id="ck-activity" data-desk-target="ck-activity-title" aria-labelledby="ck-activity-title" className="rb-panel ops-journal">
            <header className="journal-bridge">
              <span className="module-hero-icon" aria-hidden="true"><CalendarDays size={26} /></span>
              <div>
                <h2 id="ck-activity-title" tabIndex={-1} className="rb-panel-title">
                  {lang === "fr" ? "Mouvements du jour" : "سجل الحركات"}
                </h2>
                <p className="rb-panel-subtitle">
                  {lang === "fr" ? "Suivi des activités et retours" : "متابعة الأنشطة والعودات"}
                </p>
              </div>
              {canNavigate("calendar") && <button type="button" className="module-planning-link" onClick={() => onNavigate("calendar")}>
                {lang === "fr" ? "Voir le planning" : "عرض التخطيط"}<ChevronRight className="pilot-dir" size={18} aria-hidden="true" />
              </button>}
            </header>

            <div
              role="tablist"
              aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
              className="rb-tabs-bar"
              onKeyDown={(event) => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const delta = (event.key === "ArrowRight" ? 1 : -1) * (lang === "ar" ? -1 : 1);
                const index = movementTabs.indexOf(movementTab);
                const next =
                  event.key === "Home"
                    ? movementTabs[0]
                    : event.key === "End"
                      ? movementTabs[movementTabs.length - 1]
                      : movementTabs[(index + delta + movementTabs.length) % movementTabs.length];
                selectMovementTab(next);
                document.getElementById(`ck-tab-${next}`)?.focus();
              }}
            >
              {movementTabs.map((tab) => (
                <TabButton
                  key={tab}
                  id={`ck-tab-${tab}`}
                  controlsId="ck-panel-movements"
                  active={movementTab === tab}
                  onClick={() => selectMovementTab(tab)}
                  label={tab === "timeline" ? (lang === "fr" ? "Tous" : "الكل") : tab === "overdueReturns" ? (lang === "fr" ? "Retards" : "المتأخرة") : tr(MOVEMENT_TABS[tab], lang)}
                  fullLabel={tab === "timeline" || tab === "overdueReturns" ? `${tr(MOVEMENT_TABS[tab], lang)} ${formatCount(movementTabCounts[tab])}` : undefined}
                  count={movementTabCounts[tab]}
                />
              ))}
            </div>

            <div className="ops-journal-tools">
              {(movementTab === "timeline" || movementTab === "returns") && (
                <label className="rb-today-toggle">
                  <input
                    type="checkbox"
                    checked={todayOnly}
                    onChange={(event) => setTodayOnly(event.target.checked)}
                  />
                  <span>{lang === "fr" ? "Aujourd’hui uniquement" : "اليوم فقط"}</span>
                </label>
              )}
              {totalAvailableMovements > 0 && (
                <div className="ops-search-field">
                  <Search size={14} aria-hidden="true" />
                  <input
                    ref={movementSearchRef}
                    type="search"
                    value={movementQuery}
                    onChange={(event) => {
                      setMovementQuery(event.target.value);
                      setMovementsExpanded(false);
                    }}
                    placeholder={lang === "fr" ? "Rechercher…" : "بحث…"}
                    aria-label={lang === "fr" ? "Rechercher dans le journal des mouvements" : "البحث في سجل الحركات"}
                  />
                  {movementQuery && (
                    <button
                      type="button"
                      className="ops-search-clear"
                      onClick={() => { setMovementQuery(""); movementSearchRef.current?.focus(); }}
                      aria-label={lang === "fr" ? "Effacer la recherche" : "مسح البحث"}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              {hasActiveMovementFilters && (
                <button
                  type="button"
                  className="ops-reset-btn"
                  onClick={resetMovementFilters}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>{lang === "fr" ? "Réinitialiser" : "إعادة الضبط"}</span>
                </button>
              )}
            </div>

            <p className="sr-only" role="status">{lang === "fr"
              ? `${formatCount(movements.length)} mouvement${movements.length > 1 ? "s" : ""} correspondant${movements.length > 1 ? "s" : ""}`
              : `${formatCount(movements.length)} حركة مطابقة`}</p>

            {movements.length > 0 && <div className="manifest-columns" aria-hidden="true">
              <span>{lang === "fr" ? "Heure" : "الوقت"}</span>
              <span>{lang === "fr" ? "Véhicule" : "المركبة"}</span>
              <span>{lang === "fr" ? "Client · Solde" : "العميل · الرصيد"}</span>
              <span>{lang === "fr" ? "Mouvement" : "الحركة"}</span>
            </div>}
            <div id="ck-panel-movements" role="tabpanel" aria-labelledby={`ck-tab-${movementTab}`}>
              {hasMovementWarning && (
                <p role="status" className="dispatch-data-notice mb-2">
                  {lang === "fr" ? "Certains mouvements n’ont pas pu être chargés." : "تعذّر تحميل بعض الحركات."}
                </p>
              )}
              {partialToday && (
                <p className="dispatch-data-notice mb-2">
                  {lang === "fr"
                    ? `Aperçu : ${todayRows.length} sur ${expectedToday} mouvements du jour.`
                    : `معاينة: ${todayRows.length} من ${expectedToday} حركة اليوم.`}{" "}
                  <button type="button" className="underline" onClick={() => onNavigate("reservations")}>
                    {lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}
                  </button>
                </p>
              )}
              {partialOverdue && (
                <p className="dispatch-data-notice mb-2">
                  {lang === "fr"
                    ? `Aperçu : ${overdueRows.length} sur ${overdue} retours en retard avant aujourd’hui.`
                    : `معاينة: ${overdueRows.length} من ${overdue} إرجاعات متأخرة قبل اليوم.`}{" "}
                  <button type="button" className="underline" onClick={() => onNavigate("reservations")}>
                    {lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}
                  </button>
                </p>
              )}
              {movements.length === 0 ? (
                (!hasMovementWarning && !partialToday && !partialOverdue) || normalizedMovementQuery.length > 0 ? (
                  <div className="py-4">
                    <EmptyState
                      compact
                      icon="calendar"
                      title={
                        normalizedMovementQuery
                          ? lang === "fr"
                            ? "Aucun mouvement ne correspond à cette recherche"
                            : "لا توجد حركة مطابقة لهذا البحث"
                          : lang === "fr"
                            ? (movementTab==="departures" ? "Aucun départ aujourd’hui" : "Aucun mouvement à afficher")
                            : (movementTab==="departures" ? "لا مغادرات اليوم" : "لا حركات للعرض")
                      }
                    />
                    {hasActiveMovementFilters && totalAvailableMovements > 0 && (
                      <div className="ops-empty-reset">
                        <button type="button" className="ops-reset-btn" onClick={resetMovementFilters}>
                          <RotateCcw size={13} aria-hidden="true" />
                          <span>{lang === "fr" ? "Réinitialiser les filtres" : "إعادة ضبط الفلاتر"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : null
              ) : (
                <>
                  {renderMovements(movements.slice(0, MOVEMENT_LIMIT))}
                  <OverviewDisclosure
                    id="ck-more-movements"
                    label={lang === "fr" ? "mouvements" : "حركات"}
                    lang={lang}
                    expanded={movementsExpanded}
                    onToggle={() => setMovementsExpanded((value) => !value)}
                    remaining={movements.length - MOVEMENT_LIMIT}
                  >
                    {renderMovements(movements.slice(MOVEMENT_LIMIT), movements[MOVEMENT_LIMIT - 1])}
                  </OverviewDisclosure>
                </>
              )}
            </div>
            {dayCounts?.departures != null && dayCounts.returns != null && !hasMovementWarning && (
              <div className="movement-summary">
                <CalendarDays size={18} aria-hidden="true" />
                <span>{lang === "fr"
                  ? `${formatCount(dayCounts.departures + dayCounts.returns)} mouvement${dayCounts.departures + dayCounts.returns > 1 ? "s" : ""} aujourd’hui`
                  : `${formatCount(dayCounts.departures + dayCounts.returns)} حركة اليوم`}</span>
                <ChartNoAxesColumnIncreasing size={20} aria-hidden="true" />
              </div>
            )}
            <div className="bridge-links journal-links">
              <LinkAction onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Réservations" : "الحجوزات"}</LinkAction>
              {canNavigate("calendar") && (
                <LinkAction onClick={() => onNavigate("calendar")}>{lang === "fr" ? "Calendrier" : "التقويم"}</LinkAction>
              )}
            </div>
          </section>
        )}

      </div>
      {(revenue ||  hasPerformance
       
       
       ) && <div className="dashboard-finance-grid">
        {revenue && <FinanceSummary key={snapshot.now} snapshot={snapshot} lang={lang} onOpen={onFinances} />}
        {hasPerformance && <section className="dashboard-performance rb-panel" aria-labelledby="dashboard-performance-title">
          <header>
            <div>
              <p>{lang === "fr" ? "Relevé de période" : "بيان الفترة"}</p>
              <h2 id="dashboard-performance-title">{lang === "fr" ? "Performance & Finances" : "الأداء والمالية"}</h2>
              <small>{tr(snapshot.period.label, lang)}</small>
            </div>
            <button className="metric-link" type="button" onClick={onFinances}>{lang === "fr" ? "Voir le détail" : "عرض التفاصيل"}</button>
          </header>
          <dl className="dashboard-performance-metrics">
            {snapshot.kpis.filter((kpi) => kpi.id !== "available" && kpi.id !== "occupancy").map((kpi) => <div key={kpi.id}>
              <dt>{tr(kpi.label, lang)}</dt>
              <dd><bdi>{kpi.format === "mad" ? formatMAD(kpi.value) : kpi.format === "pct" ? `${formatCount(kpi.value)} %` : formatCount(kpi.value)}</bdi></dd>
            </div>)}
          </dl>
          {revenue?.spark && <DailyRevenue key={snapshot.period.from} values={revenue.spark} start={snapshot.period.from} lang={lang} />}
        </section>}
      </div>}
      {!revenue && !hasPerformance && canNavigate("invoices") && <button className="metric-link" onClick={onFinances}>{lang === "fr" ? "Voir les finances" : "عرض المالية"}</button>}

      {canNavigate("calendar") && (
        <>
          <div className="rb-grid-planning" data-desk-target="fleet-planning-title">
            <DashboardReservationPlanning
              now={snapshot.now}
              live={snapshot.source === "live"}
              allowed={["vehicles", "reservations", "clients"].every(canNavigate)}
              lang={lang}
              refreshing={refreshing}
              onOpenReservation={onOpenReservation}
            />
          </div>
        </>
      )}

      {revenue && <details className="rb-panel cockpit-finance-disclosure">
        <summary>{lang === "fr" ? "Évolution du CA des réservations" : "تطور رقم معاملات الحجوزات"}</summary>
        <FinanceSummary key={snapshot.now} snapshot={snapshot} lang={lang} onOpen={onFinances} />
      </details>}
      {!revenue && canNavigate("invoices") && <button className="metric-link" onClick={onFinances}>{lang === "fr" ? "Voir les finances" : "عرض المالية"}</button>}

      {snapshot.notices.length > 0 && (
        <section aria-label={lang === "fr" ? "Pour information" : "للعلم"} className="rb-notices">
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="rb-badge-count hover:text-[var(--rb-brand)] cursor-pointer"
          >
            {lang === "fr" ? "Pour information" : "للعلم"}
          </button>
          {snapshot.notices.slice(0, 2).map((notice) => (
            <span key={notice.id} className="flex min-w-0 items-center gap-2 text-sm text-[var(--rb-muted)]">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  notice.tone === "info"
                    ? "bg-ds-info"
                    : notice.tone === "warning"
                      ? "bg-ds-warning"
                      : notice.tone === "danger"
                        ? "bg-ds-danger"
                        : "bg-ds-subtle",
                )}
                aria-hidden="true"
              />
              <span className="truncate" title={tr(notice.message, lang)}>
                {tr(notice.message, lang)}
              </span>
            </span>
          ))}
        </section>
      )}
    </div>
  );
}

function TabButton({
  id,
  controlsId,
  active,
  onClick,
  label,
  fullLabel,
  count,
}: {
  id: string;
  controlsId: string;
  active: boolean;
  onClick: () => void;
  label: string;
  fullLabel?: string;
  count?: number;
}) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={active}
      aria-label={fullLabel}
      title={fullLabel}
      aria-controls={controlsId}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className="rb-tab-btn"
    >
      <span>{label}</span>
      {count != null && (
        <span className="rb-tab-count" dir="ltr">
          {formatCount(count)}
        </span>
      )}
    </button>
  );
}

function OverviewDisclosure({
  id,
  label,
  lang,
  expanded,
  remaining,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  lang: Locale;
  expanded: boolean;
  remaining: number;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  if (remaining <= 0) return null;
  return (
    <>
      <button
        type="button"
        className="rb-show-more-btn inline-flex items-center justify-center gap-1.5"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={onToggle}
      >
        <span>
          {expanded
            ? lang === "fr"
              ? "Réduire la liste"
              : "طي القائمة"
            : lang === "fr"
              ? `Afficher la suite (+${remaining})`
              : `عرض المزيد (+${remaining})`}
        </span>
        <span className="sr-only"> · {label}</span>
        <CaretRight size={14} className={expanded ? "rotate-90" : undefined} aria-hidden="true" />
      </button>
      <div id={id} hidden={!expanded} className="mt-2">
        {expanded && children}
      </div>
    </>
  );
}

function ActivityRow({
  row,
  lang,
  onAction,
}: {
  row: MovementRow;
  lang: Locale;
  onAction?: (row: MovementRow) => void;
}) {
  const { display } = splitClientName(row.client);
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Casablanca",
  }).format(new Date(row.at));
  const pill = formatMovementAge(row, lang) ?? { tone: row.status.tone, label: tr(row.status.label, lang) };
  const hasAmount = typeof row.balance === "number";
  const phone = row.phone.trim();
  const wa = whatsappLink({ ...row, clientLang: row.clientLang ?? row.clientLocale }, lang);
  const departure = row.kind === "departure";
  const kind = departure ? (lang === "fr" ? "Départ" : "مغادرة") : lang === "fr" ? "Retour" : "عودة";
  return (
    <li className="rb-timeline-row"
      data-tone={row.offsetDays < 0 ? "danger" : departure ? "info" : "brand"}>
      <button
        type="button"
        onClick={() => onAction?.(row)}
        disabled={!onAction}
        aria-label={[kind, time, row.vehicle, row.plate, display, pill.label].join(" · ")}
        className="rb-timeline-main"
      >
        <span className="movement-art" aria-hidden="true">
          <img src="/cockpit/illustration-voiture.webp" alt="" />
          <small>{lang === "fr" ? "Illustration" : "صورة توضيحية"}</small>
        </span>
        <span className="movement-details">
          <span className="rb-timeline-kind">{kind}</span>
          <span className="rb-timeline-vehicle">
            <strong>{row.vehicle}</strong><PlateBadge plate={row.plate} compact />
          </span>
          <span className="rb-timeline-time">
            <Clock3 size={17} aria-hidden="true" /><time dateTime={row.at} dir="ltr">{time}</time>
            <span className="rb-state-pill" data-tone={pill.tone}>{pill.label}</span>
          </span>
          <span className="rb-timeline-person">
            <UserRound size={17} aria-hidden="true" /><span>{display}</span>
            {row.flagged && <span className="rb-state-pill" data-tone="danger">
              {lang === "fr" ? "Liste noire" : "القائمة السوداء"}
            </span>}
            {hasAmount && <Amount value={formatMAD(row.balance)} size="sm" dir="ltr" className="font-semibold tabular-nums" />}
          </span>
        </span>
        <span className="movement-open" aria-hidden="true"><ChevronRight className="pilot-dir" size={22} /></span>
      </button>
      <div className="movement-contact">{wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={"WhatsApp · "+display} title="WhatsApp"><MessageCircle size={17}/></a>}{phone && (
        <Button asChild variant="ghost" size="icon" className="min-h-11 min-w-11 shrink-0">
          <a href={"tel:" + phone.replace(/[\s()-]/g, "")} aria-label={(lang === "fr" ? "Appeler " : "اتصال ") + display}>
            <Phone size={16} aria-hidden="true" />
          </a>
        </Button>
      )}</div>
    </li>
  );
}

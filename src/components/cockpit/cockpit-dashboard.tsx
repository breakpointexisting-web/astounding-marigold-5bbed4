"use client";

import type { CockpitDestination } from "./cockpit-app";
import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { CaretRight } from "@phosphor-icons/react";
import { CalendarDays, ChevronDown, ChevronRight, MessageCircle, Phone, RotateCcw, Search, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DispatchTicket } from "./dispatch-ticket";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "./ck-primitives";
import { DashboardVehicle, type DashboardVehiclePhoto } from "./dashboard-vehicle";
import type { PlanningVehicle } from "@/lib/cockpit/fleet-planning";
import { FleetPlanning } from "./fleet-planning";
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
  const button = row?.querySelector<HTMLButtonElement>(".queue-open");
  if (!button) return false;
  button.focus({ preventScroll: true });
  button.scrollIntoView({ block: "center", behavior: "instant" });
  return true;
}

function QueueMessage({ title, hint }: { title: string; hint?: string }) {
  return <div role="status" className="queue-message">
    <strong>{title}</strong>
    {hint && <p>{hint}</p>}
  </div>;
}

export function CockpitDashboard({
  snapshot,
  lang,
  loading,
  error,
  financeDetail, onFinances, onSummary,
  onRetry,
  onNewReservation,
  onReserveVehicle,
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
  const [planningVehicles, setPlanningVehicles] = React.useState<readonly PlanningVehicle[]>([]);
  const [agendaOpen, setAgendaOpen] = React.useState(() => movementTab !== "timeline" || !todayOnly);
  const [movementSearchOpen, setMovementSearchOpen] = React.useState(false);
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
  const canLoadPlanning = ["vehicles", "reservations", "clients"].every(canNavigate);
  const photosByPlate = new Map(canLoadPlanning && snapshot.source === "live" ? planningVehicles.map(vehicle => [vehicle.plate, vehicle]) : []);
  React.useEffect(() => { if (agendaOpen && movementSearchOpen) movementSearchRef.current?.focus(); }, [agendaOpen, movementSearchOpen]);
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

  const snapshotClock = new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca",
  }).format(now);
  const renderMovements = (items: MovementRow[], previous?: MovementRow) => (
    <ol className="shift-timeline">
      {items.map((row, index) => {
        const before = items[index - 1] ?? previous;
        const key = dayKey(row);
        return (
          <React.Fragment key={`${row.kind}:${row.id}`}>
            {(!before || dayKey(before) !== key) && (
              <li className="shift-timeline-day">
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
            {before && dayKey(before) === todayKey && key === todayKey
              && new Date(before.at) < now && new Date(row.at) >= now && (
                <li className="shift-now"><time dateTime={snapshot.now}>{snapshotClock}</time>
                  {lang === "fr" ? "À l’actualisation" : "وقت التحديث"}
                </li>
              )}
            <ActivityRow row={row} photo={photosByPlate.get(row.plate)} lang={lang} onAction={selected => { setAgendaOpen(false); onMovementAction(selected); }} />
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
      setAgendaOpen(true);
    }} />;

  if (loading) {
    return (
      <div className="pilot-root" aria-busy="true">
        {hero}
        {/* Skeletons au gabarit exact de la page chargée (4 KPI, colonnes 7/5,
            résumé finances) : aucun saut de mise en page à l'arrivée des données. */}
        <div className="pilot-kpis" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <div className="pilot-kpi pilot-skeleton-card" key={index}>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-9 w-32" />
              <Skeleton className="h-2 w-full" />
              <Skeleton className="h-3 w-40" />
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
      <div className="pilot-root">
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

  if (financeDetail) return <div className="rb-dashboard"><button className="finance-back" onClick={onSummary}>{lang === "fr" ? "Retour au tableau de bord" : "العودة إلى لوحة التحكم"}</button>{<div className="desk-finance" data-desk-target={hasPerformance ? "ck-kpi-title" : "ck-collections-title"}>
            {hasPerformance && (
              <section className="rb-panel rb-panel-analytical finance-report" aria-labelledby="ck-kpi-title">
                <header className="rb-panel-header">
                  <div className="min-w-0">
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
    <div className="pilot-root" data-hierarchy={attention?.kind ?? "calm"} aria-busy={refreshing || undefined}>
      {hero}
      {billing && <BillingQueue lang={lang} demo={snapshot.source === "demo"} onClose={(restoreFocus = true) => {
        setBilling(false);
        if (restoreFocus) requestAnimationFrame(() => {
          if (billingReturnFocus.current?.isConnected) billingReturnFocus.current.focus();
        });
      }} onOpen={onOpenReservation} />}
      <PilotKpis snapshot={snapshot} lang={lang}
        onInvoices={canNavigate("invoices") ? () => onNavigate("invoices") : undefined}
        onFleetStatus={canNavigate("vehicles") ? onFleetStatus : undefined}
        onAvailabilitySearch={onAvailabilitySearch}
        onCollections={canNavigate("invoices") ? scope => onNavigate("invoices", { kind: "collections", scope }) : undefined}
        onBill={canNavigate("reservations") && canNavigate("invoices") ? () => {
          billingReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setBilling(true);
        } : undefined} />
      <div className="shift-grid-primary">
        <section aria-labelledby="ck-actions-title" className="shift-panel operational-inbox">
          <header className="shift-section">
            <h2 id="ck-actions-title" tabIndex={-1}>{lang === "fr" ? "Actions prioritaires" : "إجراءات للمعالجة"}</h2>
            <strong role="status" dir="ltr">{formatCount(actions.length)}</strong>
          {actions.length > 0 && (
            <details className="queue-filter-disclosure" ref={actionFiltersRef}>
              <summary><Search size={14} aria-hidden="true" />{lang === "fr" ? "Filtres" : "الفلاتر"}<ChevronDown size={14} aria-hidden="true" /></summary>
              <div className="shift-action-toolbar queue-controls">
                <div className="shift-pill-group" role="group" aria-label={lang === "fr" ? "Urgence" : "الأولوية"}>
                  {ACTION_URGENCIES.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="shift-pill-btn" data-urgency={option.id}
                      aria-pressed={actionTab === option.id}
                      onClick={() => selectActionTab(option.id)}
                    >
                      <span>{option.label[lang]}</span>
                      <span className="shift-tab-count" dir="ltr">{actionCount(option.id)}</span>
                    </button>
                  ))}
                </div>
                <select
                  className="shift-select"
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
                <div className="shift-search-field">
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
                      className="shift-search-clear"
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
                    className="shift-reset-btn"
                    onClick={resetActionFilters}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{lang === "fr" ? "Réinitialiser" : "إعادة الضبط"}</span>
                  </button>
                )}
              </div>
            </details>
          )}

          </header>

          {hasActionWarning && (
            <p role="status" className="dispatch-data-notice mb-3">
              {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}
            </p>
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
              <QueueMessage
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
                  <button type="button" className="shift-reset-btn" onClick={resetActionFilters}>
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{lang === "fr" ? "Réinitialiser les filtres" : "إعادة ضبط الفلاتر"}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul ref={actionListRef} key={actionTab} className="shift-action-list" id="ck-queue-items">
              {filteredActions.slice(0, actionsExpanded ? undefined : ACTION_LIMIT).map((item) => {
                const vehicle = item.kind === "late_return" ? returns.find(row => `ret-${row.id}` === item.id) : undefined;
                const documentVehicle = item.kind === "document" && canLoadPlanning && snapshot.source === "live" ? planningVehicles.find(row => row.id === item.recordId) : undefined;
                return <ActionItem
                  key={item.id}
                  item={item}
                  lang={lang}
                  onAction={onAction}
                  movement={vehicle}
                  vehicle={vehicle ? { name: vehicle.vehicle, plate: vehicle.plate, photo: photosByPlate.get(vehicle.plate) }
                    : documentVehicle ? { name: `${documentVehicle.brand} ${documentVehicle.model}`, plate: documentVehicle.plate, photo: documentVehicle } : undefined}
                />;
              })}
            </ul>
          )}

          {actions.length > 0 && (
            <div className="queue-timeline-footer">
              <span>{lang === "fr" ? `${formatCount(filteredActions.length)} action${filteredActions.length === 1 ? "" : "s"} pour ce filtre` : `${formatCount(filteredActions.length)} إجراءات لهذا الفلتر`}</span>
              {filteredActions.length > ACTION_LIMIT && (
                <button
                  className="shift-show-more-btn"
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
          <section id="ck-activity" data-desk-target="ck-activity-title" aria-labelledby="ck-activity-title" className="dispatch-ticket-shell">
            <Sheet open={agendaOpen} onOpenChange={setAgendaOpen}>
              <DispatchTicket rows={[...departures, ...returns]} now={snapshot.now} lang={lang}
                counts={[
                  dayCounts?.departures ?? (snapshot.warnings?.some(key => key === "movements.departures" || key === "todayCounts.departures") ? null : departures.length),
                  dayCounts?.returns ?? (snapshot.warnings?.some(key => key === "movements.returns" || key === "todayCounts.returns") ? null : todayReturns.length),
                  overdue ?? (snapshot.warnings?.includes("movements.overdueReturns") ? null : overdueRows.length),
                ]}
                partial={!!snapshot.warnings?.some(key => key.startsWith("movements.") || key.startsWith("todayCounts."))
                  || (dayCounts?.departures ?? 0) > departures.length || (dayCounts?.returns ?? 0) > todayReturns.length
                  || (overdue ?? 0) > overdueRows.length}
                onOpen={onMovementAction}
                agenda={<SheetTrigger asChild><button type="button" className="dispatch-agenda-trigger">
                  {lang === "fr" ? "Voir l’agenda" : "عرض الجدول"} <ChevronRight size={15} className="pilot-dir" />
                </button></SheetTrigger>} />
              <SheetContent className="dispatch-agenda w-full sm:max-w-xl overflow-y-auto"
                side={lang === "ar" ? "left" : "right"} dir={lang === "ar" ? "rtl" : "ltr"}>
                <div className="dispatch-agenda-body">
            <header className="shift-section">
              <div>
                <SheetTitle className="shift-panel-title">
                  {lang === "fr" ? "Mouvements du jour" : "سجل الحركات"}
                </SheetTitle>
                <SheetDescription className="sr-only">{lang === "fr" ? "Départs, retours et retards de l’agence." : "مغادرات الوكالة وإرجاعاتها وتأخيراتها."}</SheetDescription>
                <time className="shift-date-context" dateTime={todayKey}>{movementDate.format(now)}</time>
              </div>
              {canNavigate("calendar") && <button type="button" className="shift-link" onClick={() => { setAgendaOpen(false); onNavigate("calendar"); }}>
                {lang === "fr" ? "Voir le planning" : "عرض التخطيط"}<ChevronRight className="pilot-dir" size={18} aria-hidden="true" />
              </button>}
            </header>

            <div
              role="tablist"
              aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
              className="shift-tabs-bar"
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

            <div className="shift-tools">
              {(movementTab === "timeline" || movementTab === "returns") && (
                <label className="shift-today-toggle">
                  <input
                    type="checkbox"
                    checked={todayOnly}
                    onChange={(event) => setTodayOnly(event.target.checked)}
                  />
                  <span>{lang === "fr" ? "Aujourd’hui uniquement" : "اليوم فقط"}</span>
                </label>
              )}
              {totalAvailableMovements > 0 && <button type="button" className="shift-reset-btn shift-search-toggle"
                aria-expanded={movementSearchOpen} aria-controls="ck-movement-search"
                onClick={() => setMovementSearchOpen(open => !open)}>
                <Search size={15} aria-hidden="true" />{lang === "fr" ? "Rechercher" : "بحث"}
              </button>}
              {totalAvailableMovements > 0 && (
                <div className="shift-search-field" id="ck-movement-search" hidden={!movementSearchOpen}>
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
                      className="shift-search-clear"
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
                  className="shift-reset-btn"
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
                  <button type="button" className="underline" onClick={() => { setAgendaOpen(false); onNavigate("reservations"); }}>
                    {lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}
                  </button>
                </p>
              )}
              {partialOverdue && (
                <p className="dispatch-data-notice mb-2">
                  {lang === "fr"
                    ? `Aperçu : ${overdueRows.length} sur ${overdue} retours en retard avant aujourd’hui.`
                    : `معاينة: ${overdueRows.length} من ${overdue} إرجاعات متأخرة قبل اليوم.`}{" "}
                  <button type="button" className="underline" onClick={() => { setAgendaOpen(false); onNavigate("reservations"); }}>
                    {lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}
                  </button>
                </p>
              )}
              {movements.length === 0 ? (
                (!hasMovementWarning && !partialToday && !partialOverdue) || normalizedMovementQuery.length > 0 ? (
                  <div className="py-4">
                    <QueueMessage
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
                        <button type="button" className="shift-reset-btn" onClick={resetMovementFilters}>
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

              </div>
            )}
            <div className="shift-links">
              <LinkAction onClick={() => { setAgendaOpen(false); onNavigate("reservations"); }}>{lang === "fr" ? "Réservations" : "الحجوزات"}</LinkAction>
              {canNavigate("calendar") && (
                <LinkAction onClick={() => { setAgendaOpen(false); onNavigate("calendar"); }}>{lang === "fr" ? "Calendrier" : "التقويم"}</LinkAction>
              )}
            </div>
                </div>
              </SheetContent>
            </Sheet>
          </section>
        )}

      </div>
      {canNavigate("calendar") && (
        <>
          <div className="shift-grid-planning" data-desk-target="fleet-planning-title">
            <div className="gantt-panel">
              <FleetPlanning
                now={snapshot.now}
                live={snapshot.source === "live"}
                allowed={canLoadPlanning}
                onVehicles={setPlanningVehicles}
                preview={snapshot.planning.rows}
                lang={lang}
                onOpen={() => onNavigate("calendar")}
                onReserve={onReserveVehicle}
              />
            </div>
          </div>
          </>
        )}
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

      {revenue && <details className="rb-panel cockpit-finance-disclosure">
        <summary>{lang === "fr" ? "Évolution du CA des réservations" : "تطور رقم معاملات الحجوزات"}</summary>
        <FinanceSummary key={snapshot.now} snapshot={snapshot} lang={lang} onOpen={onFinances} />
      </details>}
      {!revenue && canNavigate("invoices") && <button className="metric-link" onClick={onFinances}>{lang === "fr" ? "Voir les finances" : "عرض المالية"}</button>}

      {snapshot.notices.length > 0 && (
        <section aria-label={lang === "fr" ? "Pour information" : "للعلم"} className="shift-notices">
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="shift-badge-count hover:text-[var(--rb-brand)] cursor-pointer"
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
      className="shift-tab-btn"
    >
      <span>{label}</span>
      {count != null && (
        <span className="shift-tab-count" dir="ltr">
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
        className="shift-show-more-btn inline-flex items-center justify-center gap-1.5"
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
  photo,
  lang,
  onAction,
}: {
  row: MovementRow;
  photo?: DashboardVehiclePhoto;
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
    <li className="shift-timeline-row"
      data-tone={row.offsetDays < 0 ? "danger" : departure ? "info" : "brand"}>
      <div className="shift-timeline-time">
        <time dateTime={row.at} dir="ltr">{time}</time>
        <span aria-hidden="true" className="movement-marker" />
      </div>
      <button
        type="button"
        onClick={() => onAction?.(row)}
        disabled={!onAction}
        aria-label={[kind, time, row.vehicle, row.plate, display, pill.label].join(" · ")}
        className="shift-timeline-main"
      >
        <span className="movement-details">
          <span className="shift-timeline-meta"><span className="shift-timeline-kind">{kind}</span>
            <span className="shift-state-pill" data-tone={pill.tone}>{pill.label}</span>
          </span>
          <DashboardVehicle name={row.vehicle} plate={row.plate} photo={photo} />
          <span className="shift-timeline-person">
            <UserRound size={17} aria-hidden="true" /><span>{display}</span>
            {row.flagged && <span className="shift-state-pill" data-tone="danger">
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

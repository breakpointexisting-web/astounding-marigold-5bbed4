"use client";

import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { CaretRight } from "@phosphor-icons/react";
import { ChevronDown, ArrowDownToLine, ArrowRight, ArrowUpFromLine, CarFront, Phone, RotateCcw, Search, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PlateBadge } from "./ck-primitives";
import { FleetPlanning } from "./fleet-planning";
import { ActionItem, FleetSplit, KpiBand, formatMovementAge } from "./dashboard-components";
import { MovementScale, CollectionStatement } from "./operations-instruments";
import { PeriodComparison } from "./reading-charts";
import { DailyRevenue } from "./daily-revenue";
import { WorkspaceIndex } from "./workspace-index";
import "./workspace.css";
import { PilotActions, PilotHero, PilotKpis, PilotMovements } from "./pilot/pilot-top";
import { PilotFinance } from "./pilot/pilot-finance";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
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
  { id: "late", label: { fr: "Retours", ar: "الإرجاعات" }, kinds: ["late_return"] },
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

const ACTION_LIMIT = 4;
const MOVEMENT_LIMIT = 6;
const PERIOD_KEYS: DashboardPeriodKey[] = ["month", "previous", "week"];

export function CockpitDashboard({
  snapshot,
  lang,
  loading,
  error,
  onRetry,
  onNewReservation,
  onReserveVehicle,
  onNavigate,
  onAction,
  canNavigate,
  onFleetStatus,
  onAvailabilitySearch,
  onMovementAction,
  onRefresh,
  stale,
  refreshing,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onNewReservation?: () => void;
  /** Création pré-remplie depuis le planning (véhicule + dates). */
  onReserveVehicle?: (vehicleId: string, dates: AvailabilityDates) => void;
  onNavigate: (tab: string) => void;
  onAction: (item: ActionItemData) => void;
  canNavigate: (tab: string) => boolean;
  onFleetStatus: (status: FleetSlice["id"]) => void;
  onAvailabilitySearch?: (dates: AvailabilityDates) => void;
  onMovementAction: (row: MovementRow) => void;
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
  const [financeOpen, setFinanceOpen] = React.useState(false);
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

  const criticalCount = actions.filter((item) => item.severity === "critical").length;
  const normalizedActionQuery = normalizeSearch(actionQuery);
  const filteredActions = actions.filter((item) => {
    if (!matchesAction(item, actionTab)) return false;
    if (!normalizedActionQuery) return true;
    const haystack = normalizeSearch(
      [
        localized(item.title, lang),
        localized(item.detail, lang),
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
    movementTab !== "timeline" || todayOnly || normalizedMovementQuery.length > 0;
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
  const available = snapshot.kpis.find((kpi) => kpi.id === "available");
  const occupancy = snapshot.kpis.find((kpi) => kpi.id === "occupancy");
  const hasPerformance = snapshot.kpis.some((kpi) => kpi.id !== "available" && kpi.id !== "occupancy");

  const focusSection = (id: string, updateHash = false) => {
    const heading = document.getElementById(id);
    if (!heading) return;
    if (updateHash) history.replaceState(history.state, "", `#${id}`);
    heading.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    heading?.focus({ preventScroll: true });
  };
  const selectActionTab = (tab: DashboardActionFilter) => {
    if (tab === actionTab) return;
    updateDashboardUrl({ actions: tab }, { replace: true });
    setActionsExpanded(false);
  };
  const resetActionFilters = () => {
    setActionQuery("");
    setActionsExpanded(false);
    updateDashboardUrl({ actions: "all" }, { replace: true });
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
    updateDashboardUrl({ movements: "timeline", today: false }, { replace: true });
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
            <ActivityRow onHover={setHoveredMovement} onFocusRow={setFocusedMovement} row={row} lang={lang} onAction={onMovementAction} />
          </React.Fragment>
        );
      })}
    </ol>
  );

  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const invoiceRows = actions
    .filter((action) => action.kind === "unpaid")
    .sort((a, b) => (a.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER) - (b.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER));
  const isLive = snapshot.source === "live";

  const hero = (
    <PilotHero snapshot={snapshot} lang={lang} onNew={onNewReservation} stale={stale} refreshing={refreshing}
      onRefresh={onRefresh ?? (error ? onRetry : undefined) ?? (isLive ? undefined : () => window.location.reload())} />
  );

  const brief = [
    {
      id: "critical",
      Icon: TriangleAlert,
      label: lang === "fr" ? "Dossiers critiques" : "ملفات حرجة",
      value: hasActionWarning ? undefined : criticalCount,
      hint: isLive ? (lang === "fr" ? "Dans l’aperçu" : "في المعاينة") : lang === "fr" ? "Priorités signalées" : "الأولويات المسجلة",
      tone: criticalCount ? "danger" : "neutral",
      onSelect: () => {
        if (criticalCount) selectActionTab("critical");
        focusSection("ck-actions-title");
      },
      visible: true,
    },
    {
      id: "available",
      Icon: CarFront,
      label: lang === "fr" ? "Véhicules disponibles" : "مركبات متوفرة",
      value: available?.value,
      hint: totalVehicles ? (lang === "fr" ? `Sur ${formatCount(totalVehicles)} véhicules` : `من ${formatCount(totalVehicles)} مركبة`) : undefined,
      tone: "success",
      onSelect: () => onFleetStatus("available"),
      visible: canNavigate("vehicles"),
    },
  ].filter((metric) => metric.visible);

  if (loading) {
    return (
      <div className="rb-dashboard pilot-root" aria-busy="true">
        {hero}
        {/* Skeletons au gabarit exact de la page chargée (4 KPI, colonnes 7/5,
            résumé finances) : aucun saut de mise en page à l'arrivée des données. */}
        <div className="pilot-kpis" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <div className="pilot-kpi pilot-skeleton-card" key={index}>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-10 w-32" />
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

  return (
    <div className="rb-dashboard pilot-root" aria-busy={refreshing || undefined}>
      {hero}
      <PilotKpis snapshot={snapshot} lang={lang}
        onFleetStatus={canNavigate("vehicles") ? onFleetStatus : undefined}
        // Décision conservatrice : aucune facturation groupée n'existe côté API ;
        // le CTA ouvre la liste des réservations où chaque dossier se facture.
        onBill={canNavigate("reservations") ? () => onNavigate("reservations") : undefined} />
      <div className="pilot-columns">
        <PilotActions actions={actions} lang={lang} onAction={onAction} partial={hasActionWarning} />
        {canSeeMovements && <PilotMovements snapshot={snapshot} lang={lang} onRow={onMovementAction}
          onAll={() => onNavigate("reservations")} />}
      </div>

        {(hasPerformance || canNavigate("invoices")) && (
          <>
            {hasPerformance && <PilotFinance revenue={revenue} periodFrom={snapshot.period.from} now={snapshot.now} lang={lang}
              onOpen={() => setFinanceOpen(true)} />}
            {/* Détail finances (barres par jour, comparaison de périodes,
                recouvrement) : déplacé hors du tableau de bord, toujours
                accessible depuis « Voir les finances ». Aucune page Finances
                n'existe dans l'app : décision conservatrice = panneau latéral,
                sans nouvelle route ni nouvel appel API. */}
            <Sheet open={financeOpen} onOpenChange={setFinanceOpen}>
              <SheetContent side={lang === "ar" ? "left" : "right"} className="pilot-finance-sheet" dir={lang === "ar" ? "rtl" : "ltr"}>
                <SheetHeader>
                  <SheetTitle>{lang === "fr" ? "Finances" : "المالية"}</SheetTitle>
                  <SheetDescription>{tr(snapshot.period.label, lang)}{revenueCompare && <> · {tr(revenueCompare, lang)}</>}</SheetDescription>
                </SheetHeader>
                <div className="pilot-sheet-body">
                  <div className="rb-period-switch" role="group" aria-label={lang === "fr" ? "Période" : "الفترة"}>
                    {periodLabels.map(({ key, label }) => (
                      <button key={key} type="button" className="rb-period-btn" onClick={() => updateDashboardUrl({ period: key })} aria-pressed={key === periodKey}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {hasPerformance && <KpiBand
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
                  />}
                  {canNavigate("invoices") && <CollectionStatement
                    rows={invoiceRows}
                    listUnavailable={!!snapshot.warnings?.includes("actions.unpaid")}
                    totalAmount={snapshot.kpis.find((kpi) => kpi.id === "unpaid")?.value}
                    invoiceCount={snapshot.kpis.find((kpi) => kpi.id === "unpaid")?.unpaidCount}
                    unbilledReservations={snapshot.unbilledReservations}
                    lang={lang}
                    onOpen={() => onNavigate("invoices")}
                    onOpenUnbilled={canNavigate("reservations") ? () => onNavigate("reservations") : undefined}
                    onAction={onAction}
                  />}
                </div>
              </SheetContent>
            </Sheet>
          </>
        )}

      {canNavigate("calendar") && (
        <>
          <div className="rb-grid-planning" data-desk-target="fleet-planning-title">
            <div className="pilot-panel gantt-panel">
              <FleetPlanning
                now={snapshot.now}
                live={snapshot.source === "live"}
                allowed={["vehicles", "reservations", "clients"].every(canNavigate)}
                preview={snapshot.planning.rows}
                lang={lang}
                onOpen={() => onNavigate("calendar")}
                onReserve={onReserveVehicle}
              />
            </div>
          </div>
        </>
      )}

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
  count,
}: {
  id: string;
  controlsId: string;
  active: boolean;
  onClick: () => void;
  label: string;
  count?: number;
}) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={active}
      aria-controls={controlsId}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className="rb-tab-btn"
    >
      <span>{label}</span>
      {count != null && count > 0 && (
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
  onHover,
  onFocusRow,
  row,
  lang,
  onAction,
}: {
  row: MovementRow;
  onHover: (row?: MovementRow) => void;
  onFocusRow: (row?: MovementRow) => void;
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
  const hasAmount = typeof row.balance === "number" && row.balance > 0;
  const phone = row.phone.trim();
  const departure = row.kind === "departure";
  const kind = departure ? (lang === "fr" ? "Départ" : "مغادرة") : lang === "fr" ? "Retour" : "عودة";
  const EventIcon = departure ? ArrowUpFromLine : ArrowDownToLine;

  return (
    <li className="rb-timeline-row"
      onPointerEnter={e => { if (e.pointerType === "mouse") onHover(row); }}
      onPointerLeave={() => onHover(undefined)}
      onFocus={() => onFocusRow(row)} onBlur={() => onFocusRow(undefined)}
      data-tone={row.offsetDays < 0 ? "danger" : departure ? "info" : "brand"}>
      <div className="rb-timeline-time">
        <span className="event-marker"><EventIcon size={13} aria-hidden="true" /></span>
        <time dateTime={row.at} dir="ltr">
          {time}
        </time>
      </div>
      <button
        type="button"
        onClick={() => onAction?.(row)}
        disabled={!onAction}
        aria-label={[kind, time, row.vehicle, row.plate, display, pill.label].join(" · ")}
        className="rb-timeline-main"
      >
        <span className="rb-timeline-kind">
          <span>{kind}</span>
          <span className="rb-state-pill" data-tone={pill.tone}>
            {pill.label}
          </span>
        </span>
        <span className="rb-timeline-vehicle">
          <strong>{row.vehicle}</strong>
          <PlateBadge plate={row.plate} compact />
        </span>
        <span className="rb-timeline-person">
          <span>{display}</span>
          {row.flagged && (
            <span className="rb-state-pill" data-tone="danger">
              {lang === "fr" ? "Liste noire" : "القائمة السوداء"}
            </span>
          )}
          {hasAmount && <Amount value={formatMAD(row.balance)} size="sm" dir="ltr" className="font-semibold tabular-nums" />}
        </span>
      </button>
      {phone && (
        <Button asChild variant="ghost" size="icon" className="min-h-11 min-w-11 shrink-0">
          <a href={"tel:" + phone.replace(/[\s()-]/g, "")} aria-label={(lang === "fr" ? "Appeler " : "اتصال ") + display}>
            <Phone size={16} aria-hidden="true" />
          </a>
        </Button>
      )}
    </li>
  );
}
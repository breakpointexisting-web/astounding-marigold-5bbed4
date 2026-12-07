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
import { DispatchHero } from "./dispatch-hero";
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
    <DispatchHero
      snapshot={snapshot}
      lang={lang}
      actions={actions}
      canSeeMovements={canSeeMovements}
      stale={stale}
      onAction={onAction}
      onAll={() => { setActionQuery(""); updateDashboardUrl({ actions: "all" }, { replace: true }); setActionsExpanded(true); focusSection("ck-actions-title", true); }}
      onMovement={(tab) => { setHoveredMovement(undefined); setFocusedMovement(undefined); setMovementsExpanded(false); updateDashboardUrl({ movements: tab, today: true }, { replace: true }); focusSection("ck-activity-title", true); }}
      loading={loading}
      error={error}
      refreshing={refreshing}
      onRefresh={onRefresh ?? (error ? onRetry : undefined) ?? (isLive ? undefined : () => window.location.reload())}
      onNew={onNewReservation}
    >
      {!loading && !error && (
        <nav className="forest-nav" aria-label={lang === "fr" ? "Accès rapide au tableau de bord" : "وصول سريع إلى لوحة التحكم"}>
          {[
            { target: "ck-actions-title", label: lang === "fr" ? "Actions" : "الإجراءات", show: true },
            { target: "ck-activity-title", label: lang === "fr" ? "Mouvements" : "الحركات", show: canSeeMovements },
            { target: "dispatch-fleet-title", label: lang === "fr" ? "Flotte" : "الأسطول", show: canNavigate("vehicles") },
            { target: "ck-kpi-title", label: lang === "fr" ? "Finances" : "المالية", show: hasPerformance },
          ]
            .filter((item) => item.show)
            .map(({ target, label }) => (
              <a key={target} href={`#${target}`} onClick={(event) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); focusSection(target, true); }}>
                <span>{label}</span>
                <ChevronDown size={11} aria-hidden="true" />
              </a>
            ))}
        </nav>
      )}
    </DispatchHero>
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
      <div className="rb-dashboard" aria-busy="true">
        {hero}
        <div className="reading-brief reading-loading" aria-hidden="true">
          {[0, 1].map((index) => (
            <Skeleton key={index} className="flex-1 h-16 rounded-lg" />
          ))}
        </div>
        <div className="rb-grid-primary" aria-hidden="true">
          {[0, 1].map((column) => (
            <div className="rb-panel space-y-3" key={column}>
              <Skeleton className="h-6 w-44" />
              {[0, 1, 2].map((row) => (
                <Skeleton className="h-14 w-full" key={row} />
              ))}
            </div>
          ))}
        </div>
        <KpiBand kpis={[]} lang={lang} loading onNavigate={onNavigate} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rb-dashboard">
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
    <div className="rb-dashboard" aria-busy={refreshing || undefined}>
      {hero}

      <section className="reading-brief" aria-label={lang === "fr" ? "Situation du jour" : "وضع اليوم"}>
        {brief.map(({id,Icon,value,hint,label,tone,onSelect}) =>
          <button key={id} type="button" className="brief-entry" data-tone={tone} data-metric={id} onClick={onSelect}>
            <strong dir="ltr">{value == null ? "—" : formatCount(value)}</strong>
            <span><b><Icon size={16} aria-hidden="true"/>{label}</b><small>{value == null ? (lang === "fr" ? "Non disponible" : "غير متاح") : hint}</small></span>
            <ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true"/>
          </button>)}
      </section>

      <WorkspaceIndex lang={lang} movements={canSeeMovements} planning={canNavigate("calendar")}
        financeId={hasPerformance ? "ck-kpi-title" : canNavigate("invoices") ? "ck-collections-title" : null}
        onJump={id => focusSection(id, true)} />
      <div className="rb-grid-primary" data-desk-target="ck-actions-title">
        <section aria-labelledby="ck-actions-title" className="rb-panel rb-panel-command">
          <header className="priority-head">
            <div className="priority-mast">
              <div>
                <span className="instrument-caption"><span className="priority-mark" aria-hidden="true"/>{lang === "fr" ? "Registre des priorités" : "سجل الأولويات"}</span>
                <h2 id="ck-actions-title" tabIndex={-1}>{lang === "fr" ? "Actions à traiter" : "إجراءات للمعالجة"}</h2>
              </div>
              <div className="priority-total" role="status">
                <strong dir="ltr">{formatCount(actions.length)}</strong>
                <span>{isLive || hasActionWarning ? lang === "fr" ? "à l’aperçu" : "في المعاينة" : lang === "fr" ? "au total" : "الإجمالي"}</span>
              </div>
            </div>
            {actions.length > 0 && <div className="queue-breakdown">
              {(["critical", "high", "medium"] as const).map(level => {
                const count = actions.filter(item => item.severity === level).length;
                const label = { critical: { fr: "Critiques", ar: "حرجة" }, high: { fr: "Urgents", ar: "عاجلة" },
                  medium: { fr: "À surveiller", ar: "للمتابعة" } }[level][lang];
                const reading = <><span className="queue-level"><b dir="ltr">{formatCount(count)}</b>{label}</span>
                  <i aria-hidden="true"><em style={{ width: `${100 * count / actions.length}%` }}/></i></>;
                return level === "critical" ? <button key={level} type="button" data-level={level} className="priority-critical"
                  aria-pressed={actionTab === "critical"} onClick={() => selectActionTab(actionTab === "critical" ? "all" : "critical")}>
                  {reading}</button> : <div key={level} data-level={level}>{reading}</div>;
              })}
            </div>}
          </header>

          {hasActionWarning && (
            <p role="status" className="dispatch-data-notice mb-3">
              {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}
            </p>
          )}

          {actions.length > 0 && (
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
                  type="search"
                  value={actionQuery}
                  onChange={(event) => {
                    setActionQuery(event.target.value);
                    setActionsExpanded(false);
                  }}
                  placeholder={lang === "fr" ? "Filtrer par véhicule, plaque ou dossier…" : "تصفية حسب المركبة أو اللوحة أو الملف…"}
                  aria-label={lang === "fr" ? "Rechercher dans les actions à traiter" : "البحث في الإجراءات المطلوبة"}
                />
                {actionQuery && (
                  <button
                    type="button"
                    className="ops-search-clear"
                    onClick={() => setActionQuery("")}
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
            <ul key={actionTab} className="rb-action-list" id="ck-queue-items">
              {filteredActions.slice(0, actionsExpanded ? undefined : ACTION_LIMIT).map((item, index) => (
                <ActionItem
                  key={item.id}
                  index={index + 1}
                  item={item}
                  lang={lang}
                  onAction={onAction}
                  linkedReturn={item.kind === "late_return" && returns.some((row) => `ret-${row.id}` === item.id)}
                />
              ))}
            </ul>
          )}

          {filteredActions.length > ACTION_LIMIT && (
            <button
              className="rb-show-more-btn"
              type="button"
              aria-expanded={actionsExpanded}
              aria-controls="ck-queue-items"
              onClick={() => setActionsExpanded((value) => !value)}
            >
              {actionsExpanded
                ? lang === "fr"
                  ? "Réduire la liste"
                  : "طي القائمة"
                : lang === "fr"
                  ? `Afficher les ${formatCount(filteredActions.length - ACTION_LIMIT)} actions restantes`
                  : `عرض ${formatCount(filteredActions.length - ACTION_LIMIT)} إجراءات أخرى`}
            </button>
          )}
        </section>

        {canNavigate("vehicles") &&
          (snapshot.fleet.length ? (
            <div className="rb-panel ops-fleet-panel">
              <FleetSplit
                slices={snapshot.fleet}
                total={totalVehicles}
                lang={lang}
                blocked={(snapshot.fleet.find((slice) => slice.id === "maintenance")?.count ?? 0)
                  + (snapshot.fleet.find((slice) => slice.id === "out")?.count ?? 0)}
                onOpen={() => onNavigate("vehicles")}
                onCategory={onFleetStatus}
                occupancy={occupancy}
                availableContext={available?.foot}
                availability={available ? { rate: available.availabilityRate ?? 0, count: available.value, total: available.totalActive ?? totalVehicles } : undefined}
                dateSearch={onAvailabilitySearch ? { today: dateDuJourMaroc(now), onApply: onAvailabilitySearch } : undefined}
              />
            </div>
          ) : (
            <section className="rb-panel ops-fleet-panel park-unavailable" aria-labelledby="dispatch-fleet-title">
              <div className="park-map"><span className="instrument-caption">{lang === "fr" ? "Inventaire véhicules" : "جرد المركبات"}</span><h2 id="dispatch-fleet-title" tabIndex={-1}>
                {lang === "fr" ? "État du parc" : "حالة الأسطول"}
              </h2></div>
              <EmptyState icon="fleet" compact title={lang === "fr" ? "Données du parc indisponibles" : "بيانات الأسطول غير متاحة"} />
            </section>
          ))}
      </div>

        {canSeeMovements && (
          <section data-desk-target="ck-activity-title" aria-labelledby="ck-activity-title" className="rb-panel ops-journal">
            <header className="journal-bridge">
              <div>
                <span className="instrument-caption"><span className="bridge-signal" aria-hidden="true"/>{lang === "fr" ? "Régie du parc" : "تنسيق الأسطول"}</span>
                <h2 id="ck-activity-title" tabIndex={-1} className="rb-panel-title">
                  {lang === "fr" ? "Journal des mouvements" : "سجل الحركات"}
                </h2>
                <p className="rb-panel-subtitle">
                  {lang === "fr" ? "Départs du jour et retours à suivre" : "مغادرات اليوم والعودات التي تتطلب المتابعة"}
                </p>
              </div>
              {(departures.length > 0 || todayReturns.length > 0) && <MovementScale departures={departures} returns={todayReturns} lang={lang} active={hoveredMovement ?? focusedMovement}/>}
              <div className="bridge-links">
                <LinkAction onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Réservations" : "الحجوزات"}</LinkAction>
                {canNavigate("calendar") && (
                  <LinkAction onClick={() => onNavigate("calendar")}>{lang === "fr" ? "Calendrier" : "التقويم"}</LinkAction>
                )}
              </div>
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
                  label={tr(MOVEMENT_TABS[tab], lang)}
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
                    type="search"
                    value={movementQuery}
                    onChange={(event) => {
                      setMovementQuery(event.target.value);
                      setMovementsExpanded(false);
                    }}
                    placeholder={lang === "fr" ? "Rechercher véhicule, plaque ou client…" : "ابحث عن مركبة أو لوحة أو عميل…"}
                    aria-label={lang === "fr" ? "Rechercher dans le journal des mouvements" : "البحث في سجل الحركات"}
                  />
                  {movementQuery && (
                    <button
                      type="button"
                      className="ops-search-clear"
                      onClick={() => setMovementQuery("")}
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
                            ? "Aucun mouvement à afficher"
                            : "لا حركات للعرض"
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
          </section>
        )}

        {(hasPerformance || canNavigate("invoices")) && (
          <div className="desk-finance" data-desk-target={hasPerformance ? "ck-kpi-title" : "ck-collections-title"}>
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
                    {snapshot.source === "live" && revenue?.spark && revenue.spark.length > 1 && (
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
              onOpen={() => onNavigate("invoices")}
              onOpenUnbilled={canNavigate("reservations") ? () => onNavigate("reservations") : undefined}
              onAction={onAction}
            />}
          </div>
        )}

      {canNavigate("calendar") && (
        <>
          <div className="rb-grid-planning" data-desk-target="fleet-planning-title">
            <div className="rb-panel ops-planning">
              <FleetPlanning
                now={snapshot.now}
                live={snapshot.source === "live"}
                allowed={["vehicles", "reservations", "clients"].every(canNavigate)}
                preview={snapshot.planning.rows}
                lang={lang}
                onOpen={() => onNavigate("calendar")}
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
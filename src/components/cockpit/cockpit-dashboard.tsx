"use client";

import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { CaretRight } from "@phosphor-icons/react";
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Clock, Phone, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PlateBadge } from "./ck-primitives";
import { FleetPlanning } from "./fleet-planning";
import { ActionItem, FleetSplit, formatMovementAge, invoiceDueLabel, invoiceDueTone } from "./dashboard-components";
import { DailyRevenue } from "./daily-revenue";
import { DispatchHero, formatDashboardDate } from "./dispatch-hero";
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
import { updateDashboardUrl } from "@/lib/cockpit/dashboard-url";
import {
  compactMAD,
  formatCount,
  formatMAD,
  localized,
  sortActions,
  splitClientName,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

const ACTION_CATEGORIES: readonly { id: string; label: Record<Locale, string>; kinds?: ActionKind[] }[] = [
  { id: "critical", label: { fr: "Critiques", ar: "حرجة" } },
  { id: "late", label: { fr: "Retours", ar: "الإرجاعات" }, kinds: ["late_return"] },
  { id: "unpaid", label: { fr: "Impayés", ar: "غير مؤداة" }, kinds: ["unpaid"] },
  { id: "due", label: { fr: "Conformité", ar: "الامتثال" }, kinds: ["document", "infraction", "claim"] },
  { id: "maintenance", label: { fr: "Atelier", ar: "الورشة" }, kinds: ["maintenance"] },
];

const MOVEMENT_TABS = {
  timeline: { fr: "Chronologie", ar: "التسلسل" },
  departures: { fr: "Départs", ar: "المغادرات" },
  returns: { fr: "Retours", ar: "العودات" },
  overdueReturns: { fr: "Retards", ar: "المتأخرة" },
};
type MovementTab = keyof typeof MOVEMENT_TABS;
const movementTabs = Object.keys(MOVEMENT_TABS) as MovementTab[];

const ACTION_LIMIT = 6;
const MOVEMENT_LIMIT = 6;
const PERIOD_KEYS: DashboardPeriodKey[] = ["month", "previous", "week"];

function matchesAction(item: ActionItemData, filter: string) {
  if (filter === "all") return true;
  if (filter === "critical") return item.severity === "critical";
  return ACTION_CATEGORIES.some((category) => category.id === filter && category.kinds?.includes(item.kind));
}

function formatTimeHM(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Casablanca",
  }).format(new Date(iso));
}

/** Détermine l'état réel d'un mouvement par rapport à l'heure courante `now`. */
function movementRealState(row: MovementRow, nowMs: number): "overdue" | "done" | "upcoming" {
  if (row.offsetDays < 0) return "overdue";
  const rowMs = new Date(row.at).getTime();
  const labelFr = (row.status.label.fr || "").toLowerCase();
  if (labelFr.includes("retard")) return "overdue";
  if (labelFr.includes("termin") || labelFr.includes("effectu") || labelFr.includes("clôtur") || labelFr.includes("parti")) {
    return "done";
  }
  // Si l'heure prévue aujourd'hui est déjà passée (ex. 18:52 alors qu'il est 23:00),
  // ne jamais afficher « À venir » : distinguer « Heure passée / à confirmer ».
  if (rowMs <= nowMs) return "done";
  return "upcoming";
}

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
}) {
  const [movementTab, setMovementTab] = React.useState<MovementTab>("timeline");
  const [todayOnly, setTodayOnly] = React.useState(false);
  const [actionCategory, setActionCategory] = React.useState("all");
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const [movementsExpanded, setMovementsExpanded] = React.useState(false);

  const now = React.useMemo(() => new Date(snapshot.now), [snapshot.now]);
  const nowMs = now.getTime();
  const nowHM = formatTimeHM(snapshot.now);

  const periodKey = parseDashboardPeriod(snapshot.period.key ?? null);
  const periodLabels = React.useMemo(
    () => PERIOD_KEYS.map((key) => ({ key, label: dashboardPeriod(now, key).period.label[lang] })),
    [now, lang],
  );

  const revenue = snapshot.kpis.find((kpi) => kpi.id === "revenue");
  const unpaidKpi = snapshot.kpis.find((kpi) => kpi.id === "unpaid");
  const available = snapshot.kpis.find((kpi) => kpi.id === "available");
  const occupancy = snapshot.kpis.find((kpi) => kpi.id === "occupancy");
  const activeKpi = snapshot.kpis.find((kpi) => kpi.id === "active");

  const actions = React.useMemo(() => sortActions(snapshot.actions), [snapshot.actions]);
  const filteredActions = actions.filter((item) => matchesAction(item, actionCategory));
  const visibleActions = actionsExpanded ? filteredActions : filteredActions.slice(0, ACTION_LIMIT);

  // Regroupement par sévérité (Critiques / Cette semaine / À surveiller)
  const groupedActions = React.useMemo(() => {
    const groups: { key: "critical" | "high" | "medium"; label: Record<Locale, string>; items: ActionItemData[] }[] = [
      { key: "critical", label: { fr: "Critiques", ar: "حرجة" }, items: [] },
      { key: "high", label: { fr: "Cette semaine", ar: "هذا الأسبوع" }, items: [] },
      { key: "medium", label: { fr: "À surveiller", ar: "للمتابعة" }, items: [] },
    ];
    for (const item of visibleActions) {
      const target = groups.find((g) => g.key === item.severity) ?? groups[2];
      target.items.push(item);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [visibleActions]);

  const criticalCount = actions.filter((item) => item.severity === "critical").length;
  const hasActionWarning = snapshot.warnings?.some((key) => key.startsWith("actions."));
  const canSeeMovements = canNavigate("reservations");

  const { returns, departures } = snapshot.movements;
  const includesOverdue = movementTab === "overdueReturns" || (!todayOnly && movementTab !== "departures");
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

  // Retards des jours précédents épinglés EN PREMIER, puis chronologie du jour
  const movements = includesOverdue ? [...overdueRows, ...todayRows] : todayRows;
  const visibleMovements = movementsExpanded ? movements : movements.slice(0, MOVEMENT_LIMIT);

  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const availableCount = available?.value ?? snapshot.fleet.find((s) => s.id === "available")?.count ?? null;
  const availablePct = totalVehicles > 0 && availableCount != null ? Math.round((availableCount / totalVehicles) * 100) : null;
  const todayDepCount = snapshot.todayCounts?.departures ?? departures.length;
  const todayRetCount = snapshot.todayCounts?.returns ?? todayReturns.length;
  const overdueCount = activeKpi?.overdueCount ?? overdueRows.length;

  const invoiceRows = actions
    .filter((action) => action.kind === "unpaid")
    .sort((a, b) => (a.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER) - (b.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER));

  const focusSection = (id: string) => {
    const heading = document.getElementById(id);
    heading?.scrollIntoView({ block: "start", behavior: "smooth" });
    heading?.focus({ preventScroll: true });
  };

  const today = jourCivilMaroc(now);
  const todayKey = cleJour(today);
  const yesterdayKey = cleJour(ajouterJours(today, -1));
  const dayKey = (row: MovementRow) => cleJour(jourCivilMaroc(new Date(row.at)));

  const hero = (
    <DispatchHero
      snapshot={snapshot}
      lang={lang}
      loading={loading}
      error={error}
      refreshing={refreshing}
      onRefresh={onRefresh}
      onNew={onNewReservation}
    />
  );

  if (loading) {
    return (
      <div className="r4-dashboard" aria-busy="true">
        {hero}
        <Skeleton className="h-24 w-full rounded-lg" />
        <div className="r4-now-today-grid" aria-hidden="true">
          <div className="space-y-3">
            <Skeleton className="h-6 w-48" />
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
          <div className="space-y-3">
            <Skeleton className="h-6 w-40" />
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="r4-dashboard">
        {hero}
        <ErrorState
          title={lang === "fr" ? "Le tableau de bord n’a pas pu se charger" : "تعذّر تحميل لوحة التحكم"}
          hint={
            lang === "fr"
              ? "Les données n’ont pas été reçues. Aucune saisie n’est perdue : réessaie, ou ouvre directement Réservations."
              : "لم تصل البيانات. لم يُفقد أي شيء."
          }
          onRetry={onRetry}
          retryLabel={lang === "fr" ? "Réessayer" : "إعادة المحاولة"}
        />
      </div>
    );
  }

  // Position pure du marqueur "Maintenant" dans la chronologie du jour
  const nowMarkerIndex = visibleMovements.findIndex(
    (row) => dayKey(row) === todayKey && new Date(row.at).getTime() > nowMs,
  );
  const hasTodayMovements = visibleMovements.some((r) => dayKey(r) === todayKey);

  const revenueCompact = revenue ? compactMAD(revenue.value) : null;
  const unpaidCompact = unpaidKpi ? compactMAD(unpaidKpi.value) : null;

  return (
    <div className="r4-dashboard" aria-busy={refreshing || undefined}>
      {/* 1. Compact Command Band */}
      {hero}

      {/* 2. Integrated Indicator Strip (1 band, 3 distinct questions: Now / Today / Capacity) */}
      <section className="r4-indicator-strip" aria-label={lang === "fr" ? "Indicateurs clés du jour" : "مؤشرات اليوم"}>
        <button
          type="button"
          className="r4-indicator-cell"
          onClick={() => focusSection("ck-actions-title")}
        >
          <span className="r4-indicator-kicker">
            <span>{lang === "fr" ? "Priorités immédiates" : "أولويات فورية"}</span>
            {criticalCount > 0 ? (
              <span className="r4-status-badge" data-status="critical">
                <TriangleAlert size={12} aria-hidden="true" />
                <span>{lang === "fr" ? "Critique" : "حرج"}</span>
              </span>
            ) : (
              <span className="r4-status-badge" data-status="ok">
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>{lang === "fr" ? "Calme" : "مستقر"}</span>
              </span>
            )}
          </span>
          <div className="r4-indicator-main">
            <strong className="r4-indicator-num" dir="ltr">
              {hasActionWarning ? "—" : formatCount(actions.length)}
            </strong>
            <span className="text-xs text-[var(--r4-muted)]">
              {lang === "fr" ? `dont ${formatCount(criticalCount)} critique${criticalCount > 1 ? "s" : ""}` : `منها ${formatCount(criticalCount)} حرجة`}
            </span>
          </div>
          <span className="r4-indicator-meaning">
            {criticalCount > 0
              ? lang === "fr"
                ? "Traiter les retards et impayés critiques en premier."
                : "معالجة التأخيرات والمستحقات الحرجة أولاً."
              : lang === "fr"
                ? "Aucun blocage critique à résoudre."
                : "لا توجد عوائق حرجة حالياً."}
          </span>
        </button>

        {canSeeMovements && (
          <button
            type="button"
            className="r4-indicator-cell"
            onClick={() => focusSection("ck-activity-title")}
          >
            <span className="r4-indicator-kicker">
              <span>{lang === "fr" ? "Activité d’aujourd’hui" : "نشاط اليوم"}</span>
              {overdueCount > 0 ? (
                <span className="r4-status-badge" data-status="warning">
                  <Clock size={12} aria-hidden="true" />
                  <span>{lang === "fr" ? `${formatCount(overdueCount)} en retard` : `${formatCount(overdueCount)} متأخر`}</span>
                </span>
              ) : (
                <span className="r4-status-badge" data-status="info">
                  <Clock size={12} aria-hidden="true" />
                  <span>{lang === "fr" ? "À l’heure" : "في الوقت"}</span>
                </span>
              )}
            </span>
            <div className="r4-indicator-main">
              <strong className="r4-indicator-num" dir="ltr">
                {formatCount(todayDepCount + todayRetCount)}
              </strong>
              <span className="text-xs text-[var(--r4-muted)]">
                {lang === "fr"
                  ? `${formatCount(todayDepCount)} départ${todayDepCount > 1 ? "s" : ""} · ${formatCount(todayRetCount)} retour${todayRetCount > 1 ? "s" : ""}`
                  : `${formatCount(todayDepCount)} مغادرة · ${formatCount(todayRetCount)} عودة`}
              </span>
            </div>
            <span className="r4-indicator-meaning">
              {lang === "fr" ? "Vérifier les remises de clés et clôturer les retours." : "متابعة تسليم المفاتيح وإغلاق العودات."}
            </span>
          </button>
        )}

        {canNavigate("vehicles") && (
          <button
            type="button"
            className="r4-indicator-cell"
            onClick={() => onFleetStatus("available")}
          >
            <span className="r4-indicator-kicker">
              <span>{lang === "fr" ? "Louables maintenant" : "جاهزة للكراء الآن"}</span>
              <span className="r4-status-badge" data-status="ok">
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>{lang === "fr" ? "Disponible" : "متاحة"}</span>
              </span>
            </span>
            <div className="r4-indicator-main">
              <strong className="r4-indicator-num" dir="ltr">
                {availableCount == null ? "—" : formatCount(availableCount)}
              </strong>
              {totalVehicles > 0 && (
                <span className="text-xs text-[var(--r4-muted)]">
                  {lang === "fr" ? `sur ${formatCount(totalVehicles)} véhicules` : `من ${formatCount(totalVehicles)} مركبة`}
                </span>
              )}
            </div>
            {availablePct != null && (
              <div className="r4-capacity-bar" aria-hidden="true">
                <span style={{ width: `${Math.max(4, Math.min(100, availablePct))}%` }} />
              </div>
            )}
            <span className="r4-indicator-meaning">
              {lang === "fr" ? "Cliquer pour ouvrir la liste des véhicules prêts." : "انقر لعرض المركبات الجاهزة."}
            </span>
          </button>
        )}
      </section>

      {/* 3. PRIMARY ABOVE-THE-FOLD SPLIT: NOW (Actions) & TODAY (Timeline) — Both OPEN SECTIONS (No Cards) */}
      <div className="r4-now-today-grid">
        {/* NOW — Operational Actions Grouped by Severity */}
        <section className="r4-open-section" aria-labelledby="ck-actions-title">
          <header className="r4-section-head">
            <div>
              <h2 id="ck-actions-title" tabIndex={-1} className="r4-heading r4-section-title">
                {lang === "fr" ? "À traiter maintenant" : "للمعالجة الآن"}
              </h2>
              <p className="r4-section-sub">
                {lang === "fr" ? "Classé par urgence : critiques, cette semaine, puis suivi." : "مرتبة حسب الأولوية."}
              </p>
            </div>
            {actions.length > 0 && (
              <select
                className="min-h-8 rounded-md border border-[var(--r4-hairline-strong)] bg-[var(--r4-surface)] px-2.5 text-xs font-medium text-[var(--r4-ink)]"
                aria-label={lang === "fr" ? "Filtrer par catégorie" : "تصفية حسب الفئة"}
                value={actionCategory}
                onChange={(e) => {
                  setActionCategory(e.target.value);
                  setActionsExpanded(false);
                }}
              >
                <option value="all">{lang === "fr" ? `Toutes catégories (${formatCount(actions.length)})` : `الكل (${formatCount(actions.length)})`}</option>
                {ACTION_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label[lang]} ({formatCount(actions.filter((a) => matchesAction(a, cat.id)).length)})
                  </option>
                ))}
              </select>
            )}
          </header>

          {hasActionWarning && (
            <p role="status" className="text-xs text-[var(--r4-status-warning)]">
              {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة."}
            </p>
          )}

          {groupedActions.length === 0 ? (
            <EmptyState
              compact
              icon={actions.length || hasActionWarning ? "attention" : "success"}
              title={
                actions.length
                  ? lang === "fr"
                    ? "Aucune action pour ce filtre"
                    : "لا توجد إجراءات لهذا الفلتر"
                  : lang === "fr"
                    ? "Aucune action requise"
                    : "لا يلزم أي إجراء"
              }
            />
          ) : (
            <div className="flex flex-col gap-4" id="ck-queue-items">
              {groupedActions.map((group) => (
                <div key={group.key} className="r4-action-group">
                  <h3 className="r4-action-group-label">
                    <span>{group.label[lang]}</span>
                    <span className="tabular-nums" dir="ltr">({formatCount(group.items.length)})</span>
                  </h3>
                  <ul className="r4-action-list">
                    {group.items.map((item) => (
                      <ActionItem key={item.id} item={item} lang={lang} onAction={onAction} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {filteredActions.length > ACTION_LIMIT && (
            <button
              type="button"
              className="r4-btn-neutral w-full"
              aria-expanded={actionsExpanded}
              aria-controls="ck-queue-items"
              onClick={() => setActionsExpanded((v) => !v)}
            >
              {actionsExpanded
                ? lang === "fr"
                  ? "Réduire la liste"
                  : "طي القائمة"
                : lang === "fr"
                  ? `Afficher ${formatCount(filteredActions.length - ACTION_LIMIT)} autre${filteredActions.length - ACTION_LIMIT > 1 ? "s" : ""} action${filteredActions.length - ACTION_LIMIT > 1 ? "s" : ""}`
                  : `عرض ${formatCount(filteredActions.length - ACTION_LIMIT)} إجراءات أخرى`}
            </button>
          )}
        </section>

        {/* TODAY — Chronological Timeline with Real "Now" Marker */}
        {canSeeMovements && (
          <section className="r4-open-section" aria-labelledby="ck-activity-title">
            <header className="r4-section-head">
              <div>
                <h2 id="ck-activity-title" tabIndex={-1} className="r4-heading r4-section-title">
                  {lang === "fr" ? "Aujourd’hui" : "اليوم"}
                </h2>
                <p className="r4-section-sub">
                  {lang === "fr" ? "Retards antérieurs épinglés, puis chronologie du jour." : "المتأخرات أولاً ثم جدول اليوم."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="text-xs font-semibold text-[var(--r4-ink)] underline-offset-4 hover:underline"
              >
                {lang === "fr" ? "Réservations" : "الحجوزات"}
              </button>
            </header>

            <div className="r4-controls-bar">
              <div
                role="tablist"
                aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
                className="r4-tabs"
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
                  setMovementTab(next);
                  setMovementsExpanded(false);
                  document.getElementById(`ck-tab-${next}`)?.focus();
                }}
              >
                {movementTabs.map((tab) => (
                  <button
                    key={tab}
                    id={`ck-tab-${tab}`}
                    type="button"
                    role="tab"
                    aria-selected={movementTab === tab}
                    aria-controls="ck-panel-movements"
                    tabIndex={movementTab === tab ? 0 : -1}
                    onClick={() => {
                      setMovementTab(tab);
                      setMovementsExpanded(false);
                    }}
                    className="r4-tab"
                  >
                    {tr(MOVEMENT_TABS[tab], lang)}
                  </button>
                ))}
              </div>

              {(movementTab === "timeline" || movementTab === "returns") && (
                <label className="r4-checkbox-label">
                  <input
                    type="checkbox"
                    className="r4-checkbox"
                    checked={todayOnly}
                    onChange={(e) => {
                      setTodayOnly(e.target.checked);
                      setMovementsExpanded(false);
                    }}
                  />
                  <span>{lang === "fr" ? "Aujourd’hui uniquement" : "اليوم فقط"}</span>
                </label>
              )}
            </div>

            <div id="ck-panel-movements" role="tabpanel" aria-labelledby={`ck-tab-${movementTab}`}>
              {visibleMovements.length === 0 ? (
                <EmptyState compact icon="calendar" title={lang === "fr" ? "Aucun mouvement à afficher" : "لا حركات للعرض"} />
              ) : (
                <ol className="r4-timeline-list">
                  {visibleMovements.map((row, index) => {
                    const shouldInsertNowBefore = index === nowMarkerIndex;

                    return (
                      <React.Fragment key={`${row.kind}:${row.id}`}>
                        {shouldInsertNowBefore && (
                          <li className="r4-now-marker" aria-label={lang === "fr" ? `Heure actuelle ${nowHM}` : `الوقت الحالي ${nowHM}`}>
                            <span dir="ltr">{lang === "fr" ? `Maintenant · ${nowHM}` : `الآن · ${nowHM}`}</span>
                          </li>
                        )}
                        <TimelineRow
                          row={row}
                          nowMs={nowMs}
                          lang={lang}
                          dayLabel={
                            dayKey(row) === todayKey
                              ? null
                              : dayKey(row) === yesterdayKey
                                ? lang === "fr"
                                  ? "Hier"
                                  : "أمس"
                                : formatDashboardDate(new Date(row.at), lang)
                          }
                          onAction={onMovementAction}
                        />
                      </React.Fragment>
                    );
                  })}
                  {nowMarkerIndex === -1 && hasTodayMovements && (
                    <li className="r4-now-marker">
                      <span dir="ltr">{lang === "fr" ? `Maintenant · ${nowHM}` : `الآن · ${nowHM}`}</span>
                    </li>
                  )}
                </ol>
              )}

              {movements.length > MOVEMENT_LIMIT && (
                <button
                  type="button"
                  className="r4-btn-neutral mt-3 w-full"
                  aria-expanded={movementsExpanded}
                  onClick={() => setMovementsExpanded((v) => !v)}
                >
                  <span>
                    {movementsExpanded
                      ? lang === "fr"
                        ? "Réduire"
                        : "طي"
                      : lang === "fr"
                        ? `Afficher la suite (+${formatCount(movements.length - MOVEMENT_LIMIT)})`
                        : `عرض المزيد (+${formatCount(movements.length - MOVEMENT_LIMIT)})`}
                  </span>
                  <CaretRight size={14} className={movementsExpanded ? "rotate-90" : undefined} aria-hidden="true" />
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* 4. ANALYTICAL ZONE — The ONLY 2 Elevated Panels: FLEET & FINANCE */}
      <div className="r4-analytical-grid">
        {canNavigate("vehicles") && (
          <div className="r4-elevated-panel">
            {snapshot.fleet.length ? (
              <FleetSplit
                slices={snapshot.fleet}
                total={totalVehicles}
                lang={lang}
                blocked={snapshot.fleet.find((slice) => slice.id === "maintenance")?.count ?? 0}
                onOpen={() => onNavigate("vehicles")}
                onCategory={onFleetStatus}
                occupancy={occupancy}
                availableContext={available?.foot}
                dateSearch={onAvailabilitySearch ? { today: dateDuJourMaroc(now), onApply: onAvailabilitySearch } : undefined}
              />
            ) : (
              <EmptyState icon="fleet" compact title={lang === "fr" ? "Données du parc indisponibles" : "بيانات الأسطول غير متاحة"} />
            )}
          </div>
        )}

        <section className="r4-elevated-panel" aria-labelledby="ck-kpi-title">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 id="ck-kpi-title" tabIndex={-1} className="r4-heading r4-section-title">
                {lang === "fr" ? "Finances & Résultats" : "المالية والنتائج"}
              </h2>
              <p className="r4-section-sub">{tr(snapshot.period.label, lang)}</p>
            </div>
            <div className="r4-tabs" role="group" aria-label={lang === "fr" ? "Période" : "الفترة"}>
              {periodLabels.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  className="r4-tab"
                  aria-pressed={key === periodKey}
                  onClick={() => updateDashboardUrl({ period: key })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Clearly Labeled Financial Figures — Inline smaller MAD, no wrapping */}
          <div className="r4-finance-figures">
            <div className="r4-finance-metric">
              <span className="r4-finance-label">{lang === "fr" ? "Réservé TTC" : "قيمة الحجوزات"}</span>
              <span className="r4-finance-value" dir="ltr" title={revenueCompact?.full}>
                {revenueCompact ? revenueCompact.value.replace(/\s*MAD$/, "") : "—"}
                {revenueCompact && <span className="r4-finance-unit">MAD</span>}
              </span>
              <span className="r4-finance-scope">{tr(snapshot.period.label, lang)}</span>
            </div>

            <div className="r4-finance-metric">
              <span className="r4-finance-label">{lang === "fr" ? "Encaissé réel" : "المقبوض فعلياً"}</span>
              <span className="r4-finance-value text-[var(--r4-muted)]">
                {lang === "fr" ? "Non suivi" : "غير متتبع"}
              </span>
              <span className="r4-finance-scope">
                {lang === "fr" ? "Jamais déduit des réservations" : "لا يُستنتج من الحجوزات"}
              </span>
            </div>

            <div className="r4-finance-metric">
              <span className="r4-finance-label">{lang === "fr" ? "Solde impayé" : "الرصيد غير المؤدى"}</span>
              <span className="r4-finance-value" dir="ltr" title={unpaidCompact?.full}>
                {unpaidCompact ? unpaidCompact.value.replace(/\s*MAD$/, "") : "—"}
                {unpaidCompact && <span className="r4-finance-unit">MAD</span>}
              </span>
              <span className="r4-finance-scope">
                {lang === "fr"
                  ? `Global · ${formatCount(unpaidKpi?.unpaidCount ?? invoiceRows.length)} dossier${(unpaidKpi?.unpaidCount ?? invoiceRows.length) > 1 ? "s" : ""}`
                  : `إجمالي · ${formatCount(unpaidKpi?.unpaidCount ?? invoiceRows.length)} ملف`}
              </span>
            </div>
          </div>

          {revenue?.spark && revenue.spark.length > 0 && (
            <DailyRevenue key={snapshot.period.from} values={revenue.spark} start={snapshot.period.from} lang={lang} />
          )}
        </section>
      </div>

      {/* 5. PLANNING & COLLECTIONS — Open Sections (No extra boxed cards) */}
      {canNavigate("calendar") && (
        <section className="r4-open-section">
          <FleetPlanning
            now={snapshot.now}
            live={snapshot.source === "live"}
            allowed={["vehicles", "reservations", "clients"].every(canNavigate)}
            preview={snapshot.planning.rows}
            lang={lang}
            onOpen={() => onNavigate("calendar")}
          />
        </section>
      )}

      {canNavigate("invoices") && invoiceRows.length > 0 && (
        <section className="r4-open-section" aria-labelledby="ck-collections-title">
          <header className="r4-section-head">
            <div>
              <h2 id="ck-collections-title" className="r4-heading r4-section-title">
                {lang === "fr" ? "Recouvrement" : "التحصيل"}
              </h2>
              <p className="r4-section-sub">
                {lang === "fr" ? "Factures avec un solde restant à encaisser." : "الفواتير ذات رصيد مستحق."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("invoices")}
              className="text-xs font-semibold text-[var(--r4-ink)] underline-offset-4 hover:underline"
            >
              {lang === "fr" ? "Ouvrir les factures" : "فتح الفواتير"}
            </button>
          </header>
          <ul className="divide-y divide-[var(--r4-hairline)]">
            {invoiceRows.slice(0, 4).map((action) => (
              <li key={action.id}>
                <button
                  type="button"
                  onClick={() => onAction(action)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-2 py-2.5 text-start transition-colors hover:bg-[var(--r4-surface-subtle)]"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold text-[var(--r4-ink)]">
                      <bdi>{localized(action.title, lang)}</bdi>
                    </span>
                    <span className="block text-xs text-[var(--r4-muted)]" data-due-tone={invoiceDueTone(action.invoiceDueInDays)}>
                      {invoiceDueLabel(action.invoiceDueInDays, lang)}
                    </span>
                  </span>
                  <Amount value={formatMAD(action.amount ?? 0)} size="sm" dir="ltr" className="shrink-0 font-semibold tabular-nums" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {snapshot.notices.length > 0 && (
        <section aria-label={lang === "fr" ? "Pour information" : "للعلم"} className="r4-notices-band">
          <button
            type="button"
            onClick={() => onNavigate("settings")}
            className="text-xs font-semibold text-[var(--r4-ink)] underline-offset-4 hover:underline"
          >
            {lang === "fr" ? "Pour information" : "للعلم"}
          </button>
          {snapshot.notices.slice(0, 2).map((notice) => (
            <span key={notice.id} className="truncate text-xs text-[var(--r4-muted)]" title={tr(notice.message, lang)}>
              · {tr(notice.message, lang)}
            </span>
          ))}
        </section>
      )}
    </div>
  );
}

function TimelineRow({
  row,
  nowMs,
  lang,
  dayLabel,
  onAction,
}: {
  row: MovementRow;
  nowMs: number;
  lang: Locale;
  dayLabel: string | null;
  onAction?: (row: MovementRow) => void;
}) {
  const { display } = splitClientName(row.client);
  const time = formatTimeHM(row.at);
  const state = movementRealState(row, nowMs);
  const agePill = formatMovementAge(row, lang);
  const departure = row.kind === "departure";
  const EventIcon = departure ? ArrowUpFromLine : ArrowDownToLine;
  const phone = row.phone.trim();

  const statusBadge =
    state === "overdue"
      ? { status: "critical", label: agePill?.label ?? (lang === "fr" ? "En retard" : "متأخر") }
      : state === "done"
        ? { status: "done", label: lang === "fr" ? "Passé" : "منقضٍ" }
        : { status: "info", label: lang === "fr" ? "À venir" : "قادم" };

  return (
    <li className="r4-timeline-item" data-state={state}>
      <div className="flex flex-col items-start gap-0.5">
        <span className="r4-code text-xs font-bold text-[var(--r4-ink)]" dir="ltr">
          {time}
        </span>
        {dayLabel && <span className="text-[11px] text-[var(--r4-muted)]">{dayLabel}</span>}
      </div>

      <button
        type="button"
        onClick={() => onAction?.(row)}
        disabled={!onAction}
        className="flex min-w-0 flex-col gap-1 text-start bg-transparent border-0 p-0 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <EventIcon size={13} className="text-[var(--r4-muted)]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--r4-muted)]">
            {departure ? (lang === "fr" ? "Départ" : "مغادرة") : lang === "fr" ? "Retour" : "عودة"}
          </span>
          <span className="r4-status-badge" data-status={statusBadge.status}>
            <span>{statusBadge.label}</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--r4-ink)]">
          <strong className="font-semibold">{row.vehicle}</strong>
          <PlateBadge plate={row.plate} compact />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--r4-muted)]">
          <span>{display}</span>
          {typeof row.balance === "number" && row.balance > 0 && (
            <span className="font-semibold tabular-nums text-[var(--r4-ink)]" dir="ltr">
              {formatMAD(row.balance)}
            </span>
          )}
        </div>
      </button>

      {phone && (
        <Button asChild variant="ghost" size="icon" className="min-h-11 min-w-11 shrink-0">
          <a href={"tel:" + phone.replace(/[\s()-]/g, "")} aria-label={(lang === "fr" ? "Appeler " : "اتصال ") + display}>
            <Phone size={15} aria-hidden="true" />
          </a>
        </Button>
      )}
    </li>
  );
}

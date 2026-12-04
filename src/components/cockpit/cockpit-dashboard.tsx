"use client";

import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { CaretRight } from "@phosphor-icons/react";
import { ArrowDown, ArrowDownToLine, ArrowRight, ArrowUpFromLine, CarFront, Phone, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ErrorState, PlateBadge } from "./ck-primitives";
import { FleetPlanning } from "./fleet-planning";
import { ActionItem, FleetSplit, KpiBand, formatMovementAge, invoiceDueLabel, invoiceDueTone } from "./dashboard-components";
import { DailyRevenue } from "./daily-revenue";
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
import { updateDashboardUrl } from "@/lib/cockpit/dashboard-url";
import {
  formatCount,
  formatMAD,
  localized,
  plural,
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

const ACTION_URGENCIES = [
  { id: "all", label: { fr: "Tous", ar: "الكل" } },
  { id: "urgent", label: { fr: "Urgents", ar: "عاجلة" } },
  { id: "watch", label: { fr: "À surveiller", ar: "للمتابعة" } },
];

function matchesAction(item: ActionItemData, filter: string) {
  if (filter === "all") return true;
  if (filter === "urgent") return item.severity !== "medium";
  if (filter === "watch") return item.severity === "medium";
  if (filter === "critical") return item.severity === "critical";
  return ACTION_CATEGORIES.some(category => category.id === filter && category.kinds?.includes(item.kind));
}

/* Options du contrôle de période (D4, direction « Plein Jour ») :
   l'ordre suit la maquette (en cours / dernier / 7 jours). */
const MOVEMENT_TABS = {
  timeline: { fr: "Chronologie", ar: "التسلسل الزمني" },
  departures: { fr: "Départs", ar: "المغادرات" },
  returns: { fr: "Retours", ar: "العودات" },
  overdueReturns: { fr: "Retards antérieurs", ar: "الإرجاعات المتأخرة" },
};
type MovementTab = keyof typeof MOVEMENT_TABS;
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
  refreshing,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  /** Action principale de l'écran. Absente quand le rôle ne peut pas
      créer de réservation : le CTA n'est alors pas rendu (jamais un
      bouton inerte). */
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
  const [actionTab, setActionTab] = React.useState("all");
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const [movementsExpanded, setMovementsExpanded] = React.useState(false);
  const now = React.useMemo(() => new Date(snapshot.now), [snapshot.now]);
  /* Période financière (D4, direction « Plein Jour ») : la clé vient
     de l'URL (`snapshot.period.key`, validée par
     `parseDashboardPeriod`) ; les trois libellés du contrôle viennent
     de `dashboardPeriod` (chaînes serveur existantes, aucune
     formulation nouvelle) ; le basculement passe par
     `updateDashboardUrl`, déjà consommé par `CockpitLive` /
     `CockpitDemoView` (re-fetch / re-calcul du snapshot). Aucun état
     local : l'URL est la seule source de vérité. */
  const periodKey = parseDashboardPeriod(snapshot.period.key ?? null);
  const periodLabels = React.useMemo(
    () => PERIOD_KEYS.map((key) => ({ key, label: dashboardPeriod(now, key).period.label[lang] })),
    [now, lang],
  );
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue");
  const revenueCompare = revenue?.compareLabel;

  const actions = React.useMemo(() => sortActions(snapshot.actions), [snapshot.actions]);
  const { returns, departures } = snapshot.movements;

  const criticalCount = actions.filter(item => item.severity === "critical").length;
  const tone = criticalCount ? "danger" : actions.some(item => item.severity === "high") ? "warning" : "success";
  const filteredActions = actions.filter(item => matchesAction(item, actionTab));
  const category = ACTION_CATEGORIES.find(option => option.id === actionTab);
  const actionCount = (filter: string) => formatCount(actions.filter(item => matchesAction(item, filter)).length);
  const hasActionWarning = snapshot.warnings?.some(key => key.startsWith("actions."));
  const canSeeMovements = canNavigate("reservations");
  const includesOverdue = movementTab === "overdueReturns" || (!todayOnly && movementTab !== "departures");
  const hasMovementWarning = snapshot.warnings?.some(key =>
    (key === "movements.departures" && (movementTab === "departures" || movementTab === "timeline")) ||
    (key === "movements.returns" && (movementTab === "returns" || movementTab === "timeline")) ||
    (key === "movements.overdueReturns" && includesOverdue));
  const overdueRows = returns.filter(row => row.offsetDays < 0).sort((a, b) => a.at.localeCompare(b.at));
  const todayReturns = returns.filter(row => row.offsetDays === 0);
  const todayRows = (movementTab === "timeline" ? [...departures, ...todayReturns]
    : movementTab === "returns" ? [...todayReturns] : movementTab === "departures" ? [...departures] : [])
    .sort((a, b) => a.at.localeCompare(b.at));
  const movements = includesOverdue ? [...todayRows, ...overdueRows] : todayRows;
  // Compteurs exhaustifs, aperçus distincts pour aujourd’hui et les jours précédents.
  const dayCounts = snapshot.todayCounts;
  const expectedToday = movementTab === "departures" ? dayCounts?.departures
    : movementTab === "returns" ? dayCounts?.returns
    : movementTab === "timeline" && dayCounts?.departures != null && dayCounts.returns != null
      ? dayCounts.departures + dayCounts.returns : null;
  const partialToday = expectedToday != null && expectedToday > todayRows.length;
  const overdue = snapshot.kpis.find(kpi => kpi.id === "active")?.overdueCount;
  const partialOverdue = includesOverdue && overdue != null && overdue > overdueRows.length;
  const available = snapshot.kpis.find(kpi => kpi.id === "available");
  const occupancy = snapshot.kpis.find(kpi => kpi.id === "occupancy");
  const hasPerformance = snapshot.kpis.some(kpi => kpi.id !== "available" && kpi.id !== "occupancy");

  const focusSection = (id: string) => {
    const heading = document.getElementById(id);
    heading?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
  };
  const selectActionTab = (tab: string) => {
    if (tab === actionTab) return;
    setActionTab(tab);
    setActionsExpanded(false);
  };
  const selectMovementTab = (tab: typeof movementTab) => {
    if (tab === movementTab) return;
    setMovementTab(tab);
    setMovementsExpanded(false);
  };
  const today = jourCivilMaroc(now);
  const todayKey = cleJour(today);
  const yesterdayKey = cleJour(ajouterJours(today, -1));
  const movementDate = new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Casablanca",
  });
  const dayKey = (row: MovementRow) => cleJour(jourCivilMaroc(new Date(row.at)));
  const renderMovements = (items: MovementRow[], previous?: MovementRow) => (
    <ol className="dispatch-ops-list dispatch-ops-movements">
      {items.map((row, index) => {
        const before = items[index - 1] ?? previous;
        const key = dayKey(row);
        return <React.Fragment key={`${row.kind}:${row.id}`}>
          {(!before || dayKey(before) !== key) &&
            <li className="dispatch-ops-group"><h3>
              {key === todayKey ? (lang === "fr" ? "Aujourd’hui" : "اليوم")
                : key === yesterdayKey ? (lang === "fr" ? "Hier" : "أمس")
                : <time dateTime={key}>{movementDate.format(new Date(row.at))}</time>}
            </h3></li>}
          <ActivityRow row={row} lang={lang} onAction={onMovementAction} />
        </React.Fragment>;
      })}
    </ol>
  );

  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const invoiceRows = actions.filter(action => action.kind === "unpaid")
    .sort((a, b) => (a.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER) - (b.invoiceDueInDays ?? Number.MAX_SAFE_INTEGER));
  const isLive = snapshot.source === "live";

  const hero = <DispatchHero snapshot={snapshot} lang={lang}
    status={hasActionWarning ? (lang === "fr" ? "Certains dossiers n’ont pas pu être chargés." : "تعذّر تحميل بعض الملفات.")
      : criticalCount > 0 ? (lang === "fr" ? "Priorités critiques à traiter" : "أولويات حرجة للمعالجة")
      : actions.length ? (lang === "fr" ? "Dossiers à suivre" : "ملفات للمتابعة")
      : (lang === "fr" ? "Aucun dossier signalé" : "لا ملفات مسجلة")}
    tone={hasActionWarning ? "warning" : tone}
    loading={loading} error={error} refreshing={refreshing} onRefresh={onRefresh} onNew={onNewReservation}>
      {!loading && !error && (
        <nav className="dispatch-overview-jumps" aria-label={lang === "fr" ? "Accès rapide au tableau de bord" : "وصول سريع إلى لوحة التحكم"}>
          {[
            { target: "ck-actions-title", label: lang === "fr" ? "Actions" : "الإجراءات", show: true },
            { target: "ck-activity-title", label: lang === "fr" ? "Mouvements" : "الحركات", show: canSeeMovements },
            { target: "dispatch-fleet-title", label: lang === "fr" ? "Flotte" : "الأسطول", show: canNavigate("vehicles") },
            { target: "ck-kpi-title", label: lang === "fr" ? "Bilan" : "الأداء", show: hasPerformance },
          ].filter(item => item.show).map(({ target, label }) => <button key={label} type="button"
            onClick={() => focusSection(target)}>{label}<ArrowDown size={12} aria-hidden="true" /></button>)}
        </nav>
      )}
    </DispatchHero>;

  const brief = [
    { id: "critical", Icon: TriangleAlert, label: lang === "fr" ? "Dossiers critiques" : "ملفات حرجة", value: hasActionWarning ? undefined : criticalCount,
      hint: isLive ? (lang === "fr" ? "Dans l’aperçu" : "في المعاينة") : (lang === "fr" ? "Priorités signalées" : "الأولويات المسجلة"),
      tone: criticalCount ? "danger" : "neutral", onSelect: () => {
        if (criticalCount) selectActionTab("critical");
        focusSection("ck-actions-title");
      }, visible: true },
    { id: "available", Icon: CarFront, label: lang === "fr" ? "Véhicules disponibles" : "مركبات متوفرة", value: available?.value,
      hint: totalVehicles ? (lang === "fr" ? `Sur ${formatCount(totalVehicles)} véhicules` : `من ${formatCount(totalVehicles)} مركبة`) : undefined,
      tone: "success", onSelect: () => onFleetStatus("available"), visible: canNavigate("vehicles") },
    { id: "departure", Icon: ArrowUpFromLine, label: lang === "fr" ? "Départs aujourd’hui" : "مغادرات اليوم", value: snapshot.todayCounts?.departures,
      hint: lang === "fr" ? "Prévus" : "مجدولة", tone: "neutral", onSelect: () => {
        setTodayOnly(true);
        setMovementsExpanded(false);
        selectMovementTab("departures");
        focusSection("ck-activity-title");
      }, visible: canSeeMovements },
    { id: "return", Icon: ArrowDownToLine, label: lang === "fr" ? "Retours aujourd’hui" : "عودات اليوم", value: snapshot.todayCounts?.returns,
      hint: overdue ? (lang === "fr" ? `+${formatCount(overdue)} en retard avant aujourd’hui` : `+${formatCount(overdue)} متأخرة قبل اليوم`)
        : (lang === "fr" ? "Attendus" : "منتظرة"),
      tone: overdue ? "warning" : "neutral", onSelect: () => {
        setTodayOnly(true);
        setMovementsExpanded(false);
        selectMovementTab("returns");
        focusSection("ck-activity-title");
      }, visible: canSeeMovements },
  ].filter(metric => metric.visible);

  if (loading) {
    return (
      <div className="dispatch-dashboard dispatch-command-center" aria-busy="true">
        {hero}
        <div className="dispatch-command-brief" aria-hidden="true">
          {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-16" />)}
        </div>
        <div className="dispatch-work-grid" aria-hidden="true">
          {[0, 1].map(column => (
            <div className="dispatch-panel dispatch-stack-loading" key={column}>
              <Skeleton className="h-6 w-40" />
              {[0, 1, 2].map(row => <Skeleton className="h-12 w-full" key={row} />)}
            </div>
          ))}
        </div>
        <KpiBand kpis={[]} lang={lang} loading onNavigate={onNavigate} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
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

  return (
    <div className="dispatch-dashboard dispatch-command-center" aria-busy={refreshing || undefined}>
      {hero}
      <section className="dispatch-command-brief" aria-label={lang === "fr" ? "Situation du jour" : "وضع اليوم"}>
        {brief.map(metric => <button key={metric.label} type="button" className="dispatch-command-metric midnight-card midnight-card-tier-b"
          data-card-tier="b"
          data-tone={metric.tone} data-metric={metric.id} onClick={metric.onSelect}>
          <span className="vivid-only dispatch-metric-symbol" aria-hidden="true"><metric.Icon size={21} /></span>
          <span>{metric.label}</span>
          <strong dir="ltr">{metric.value == null ? "—" : formatCount(metric.value)}</strong>
          <small>{metric.value == null ? (lang === "fr" ? "Non disponible" : "غير متاح") : metric.hint}</small>
          <ArrowRight size={14} aria-hidden="true" />
        </button>)}
      </section>
      <div className="dispatch-band-label"><span>01</span>{lang === "fr" ? "Exploitation" : "العمليات"}</div>
      <div className="dispatch-work-grid">
        <section aria-labelledby="ck-actions-title" className="dispatch-panel midnight-card midnight-card-tier-c dispatch-action-panel" data-card-tier="c">
          <header className="action-queue-heading">
            <div>
              <h2 id="ck-actions-title" tabIndex={-1} className="dispatch-command-title">
                {lang === "fr" ? "Actions à traiter" : "إجراءات للمعالجة"}
              </h2>
              <p>{isLive ? (lang === "fr" ? "Aperçu des dossiers" : "معاينة الملفات")
                : (lang === "fr" ? "Dossiers prioritaires" : "الملفات ذات الأولوية")}</p>
            </div>
            <span className="action-queue-total" role="status">
              {lang === "fr" ? `${plural(actions.length, "action")}${(isLive || hasActionWarning) ? (actions.length <= 1 ? " affichée" : " affichées") : ""}`
                : `${formatCount(actions.length)} إجراء${isLive || hasActionWarning ? " ظاهر" : ""}`}
            </span>
          </header>

          {hasActionWarning && <p role="status" className="dispatch-data-notice">
            {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}
          </p>}
          {actions.length > 0 && (
            <div className="action-queue-filters">
              <div className="action-queue-urgency" role="group" aria-label={lang === "fr" ? "Urgence" : "الأولوية"}>
                {ACTION_URGENCIES.map(option => (
                  <button key={option.id} type="button" aria-pressed={actionTab === option.id}
                    onClick={() => selectActionTab(option.id)}>
                    {option.label[lang]} <span>{actionCount(option.id)}</span>
                  </button>
                ))}
              </div>
              <select aria-label={lang === "fr" ? "Catégorie" : "الفئة"} value={category?.id ?? ""}
                onChange={event => selectActionTab(event.target.value || "all")}>
                <option value="">{lang === "fr" ? "Catégorie" : "الفئة"}</option>
                {ACTION_CATEGORIES.map(option => (
                  <option key={option.id} value={option.id}>{option.label[lang]} ({actionCount(option.id)})</option>
                ))}
              </select>
            </div>
          )}
          {filteredActions.length === 0 ? (
            <div className="action-queue-empty">
              <EmptyState compact icon={actions.length || hasActionWarning ? "attention" : "success"}
                title={actions.length ? (lang === "fr" ? "Aucune action pour ce filtre" : "لا توجد إجراءات لهذا الفلتر")
                  : hasActionWarning ? (lang === "fr" ? "Dossiers indisponibles" : "الملفات غير متاحة")
                  : (lang === "fr" ? "Aucune action requise" : "لا يلزم أي إجراء")}
                hint={!actions.length && !hasActionWarning
                  ? (lang === "fr" ? "Les dossiers qui nécessitent votre attention s’afficheront ici." : "ستظهر هنا الملفات التي تتطلب انتباهك.")
                  : undefined}
              />
            </div>
          ) : (
            <ul className="action-queue-list" id="ck-queue-items">
              {filteredActions.slice(0, actionsExpanded ? undefined : ACTION_LIMIT).map(item => (
                <ActionItem key={item.id} item={item} lang={lang} onAction={onAction}
                  linkedReturn={item.kind === "late_return" && returns.some(row => `ret-${row.id}` === item.id)} />
              ))}
            </ul>
          )}
          {filteredActions.length > ACTION_LIMIT && (
            <button className="action-queue-more" type="button" aria-expanded={actionsExpanded}
              aria-controls="ck-queue-items" onClick={() => setActionsExpanded(value => !value)}>
              {actionsExpanded ? (lang === "fr" ? "Réduire la liste" : "طي القائمة")
                : lang === "fr" ? `Afficher les ${formatCount(filteredActions.length - ACTION_LIMIT)} actions restantes de l’aperçu`
                : `عرض ${formatCount(filteredActions.length - ACTION_LIMIT)} إجراءات أخرى في المعاينة`}
            </button>
          )}
        </section>

        {canNavigate("vehicles") && (snapshot.fleet.length ? (
          <FleetSplit slices={snapshot.fleet} total={totalVehicles} lang={lang}
            blocked={snapshot.fleet.find(slice => slice.id === "maintenance")?.count ?? 0}
            onOpen={() => onNavigate("vehicles")} onCategory={onFleetStatus} occupancy={occupancy} availableContext={available?.foot}
            dateSearch={onAvailabilitySearch ? { today: dateDuJourMaroc(now), onApply: onAvailabilitySearch } : undefined} />
        ) : (
          <section className="dispatch-panel midnight-card midnight-card-tier-c dispatch-fleet" data-card-tier="c" aria-labelledby="dispatch-fleet-title">
            <div className="dispatch-fleet-heading">
              <h2 id="dispatch-fleet-title" tabIndex={-1}>{lang === "fr" ? "État du parc" : "حالة الأسطول"}</h2>
            </div>
            <EmptyState icon="fleet" compact title={lang === "fr" ? "Données du parc indisponibles" : "بيانات الأسطول غير متاحة"} />
          </section>
        ))}

      </div>
      <div className="dispatch-band-label"><span>02</span>{lang === "fr" ? "Pilotage" : "المتابعة"}</div>
      <div className="dispatch-command-insights">
        {canSeeMovements && <section aria-labelledby="ck-activity-title" className="dispatch-panel midnight-card midnight-card-tier-c dispatch-movement-panel" data-card-tier="c">
          <header className="dispatch-ops-header">
            <div>
              <h2 id="ck-activity-title" tabIndex={-1} className="dispatch-command-title">
                {lang === "fr" ? "Journal des mouvements" : "سجل الحركات"}
              </h2>
              <p>{lang === "fr" ? "Départs du jour et retours à suivre" : "مغادرات اليوم والعودات التي تتطلب المتابعة"}</p>
            </div>
            <div className="dispatch-ops-links">
              <LinkAction onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Voir les réservations" : "عرض الحجوزات"}</LinkAction>
              {canNavigate("calendar") && <LinkAction onClick={() => onNavigate("calendar")}>
                {lang === "fr" ? "Calendrier" : "التقويم"}
              </LinkAction>}
            </div>
          </header>
          <div role="tablist" aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
            className="dispatch-queue-tabs dispatch-timeline-tabs"
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const delta = (event.key === "ArrowRight" ? 1 : -1) * (lang === "ar" ? -1 : 1);
              const index = movementTabs.indexOf(movementTab);
              const next = event.key === "Home" ? movementTabs[0] : event.key === "End" ? movementTabs[movementTabs.length - 1]
                : movementTabs[(index + delta + movementTabs.length) % movementTabs.length];
              selectMovementTab(next);
              document.getElementById(`ck-tab-${next}`)?.focus();
            }}>
            {movementTabs.map(tab => <TabButton key={tab} id={`ck-tab-${tab}`} controlsId="ck-panel-movements"
              active={movementTab === tab} onClick={() => selectMovementTab(tab)}
              label={tr(MOVEMENT_TABS[tab], lang)} />)}
          </div>
          {(movementTab === "timeline" || movementTab === "returns") &&
            <label className="studio-today"><input type="checkbox" checked={todayOnly} onChange={event => { setTodayOnly(event.target.checked); setMovementsExpanded(false); }} />
              {lang === "fr" ? "Aujourd’hui uniquement" : "اليوم فقط"}</label>}
          <div id="ck-panel-movements" role="tabpanel" aria-labelledby={`ck-tab-${movementTab}`}>
            {hasMovementWarning && <p role="status" className="dispatch-data-notice">
              {lang === "fr" ? "Certains mouvements n’ont pas pu être chargés." : "تعذّر تحميل بعض الحركات."}
            </p>}
            {partialToday && <p className="dispatch-data-notice">
              {lang === "fr" ? `Aperçu : ${todayRows.length} sur ${expectedToday} mouvements du jour.` : `معاينة: ${todayRows.length} من ${expectedToday} حركة اليوم.`}{" "}
              <button type="button" className="underline" onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}</button>
            </p>}
            {partialOverdue && <p className="dispatch-data-notice">
              {lang === "fr" ? `Aperçu : ${overdueRows.length} sur ${overdue} retours en retard avant aujourd’hui.`
                : `معاينة: ${overdueRows.length} من ${overdue} إرجاعات متأخرة قبل اليوم.`}{" "}
              <button type="button" className="underline" onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}</button>
            </p>}
            {movements.length === 0 ? (
              !hasMovementWarning && !partialToday && !partialOverdue && <div className="p-4"><EmptyState compact icon="calendar"
                title={lang === "fr" ? "Aucun mouvement à afficher" : "لا حركات للعرض"} /></div>
            ) : <>
              {renderMovements(movements.slice(0, MOVEMENT_LIMIT))}
              <OverviewDisclosure id="ck-more-movements" label={lang === "fr" ? "mouvements" : "حركات"} lang={lang}
                expanded={movementsExpanded} onToggle={() => setMovementsExpanded(value => !value)}
                remaining={movements.length - MOVEMENT_LIMIT}>
                {renderMovements(movements.slice(MOVEMENT_LIMIT), movements[MOVEMENT_LIMIT - 1])}
              </OverviewDisclosure>
            </>}
          </div>
        </section>}
      {hasPerformance && <section className="dispatch-performance midnight-card midnight-card-tier-c" data-card-tier="c" aria-labelledby="ck-kpi-title">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          {/* Titre + période sur une seule ligne au bureau ; la période
              reste sous le titre sur mobile (deux lignes). Le
              sous-titre suit la période : mois en cours = le libellé
              historique (« 1er – … · comparé à … »), autres périodes =
              libellé de période + comparaison des revenus (chaînes
              serveur existantes). */}
          <div className="min-w-0 lg:flex lg:items-baseline lg:gap-x-2">
            <h2 id="ck-kpi-title" tabIndex={-1} className="shrink-0">
              <button
                type="button" disabled={!canNavigate("reservations")}
                onClick={() => onNavigate("reservations")}
                className="ck-h2 font-bold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
              >
                {lang === "fr" ? "Performance" : "نظرة عامة"}
              </button>
            </h2>
            <p className="mt-0.5 text-ck-sm font-medium text-ck-muted lg:mt-0">
              {periodKey === "month" ? (
                <>
                  <span className="lg:whitespace-nowrap">
                    {lang === "fr"
                      ? `1er – ${now.getDate()} ${now.toLocaleDateString("fr-FR", { month: "long" })}`
                      : `من 1 إلى ${now.getDate()}`}
                  </span>
                  <span className="hidden lg:inline"> · </span>
                  <span className="block lg:inline">
                    {lang === "fr" ? "comparé à la même période du mois précédent" : "مقارنة بنفس فترة الشهر الماضي"}
                  </span>
                </>
              ) : (
                <>
                  <span>{tr(snapshot.period.label, lang)}</span>
                  {revenueCompare ? (
                    <>
                      <span> · </span>
                      <span>{tr(revenueCompare, lang)}</span>
                    </>
                  ) : null}
                </>
              )}
            </p>
          </div>
          {/* Contrôle de période (D4, maquette) : segmenté compact sur
              piste `--ds-tab-*` (34 px, boutons 28 px), actif = pastille
              blanche + ombre + texte encre. Le clic ne fait qu'écrire
              la période dans l'URL ; l'écran se recharge depuis
              `CockpitLive` / `CockpitDemoView`. */}
          <div
            className="dispatch-period"
            role="group"
            aria-label={lang === "fr" ? "Période" : "الفترة"}
          >
            {periodLabels.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => updateDashboardUrl({ period: key })}
                aria-pressed={key === periodKey}
                className={cn(
                  "flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-[length:var(--type-table-size)] transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-md:px-2",
                  key === periodKey
                    ? "bg-ds-tab-active-bg font-semibold text-ds-tab-active-text shadow-ds-tab"
                    : "font-medium text-ck-muted hover:text-ck-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {/* Bande KPI unique : grille, filets, squelettes et filet de
            reprise silencieuse vivent dans `KpiBand` (PR #628
            préservée : `refreshing` + `aria-busy` sur la zone). */}
        {snapshot.source === "live" && revenue?.spark && revenue.spark.length > 1 && <DailyRevenue key={snapshot.period.from} values={revenue.spark} start={snapshot.period.from} lang={lang} />}
        {revenue && revenue.prevTotal != null && <details className="studio-comparison">
          <summary>{lang === "fr" ? "Comparer les montants TTC" : "مقارنة المبالغ شاملة الضريبة"}</summary>
          {[
            { label: tr(snapshot.period.label, lang), amount: revenue.value },
            { label: revenueCompare ? tr(revenueCompare, lang) : (lang === "fr" ? "Période précédente" : "الفترة السابقة"), amount: revenue.prevTotal },
          ].map((row, index) => <div key={index}><span>{row.label}</span><b dir="ltr">{formatMAD(row.amount)}</b>
            <i aria-hidden="true"><em style={{width: `${100 * row.amount / Math.max(1, revenue.value, revenue.prevTotal!)}%`}} /></i></div>)}
        </details>}
        <KpiBand kpis={snapshot.kpis.filter(kpi => kpi.id !== "available" && kpi.id !== "occupancy")} lang={lang} refreshing={refreshing} onNavigate={onNavigate} canNavigate={canNavigate} />
      </section>}
      </div>

      <div className="dispatch-planning-grid">
      {canNavigate("calendar") && <FleetPlanning
        now={snapshot.now}
        live={snapshot.source === "live"}
        allowed={["vehicles", "reservations", "clients"].every(canNavigate)}
        preview={snapshot.planning.rows}
        lang={lang}
        onOpen={() => onNavigate("calendar")}
      />}

        {canNavigate("invoices") && <section className="dispatch-panel midnight-card midnight-card-tier-c dispatch-collections p-4"
          data-card-tier="c" aria-labelledby="ck-collections-title">
          <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div>
              <h2 id="ck-collections-title" className="font-semibold text-ds-ink">{lang === "fr" ? "Recouvrement" : "التحصيل"}</h2>
              <p className="text-ds-sm text-ds-muted">{lang === "fr" ? "Aperçu des factures avec un solde à payer" : "معاينة الفواتير ذات رصيد مستحق"}</p>
            </div>
            <LinkAction onClick={() => onNavigate("invoices")}>{lang === "fr" ? "Ouvrir les factures" : "فتح الفواتير"}</LinkAction>
          </header>
          {snapshot.warnings?.includes("actions.unpaid") ? (
            <p role="status" className="mt-3 text-ds-sm text-ds-muted">{lang === "fr" ? "Factures indisponibles." : "الفواتير غير متاحة."}</p>
          ) : invoiceRows.length ? (
            <ul className="mt-2 divide-y divide-ds-line">
              {invoiceRows.slice(0, 3).map(action => (
                <li key={action.id}>
                  <button type="button" onClick={() => onAction(action)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-1 py-2.5 text-start hover:bg-ds-tint">
                    <span className="block min-w-0">
                      <span className="block break-words text-ds-sm font-semibold text-ds-ink"><bdi>{localized(action.title, lang)}</bdi></span>
                      <span className="block text-ds-sm text-ds-muted" data-due-tone={invoiceDueTone(action.invoiceDueInDays)}>
                        {invoiceDueLabel(action.invoiceDueInDays, lang)}
                      </span>
                    </span>
                    <Amount value={formatMAD(action.amount ?? 0)} size="sm" dir="ltr" className="shrink-0 text-[length:var(--type-table-size)] font-semibold" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-ds-sm text-ds-muted">{lang === "fr" ? "Aucune facture avec un solde à payer." : "لا فواتير ذات رصيد مستحق."}</p>
          )}
        </section>}
      </div>
      {snapshot.notices.length > 0 && <section
        aria-label={lang === "fr" ? "Pour information" : "للعلم"}
        className="dispatch-notices flex flex-wrap items-center gap-3 px-4 py-2.5"
      >
        <button
          type="button"
          onClick={() => onNavigate("settings")}
          className="inline-flex h-[26px] shrink-0 items-center rounded-full border border-ds-line bg-ds-tint px-2.5 text-ds-xs font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
        >
          {lang === "fr" ? "Pour information" : "للعلم"}
        </button>
        {snapshot.notices.slice(0, 2).map((notice) => (
          <span key={notice.id} className="flex min-w-0 items-center gap-1.5 text-ds-sm text-ds-muted">
            <span
              className={cn(
                "size-1.5 shrink-0 rounded-full",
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
            {/* Étape 7 — `title` : la notice est rognée à 360 px (et
                au-delà dès qu’elle est longue) ; le texte complet
                reste lisible au survol. */}
            <span className="truncate" title={tr(notice.message, lang)}>{tr(notice.message, lang)}</span>
          </span>
        ))}
      </section>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Onglets « Activité récente » — segmenté « Plein Jour » (maquette) :
   piste `--ds-tab-track`, pastille blanche active + ombre, 13 px/600,
   compteur en pastille (marque si actif, danger si alerte retard).
   Utilisé UNIQUEMENT par « Activité récente » (les onglets
   « À traiter » ont leurs propres boutons). `ck-tap` (44 px sous
   1024 px) est abandonné : la maquette impose 30 px à toutes les
   largeurs ; la cible tactile de la ligne reste le téléphone 44 px. */
function TabButton({
  id,
  controlsId,
  active,
  onClick,
  label,
}: {
  id: string;
  controlsId: string;
  active: boolean;
  onClick: () => void;
  label: string;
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
      className="dispatch-ops-tab"
    >
      {label}
    </button>
  );
}

function OverviewDisclosure({ id, label, lang, expanded, remaining, onToggle, children }: {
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
      <div className="dispatch-list-disclosure">
        <button type="button" aria-expanded={expanded} aria-controls={id} onClick={onToggle}>
          {expanded
            ? lang === "fr" ? "Réduire la liste" : "طي القائمة"
            : lang === "fr" ? `Afficher la suite (+${remaining})` : `عرض المزيد (+${remaining})`}
          <span className="sr-only"> · {label}</span>
          <CaretRight size={14} aria-hidden="true" />
        </button>
      </div>
      <div id={id} hidden={!expanded}>{expanded && children}</div>
    </>
  );
}

function ActivityRow({ row, lang, onAction }: {
  row: MovementRow;
  lang: Locale;
  onAction?: (row: MovementRow) => void;
}) {
  const { display } = splitClientName(row.client);
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca",
  }).format(new Date(row.at));
  const pill = formatMovementAge(row, lang) ?? { tone: row.status.tone, label: tr(row.status.label, lang) };
  const hasAmount = typeof row.balance === "number" && row.balance > 0;
  const phone = row.phone.trim();
  const departure = row.kind === "departure";
  const kind = departure ? (lang === "fr" ? "Départ" : "مغادرة") : (lang === "fr" ? "Retour" : "عودة");
  const EventIcon = departure ? ArrowUpFromLine : ArrowDownToLine;
  return (
    <li className="dispatch-ops-movement" data-tone={row.offsetDays < 0 ? "danger" : departure ? "info" : "brand"}>
      <div className="dispatch-ops-time">
        <span className="dispatch-ops-symbol" aria-hidden="true"><EventIcon size={15} /></span>
        <time dateTime={row.at} dir="ltr">{time}</time>
      </div>
      <button type="button" onClick={() => onAction?.(row)} disabled={!onAction}
        aria-label={[kind, time, row.vehicle, row.plate, display, pill.label].join(" · ")} className="dispatch-ops-movement-main">
        <span className="dispatch-ops-movement-kind">{kind} <span className="dispatch-ops-state" data-tone={pill.tone}>{pill.label}</span></span>
        <span className="dispatch-ops-vehicle"><strong>{row.vehicle}</strong><PlateBadge plate={row.plate} compact /></span>
        <span className="dispatch-ops-person">
          {display}
          {row.flagged && <span className="dispatch-ops-state" data-tone="danger">
            {lang === "fr" ? "Liste noire" : "القائمة السوداء"}
          </span>}
          {hasAmount && <Amount value={formatMAD(row.balance)} size="sm" dir="ltr" className="font-medium" />}
        </span>
      </button>
      {phone && <Button asChild variant="ghost" size="icon">
        <a href={"tel:" + phone.replace(/[\s()-]/g, "")}
          aria-label={(lang === "fr" ? "Appeler " : "اتصال ") + display}>
          <Phone aria-hidden="true" />
        </a>
      </Button>}
    </li>
  );
}

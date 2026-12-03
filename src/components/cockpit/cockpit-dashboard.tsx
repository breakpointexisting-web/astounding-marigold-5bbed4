"use client";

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
import { ActionItem, AgingBar, FleetSplit, KpiBand, PRIORITY_LABEL, formatMovementAge } from "./dashboard-components";
import { DailyRevenue } from "./daily-revenue";
import { DispatchHero } from "./dispatch-hero";
import { ajouterJours, cleJour, jourCivilMaroc } from "@/lib/date-maroc";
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

/* Onglets du centre d'action (D1) : 6 kinds → 4 onglets. Les kinds
   partitionnent l'ensemble, donc les compteurs des onglets somment
   à Tout. « Retards » = la famille « N j de retard » d'AgePill ;
   « Échéances » = les dossiers de suivi restants. */
type ActionTab = "all" | "critical" | "late" | "unpaid" | "due" | "maintenance";

const TAB_KINDS: Record<Exclude<ActionTab, "all" | "critical">, ActionKind[]> = {
  late: ["late_return"],
  unpaid: ["unpaid"],
  due: ["document", "infraction", "claim"],
  maintenance: ["maintenance"],
};

/* Options du contrôle de période (D4, direction « Plein Jour ») :
   l'ordre suit la maquette (en cours / dernier / 7 jours). */
type MovementTab = "timeline" | "departures" | "returns";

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
  onMovementAction: (row: MovementRow) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const [movementTab, setMovementTab] = React.useState<MovementTab>("timeline");
  const [todayOnly, setTodayOnly] = React.useState(false);
  const [actionTab, setActionTab] = React.useState<ActionTab>("all");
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
  const matchAction = (item: ActionItemData, tab: ActionTab) => tab === "all" ||
    (tab === "critical" ? item.severity === "critical" : TAB_KINDS[tab].includes(item.kind));
  const actionTabs = ([
    { id: "all", label: lang === "fr" ? "Tout" : "الكل" },
    { id: "critical", label: lang === "fr" ? "Critiques" : "حرجة" },
    { id: "late", label: lang === "fr" ? "Retours" : "العودات" },
    { id: "unpaid", label: lang === "fr" ? "Impayés" : "غير مؤداة" },
    { id: "due", label: lang === "fr" ? "Conformité" : "الامتثال" },
    { id: "maintenance", label: lang === "fr" ? "Atelier" : "الورشة" },
  ] satisfies { id: ActionTab; label: string }[]).map(tab => ({ ...tab, count: actions.filter(item => matchAction(item, tab.id)).length }));
  const filteredActions = actions.filter(item => matchAction(item, actionTab));
  const hasActionWarning = snapshot.warnings?.some(key => key.startsWith("actions."));
  const movementTabs: MovementTab[] = ["timeline", "departures", "returns"];
  const canSeeMovements = canNavigate("reservations");
  const hasMovementWarning = movementTab === "timeline"
    ? snapshot.warnings?.some(key => key.startsWith("movements."))
    : snapshot.warnings?.includes(`movements.${movementTab}`);
  const movements = (movementTab === "timeline" ? [...departures, ...returns] : movementTab === "returns" ? [...returns] : [...departures])
    .filter(row => !todayOnly || row.offsetDays === 0)
    .sort((a, b) => a.at.localeCompare(b.at));
  // The feed is capped; the count covers the full day.
  const dayCounts = snapshot.todayCounts;
  const expectedToday = movementTab === "departures" ? dayCounts?.departures
    : movementTab === "returns" ? dayCounts?.returns
    : dayCounts?.departures != null && dayCounts.returns != null ? dayCounts.departures + dayCounts.returns : null;
  const partialToday = todayOnly && expectedToday != null && expectedToday > movements.length;
  const overdue = snapshot.kpis.find(kpi => kpi.id === "active")?.overdueCount;
  const available = snapshot.kpis.find(kpi => kpi.id === "available");
  const occupancy = snapshot.kpis.find(kpi => kpi.id === "occupancy");
  const hasPerformance = snapshot.kpis.some(kpi => kpi.id !== "available" && kpi.id !== "occupancy");

  const focusSection = (id: string) => {
    const heading = document.getElementById(id);
    heading?.scrollIntoView({ block: "start" });
    heading?.focus({ preventScroll: true });
  };
  const selectActionTab = (tab: ActionTab) => {
    if (tab === actionTab) return;
    setActionTab(tab);
    setActionsExpanded(false);
  };
  const selectMovementTab = (tab: typeof movementTab) => {
    if (tab === movementTab) return;
    setMovementTab(tab);
    setMovementsExpanded(false);
  };
  const renderActions = (items: ActionItemData[], previous?: ActionItemData) => (
    <ul className="dispatch-ops-list">
      {items.map((item, index) => {
        const before = items[index - 1] ?? previous;
        const heading = PRIORITY_LABEL[item.severity][lang];
        return <React.Fragment key={item.id}>
          {before?.severity !== item.severity && <li className="dispatch-ops-group">
            <h3 data-tone={item.severity === "critical" ? "danger" : item.severity === "high" ? "warning" : "info"}>
              {heading}
            </h3>
          </li>}
          <ActionItem item={item} lang={lang} onAction={onAction} />
        </React.Fragment>;
      })}
    </ul>
  );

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
  const unpaid = snapshot.kpis.find((k) => k.id === "unpaid")?.value;
  const unpaidRows = actions.filter((a) => a.kind === "unpaid");
  const unpaidShown = unpaidRows.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const oldestUnpaidDays = unpaidRows.reduce((max, a) => Math.max(max, a.ageDays ?? 0), 0);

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
            { target: "ck-actions-title", label: lang === "fr" ? "Priorités" : "الأولويات", show: true },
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
      hint: lang === "fr" ? "Priorités signalées" : "الأولويات المسجلة",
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
      hint: overdue ? (lang === "fr" ? `+${formatCount(overdue)} en retard` : `+${formatCount(overdue)} متأخرة`)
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
          <header className="dispatch-ops-header">
            <div>
              <h2 id="ck-actions-title" tabIndex={-1} className="dispatch-command-title">
                {lang === "fr" ? "Centre de priorités" : "مركز الأولويات"}
              </h2>
              <p>{lang === "fr" ? "Dossiers à traiter, classés par gravité" : "الملفات المطلوب معالجتها حسب الخطورة"}</p>
            </div>
            {actions.length > 0 && <span className="dispatch-ops-state" data-tone={criticalCount ? "danger" : "neutral"}>
              {criticalCount
                ? lang === "fr" ? `${criticalCount} critique${criticalCount === 1 ? "" : "s"}` : `${criticalCount} حرجة`
                : lang === "fr" ? `${actions.length} à suivre` : `${actions.length} للمتابعة`}
            </span>}
          </header>

          {hasActionWarning && (
            <p role="status" className="dispatch-data-notice">
              {lang === "fr" ? "Liste partielle : certains dossiers sont indisponibles." : "القائمة غير مكتملة: بعض الملفات غير متاحة."}
            </p>
          )}
          {actions.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon="success"
                title={hasActionWarning
                  ? lang === "fr" ? "Dossiers indisponibles" : "الملفات غير متاحة"
                  : lang === "fr" ? "Aucune priorité signalée" : "لا توجد أولويات مسجلة"}
                hint={hasActionWarning ? undefined :
                  lang === "fr"
                    ? "Les dossiers à traiter s’afficheront ici."
                    : "لا تأخير، لا غير مؤدى حرج، لا استحقاق في الأيام السبعة القادمة."
                }
              />
            </div>
          ) : (
            <>
              {unpaidRows.length > 0 && <button className="studio-exposure" type="button" onClick={() => selectActionTab("unpaid")}>
                <span>{lang === "fr" ? "Impayés des dossiers signalés" : "مستحقات الملفات المعروضة"}</span><b dir="ltr">{formatMAD(unpaidShown)}</b><ArrowRight size={15} aria-hidden="true" />
              </button>}
              <div
                role="tablist"
                aria-label={lang === "fr" ? "Filtrer les dossiers à traiter" : "تصفية الملفات للمعالجة"}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const order = actionTabs.map(tab => tab.id);
                  const at = order.indexOf(actionTab);
                  const delta = (event.key === "ArrowRight" ? 1 : -1) * (lang === "ar" ? -1 : 1);
                  const next = event.key === "Home" ? order[0] : event.key === "End" ? order[order.length - 1]
                    : order[(at + delta + order.length) % order.length];
                  selectActionTab(next);
                  document.getElementById(`ck-action-tab-${next}`)?.focus();
                }}
                className="dispatch-queue-tabs"
              >
                {actionTabs.map((tab) => {
                  const active = tab.id === actionTab;
                  return (
                    <button
                      key={tab.id}
                      id={`ck-action-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      aria-controls="ck-panel-actions"
                      onClick={() => selectActionTab(tab.id)}
                      className="dispatch-ops-tab"
                    >
                      {tab.label}
                      <span className="dispatch-ops-tab-count">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div id="ck-panel-actions" role="tabpanel" aria-labelledby={`ck-action-tab-${actionTab}`}>
                {filteredActions.length === 0 ? (
                  <div className="p-4">
                    <EmptyState compact icon="attention"
                      title={lang === "fr" ? "Aucun dossier affiché" : "لا توجد ملفات معروضة"}
                      action={<Button variant="outline" size="sm" onClick={() => {
                        selectActionTab("all");
                        document.getElementById("ck-action-tab-all")?.focus();
                      }}>{lang === "fr" ? "Voir tous les dossiers" : "عرض جميع الملفات"}</Button>}
                    />
                  </div>
                ) : (
                  <>
                    {renderActions(filteredActions.slice(0, ACTION_LIMIT))}
                    <OverviewDisclosure id="ck-more-actions" label={lang === "fr" ? "dossiers" : "ملفات"} lang={lang}
                      expanded={actionsExpanded} onToggle={() => setActionsExpanded(value => !value)}
                      remaining={filteredActions.length - ACTION_LIMIT}>
                      {renderActions(filteredActions.slice(ACTION_LIMIT), filteredActions[ACTION_LIMIT - 1])}
                    </OverviewDisclosure>
                  </>
                )}
              </div>
            </>
          )}
        </section>

        {canNavigate("vehicles") && (snapshot.fleet.length ? (
          <FleetSplit slices={snapshot.fleet} total={totalVehicles} lang={lang}
            blocked={snapshot.fleet.find(slice => slice.id === "maintenance")?.count ?? 0}
            onOpen={() => onNavigate("vehicles")} onCategory={onFleetStatus} occupancy={occupancy} availableContext={available?.foot} />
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
              const next = event.key === "Home" ? movementTabs[0] : event.key === "End" ? movementTabs[2]
                : movementTabs[(index + delta + movementTabs.length) % movementTabs.length];
              selectMovementTab(next);
              document.getElementById(`ck-tab-${next}`)?.focus();
            }}>
            {movementTabs.map(tab => <TabButton key={tab} id={`ck-tab-${tab}`} controlsId="ck-panel-movements"
              active={movementTab === tab} onClick={() => selectMovementTab(tab)}
              label={tab === "timeline" ? (lang === "fr" ? "Chronologie" : "التسلسل الزمني")
                : tab === "departures" ? (lang === "fr" ? "Départs" : "المغادرات") : (lang === "fr" ? "Retours" : "العودات")} />)}
          </div>
          <label className="studio-today"><input type="checkbox" checked={todayOnly} onChange={event => { setTodayOnly(event.target.checked); setMovementsExpanded(false); }} />
            {lang === "fr" ? "Aujourd’hui uniquement" : "اليوم فقط"}</label>
          <div id="ck-panel-movements" role="tabpanel" aria-labelledby={`ck-tab-${movementTab}`}>
            {hasMovementWarning && <p role="status" className="dispatch-data-notice">
              {lang === "fr" ? "Certains mouvements n’ont pas pu être chargés." : "تعذّر تحميل بعض الحركات."}
            </p>}
            {partialToday && <p className="dispatch-data-notice">
              {lang === "fr" ? `Aperçu : ${movements.length} sur ${expectedToday} mouvements du jour.` : `معاينة: ${movements.length} من ${expectedToday} حركة اليوم.`}{" "}
              <button type="button" className="underline" onClick={() => onNavigate("reservations")}>{lang === "fr" ? "Ouvrir les réservations" : "فتح الحجوزات"}</button>
            </p>}
            {movements.length === 0 ? (
              !hasMovementWarning && !partialToday && <div className="p-4"><EmptyState compact icon="calendar"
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
                type="button" disabled={!canNavigate("invoices")}
                onClick={() => onNavigate("invoices")}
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
                  "flex h-7 items-center whitespace-nowrap rounded-full px-3 text-[12.5px] transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 max-md:px-2 md:text-[13px]",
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

          {canNavigate("invoices") && <div className="dispatch-panel midnight-card midnight-card-tier-c dispatch-collections p-4" data-card-tier="c">
            {/* En-tête « Plein Jour » (maquette, mini-h) : titre-bouton
                15 px/600 + indice 12 px sur une ligne de base commune. */}
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h2>
                <button
                  type="button"
                  onClick={() => onNavigate("invoices")}
                  className="rounded-[7px] text-[15px] font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
                >
                  {lang === "fr" ? "Recouvrement" : "التحصيل"}
                </button>
              </h2>
              <span className="text-ds-xs text-ds-muted">
                {oldestUnpaidDays > 0
                  ? lang === "fr"
                    ? `Plus ancien impayé : ${plural(oldestUnpaidDays, "jour")}`
                    : `أقدم غير مؤدى: ${oldestUnpaidDays} يومًا`
                  : lang === "fr"
                    ? unpaid === undefined ? "Solde indisponible" : "Aucun dossier échu"
                    : unpaid === undefined ? "الرصيد غير متاح" : "لا ملفات متأخرة"}
              </span>
            </div>
            <ul className="mt-2 divide-y divide-ds-line">
              {unpaidRows.slice(0, 2).map((action) => (
                <li key={action.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    {/* Étape 7 — `title` : le titre est rogné à 360 px
                        (carte désormais à 312 px) ; texte complet au
                        survol, comme les titres « À traiter ». */}
                    <p className="truncate text-ds-sm font-semibold text-ds-ink" title={localized(action.title, lang)}>{localized(action.title, lang)}</p>
                    {/* Maquette : le détail d'ancienneté est en
                        atténué, pas teinté par palier (la barre
                        d'ancienneté ci-dessous porte la gravité). */}
                    <p className="text-ds-sm text-ds-muted">
                      <span className="tabular-nums" dir="ltr">{lang === "fr" ? plural(action.ageDays ?? 0, "jour") : action.ageDays}</span>{" "}
                      {lang === "fr" ? "de retard" : "يومًا متأخر"}
                    </p>
                  </div>
                  <Amount
                    value={formatMAD(action.amount ?? 0)}
                    size="sm"
                    dir="ltr"
                    className="shrink-0 text-[13px] font-semibold"
                  />
                </li>
              ))}
              {unpaid !== undefined && <li className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-ds-sm text-ds-muted">
                  {lang === "fr" ? "Hors dossiers recensés" : "خارج الملفات المحصاة"}
                </span>
                <Amount
                  value={formatMAD(Math.max(0, unpaid - unpaidShown))}
                  size="sm"
                  dir="ltr"
                  className="text-[13px] font-semibold"
                />
              </li>}
            </ul>
            <AgingBar ages={unpaidRows.map((action) => action.ageDays ?? 0)} lang={lang} />
            {unpaid !== undefined && <div className="mt-3 flex items-center justify-between gap-2 border-t border-ds-line py-2.5">
              <span className="text-ds-sm text-ds-muted">
                {lang === "fr" ? "dont TVA collectée (20 %)" : "منها الضريبة (20٪)"}
              </span>
              <Amount
                value={formatMAD(Math.round((unpaid * 20) / 120))}
                size="sm"
                dir="ltr"
                className="text-[13px] font-semibold"
              />
            </div>}
          </div>}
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

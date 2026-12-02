"use client";

import * as React from "react";
import { CaretRight, Clock } from "@phosphor-icons/react";
import { ArrowDown, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ErrorState, PlateBadge } from "./ck-primitives";
import { ActionItem, AgingBar, FleetSplit, KpiBand, PlanningGantt, formatMovementAge } from "./dashboard-components";
import { DispatchHero } from "./dispatch-hero";
import { StatusBadge } from "@/components/shared/badges";
import type {
  ActionItemData,
  ActionKind,
  DashboardPeriodKey,
  DashboardSnapshot,
  Locale,
  MovementRow,
  Tone,
} from "@/lib/cockpit/dashboard-types";
import { dashboardPeriod, parseDashboardPeriod } from "@/lib/cockpit/dashboard-period";
import { updateDashboardUrl } from "@/lib/cockpit/dashboard-url";
import {
  formatCount,
  formatMAD,
  localized,
  plural,
  sortActions,
  sortMovements,
  splitClientName,
  statusLine,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

function statusTone(actions: ActionItemData[]): Tone {
  if (actions.some((a) => a.severity === "critical")) return "danger";
  if (actions.some((a) => a.severity === "high")) return "warning";
  return "success";
}

/* Onglets du centre d'action (D1) : 6 kinds → 4 onglets. Les kinds
   partitionnent l'ensemble, donc les compteurs des onglets somment
   à Tout. « Retards » = la famille « N j de retard » d'AgePill ;
   « Échéances » = les dossiers de suivi restants. */
type ActionTab = "all" | "late" | "due" | "maintenance";

const TAB_KINDS: Record<Exclude<ActionTab, "all">, ActionKind[]> = {
  late: ["late_return", "unpaid"],
  due: ["document", "infraction", "claim"],
  maintenance: ["maintenance"],
};

/* Options du contrôle de période (D4, direction « Plein Jour ») :
   l'ordre suit la maquette (en cours / dernier / 7 jours). */
const ACTION_LIMIT = 5;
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
  onMovementAction: (row: MovementRow) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const [movementTab, setMovementTab] = React.useState<"returns" | "departures">("returns");
  const [actionTab, setActionTab] = React.useState<ActionTab>("all");
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const [movementsExpanded, setMovementsExpanded] = React.useState(false);
  const actionsTitle = React.useRef<HTMLHeadingElement>(null);
  const movementsTitle = React.useRef<HTMLHeadingElement>(null);
  const performanceTitle = React.useRef<HTMLHeadingElement>(null);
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
  const revenueCompare = snapshot.kpis.find((kpi) => kpi.id === "revenue")?.compareLabel;

  const actions = React.useMemo(() => sortActions(snapshot.actions), [snapshot.actions]);
  const returns = React.useMemo(
    () => sortMovements(snapshot.movements.returns.filter((row) => row.offsetDays <= 0)),
    [snapshot.movements.returns],
  );
  const departures = React.useMemo(
    () => sortMovements(snapshot.movements.departures),
    [snapshot.movements.departures],
  );

  const tone = statusTone(actions);
  const status = statusLine({ actions, movements: snapshot.movements }, lang);
  const actionTabs: { id: ActionTab; label: string; count: number }[] = [
    { id: "all", label: lang === "fr" ? "Tout" : "الكل", count: actions.length },
    { id: "late", label: lang === "fr" ? "Retards" : "التأخيرات", count: actions.filter(item => TAB_KINDS.late.includes(item.kind)).length },
    { id: "due", label: lang === "fr" ? "Échéances" : "الاستحقاقات", count: actions.filter(item => TAB_KINDS.due.includes(item.kind)).length },
    { id: "maintenance", label: lang === "fr" ? "Maintenance" : "الصيانة", count: actions.filter(item => TAB_KINDS.maintenance.includes(item.kind)).length },
  ];
  const criticalCount = actions.filter(item => item.severity === "critical").length;
  const filteredActions = actionTab === "all" ? actions : actions.filter(item => TAB_KINDS[actionTab].includes(item.kind));
  const movements = movementTab === "returns" ? returns : departures;
  const overdue = returns.filter(row => row.offsetDays < 0).length;
  const hasActionWarning = snapshot.warnings?.some(key => key.startsWith("actions."));
  const hasMovementWarning = snapshot.warnings?.includes(`movements.${movementTab}`);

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
  const renderActions = (items: ActionItemData[]) => (
    <ul>
      {items.map((item, index) => <ActionItem key={item.id} item={item} lang={lang}
        onAction={onAction} onOpen={() => onNavigate(item.target)} last={index === items.length - 1} />)}
    </ul>
  );
  const renderMovements = (items: MovementRow[]) => (
    <ul>
      {items.map(row => <ActivityRow key={row.id} row={row} lang={lang} onAction={onMovementAction} />)}
    </ul>
  );

  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const unpaid = snapshot.kpis.find((k) => k.id === "unpaid")?.value;
  const unpaidRows = actions.filter((a) => a.kind === "unpaid");
  const unpaidShown = unpaidRows.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const oldestUnpaidDays = unpaidRows.reduce((max, a) => Math.max(max, a.ageDays ?? 0), 0);

  const hero = <DispatchHero snapshot={snapshot} lang={lang} status={hasActionWarning ? (lang === "fr" ? "Certains dossiers n’ont pas pu être chargés." : "تعذّر تحميل بعض الملفات.") : status}
    tone={hasActionWarning ? "warning" : tone}
    loading={loading} error={error} refreshing={refreshing} onRefresh={onRefresh} onNew={onNewReservation}>
      {!loading && !error && (
        <nav className="dispatch-overview-jumps" aria-label={lang === "fr" ? "Accès rapide au tableau de bord" : "وصول سريع إلى لوحة التحكم"}>
          {[
            { target: actionsTitle, label: lang === "fr" ? "À traiter" : "للمعالجة" },
            { target: movementsTitle, label: lang === "fr" ? "Mouvements" : "الحركات" },
            { target: performanceTitle, label: lang === "fr" ? "Performance" : "الأداء" },
          ].map(({ target, label }) => <button key={label} type="button" onClick={() => {
            target.current?.scrollIntoView({ block: "start" });
            target.current?.focus({ preventScroll: true });
          }}>{label}<ArrowDown size={12} aria-hidden="true" /></button>)}
        </nav>
      )}
    </DispatchHero>;

  if (loading) {
    return (
      <div className="dispatch-dashboard" aria-busy="true">
        <div className="dispatch-lead">
          {hero}
          <div className="dispatch-panel dispatch-fleet-loading" aria-hidden="true">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="size-28 rounded-full" />
            <Skeleton className="h-5 w-full" />
          </div>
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
    <div className="dispatch-dashboard" aria-busy={refreshing || undefined}>
      <div className="dispatch-lead">
        {hero}
        {snapshot.fleet.length ? (
          <FleetSplit slices={snapshot.fleet} total={totalVehicles} lang={lang}
            blocked={snapshot.fleet.find(slice => slice.id === "maintenance")?.count ?? 0}
            onOpen={() => onNavigate("vehicles")} />
        ) : (
          <section className="dispatch-panel dispatch-fleet" aria-labelledby="dispatch-fleet-title">
            <div className="dispatch-fleet-heading">
              <h2 id="dispatch-fleet-title">{lang === "fr" ? "État du parc" : "حالة الأسطول"}</h2>
            </div>
            <EmptyState icon="fleet" compact title={lang === "fr" ? "Données du parc indisponibles" : "بيانات الأسطول غير متاحة"} />
          </section>
        )}
      </div>
      <div className="dispatch-band-label"><span>01</span>{lang === "fr" ? "Exploitation" : "العمليات"}</div>
      <div className="dispatch-work-grid">
        <section aria-labelledby="ck-actions-title" className="dispatch-panel dispatch-action-panel">
          <div className="flex items-start gap-3 border-b border-ds-line px-4 py-4">
            <div className="min-w-0">
              <h2 id="ck-actions-title" ref={actionsTitle} tabIndex={-1}>
                <button
                  type="button"
                  onClick={() => onNavigate("reservations")}
                  className="flex items-center gap-2 rounded-[7px] text-[15px] font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
                >
                  <span className="dispatch-panel-icon" data-tone={tone} aria-hidden="true"><AppIcon name="attention" size="sm" tone="current" /></span>
                  <span>{lang === "fr" ? "À traiter maintenant" : "للمعالجة الآن"}</span>
                  {criticalCount > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ds-brand px-1 text-ds-xs font-semibold leading-none tabular-nums text-ds-on-brand">
                      {criticalCount}
                    </span>
                  ) : null}
                </button>
              </h2>
              {/* Sous-titre visible à toutes les largeurs (maquette) :
                  aligné sous le titre (tuile 20 px + gap 8 px sous
                  `md`, tuile 28 px + gap 8 px dès `md`). */}
              <p className="mt-0.5 ps-9 text-ds-xs font-medium text-ds-muted">
                {lang === "fr"
                  ? `${actions.length} dossiers · triés par gravité, le plus ancien d’abord`
                  : `${actions.length} ملفًا · مرتبة حسب الخطورة`}
              </p>
            </div>
          </div>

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
                  : lang === "fr" ? "Tout est traité" : "تمت معالجة كل شيء"}
                hint={hasActionWarning ? undefined :
                  lang === "fr"
                    ? "Aucun retard, aucun impayé critique, aucune échéance dans les 7 jours. Le comptoir peut respirer."
                    : "لا تأخير، لا غير مؤدى حرج، لا استحقاق في الأيام السبعة القادمة."
                }
              />
            </div>
          ) : (
            <>
              <div
                role="tablist"
                aria-label={lang === "fr" ? "Filtrer les dossiers à traiter" : "تصفية الملفات للمعالجة"}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const order: ActionTab[] = ["all", "late", "due", "maintenance"];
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
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-ds-sm font-medium tabular-nums transition-colors duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand",
                        active ? "bg-ds-ink font-semibold text-ds-on-ink" : "text-ds-muted hover:text-ds-ink",
                      )}
                    >
                      {tab.label}
                      <span
                        className={cn(
                          "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-ds-xs font-semibold leading-none tabular-nums",
                          tab.id === "late"
                            ? "bg-ds-danger-soft text-ds-danger"
                            : active
                              ? "bg-ds-on-ink/15 text-ds-on-ink"
                              : "bg-ds-surface text-ds-muted",
                        )}
                      >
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
                      {renderActions(filteredActions.slice(ACTION_LIMIT))}
                    </OverviewDisclosure>
                  </>
                )}
              </div>
            </>
          )}
        </section>

        <section
          aria-labelledby="ck-activity-title"
          className="dispatch-panel dispatch-movement-panel"
        >
          <div className="flex items-center gap-2.5 border-b border-ds-line px-4 py-4">
            <h2 id="ck-activity-title" ref={movementsTitle} tabIndex={-1} className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="flex min-w-0 items-center gap-2 rounded-[7px] text-[15px] font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
              >
                <span className="dispatch-panel-icon" aria-hidden="true"><Clock size={16} weight="bold" /></span>
                <span className="truncate">{lang === "fr" ? "Mouvements du jour" : "النشاط الأخير"}</span>
              </button>
            </h2>
          </div>
          <div
            role="tablist"
            aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
            onKeyDown={(event) => {
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                const next = event.key === "Home" ? "returns" : event.key === "End" ? "departures"
                  : movementTab === "returns" ? "departures" : "returns";
                selectMovementTab(next);
                const nextId = next === "returns" ? "ck-tab-returns" : "ck-tab-departures";
                document.getElementById(nextId)?.focus();
              }
            }}
            className="mx-4 mt-3 flex items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px]"
          >
            <TabButton
              id="ck-tab-returns"
              controlsId="ck-panel-movements"
              active={movementTab === "returns"}
              onClick={() => selectMovementTab("returns")}
              label={lang === "fr" ? "Retours" : "العودات"}
              count={returns.length}
              alert={overdue > 0}
            />
            <TabButton
              id="ck-tab-departures"
              controlsId="ck-panel-movements"
              active={movementTab === "departures"}
              onClick={() => selectMovementTab("departures")}
              label={lang === "fr" ? "Départs" : "المغادرات"}
              count={departures.length}
            />
          </div>

          <div
            id="ck-panel-movements"
            role="tabpanel"
            aria-labelledby={movementTab === "returns" ? "ck-tab-returns" : "ck-tab-departures"}
            className="mt-3"
          >
            {hasMovementWarning ? (
              <p role="status" className="dispatch-data-notice">
                {lang === "fr" ? "Ces mouvements n’ont pas pu être chargés." : "تعذّر تحميل هذه الحركات."}
              </p>
            ) : movements.length === 0 ? (
              <div className="p-4">
                <EmptyState compact icon="calendar"
                  title={movementTab === "returns"
                    ? lang === "fr" ? "Aucun retour aujourd’hui" : "لا عودة اليوم"
                    : lang === "fr" ? "Aucun départ aujourd’hui" : "لا مغادرة اليوم"}
                  action={movementTab === "departures" && onNewReservation && (
                    <Button variant="brand" size="sm" onClick={onNewReservation}>
                      <AppIcon name="add" size="sm" />
                      {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
                    </Button>
                  )}
                />
              </div>
            ) : (
              <>
                {movementTab === "returns" && overdue > 0 && (
                  <p className="dispatch-data-notice">
                    {lang === "fr" ? plural(overdue, "retour en retard", "retours en retard") : `العودات المتأخرة: ${overdue}`}
                  </p>
                )}
                {renderMovements(movements.slice(0, MOVEMENT_LIMIT))}
                <OverviewDisclosure id="ck-more-movements" label={lang === "fr" ? "mouvements" : "حركات"} lang={lang}
                  expanded={movementsExpanded} onToggle={() => setMovementsExpanded(value => !value)}
                  remaining={movements.length - MOVEMENT_LIMIT}>
                  {renderMovements(movements.slice(MOVEMENT_LIMIT))}
                </OverviewDisclosure>
              </>
            )}
          </div>
        </section>
      </div>
      <div className="dispatch-band-label"><span>02</span>{lang === "fr" ? "Pilotage" : "المتابعة"}</div>
      <section className="dispatch-performance" aria-labelledby="ck-kpi-title">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          {/* Titre + période sur une seule ligne au bureau ; la période
              reste sous le titre sur mobile (deux lignes). Le
              sous-titre suit la période : mois en cours = le libellé
              historique (« 1er – … · comparé à … »), autres périodes =
              libellé de période + comparaison des revenus (chaînes
              serveur existantes). */}
          <div className="min-w-0 lg:flex lg:items-baseline lg:gap-x-2">
            <h2 id="ck-kpi-title" ref={performanceTitle} tabIndex={-1} className="shrink-0">
              <button
                type="button"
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
        <KpiBand kpis={snapshot.kpis} lang={lang} refreshing={refreshing} onNavigate={onNavigate} />
      </section>

      <div className="dispatch-planning-grid">
      <PlanningGantt
        days={snapshot.planning.days}
        rows={snapshot.planning.rows}
        lang={lang}
        onOpen={() => onNavigate("calendar")}
        full
      />

          <div className="dispatch-panel dispatch-collections p-4">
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
          </div>
      </div>
      <section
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
      </section>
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
  count,
  alert,
}: {
  id: string;
  controlsId: string;
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  alert?: boolean;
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
      className={cn(
        "inline-flex h-[30px] flex-1 items-center justify-center gap-1.5 rounded-full text-ds-sm font-semibold tabular-nums transition-colors duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand",
        active ? "bg-ds-tab-active-bg text-ds-tab-active-text shadow-ds-tab" : "text-ds-muted hover:text-ds-ink",
      )}
    >
      {label}
      <span
        className={cn(
          "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-ds-xs font-semibold leading-none tabular-nums",
          alert
            ? "bg-ds-danger-soft text-ds-danger"
            : active
              ? "bg-ds-brand-soft text-ds-brand"
              : "bg-ds-tint text-ds-muted",
        )}
      >
        {count}
      </span>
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
  return (
    <li className="dispatch-movement-row">
      <time dateTime={row.at} dir="ltr">{time}</time>
      <button type="button" onClick={() => onAction?.(row)} disabled={!onAction}
        aria-label={[row.vehicle, row.plate, display].join(" · ")} className="dispatch-movement-details">
        <span className="dispatch-movement-name">
          <strong title={row.vehicle}>{row.vehicle}</strong>
          <PlateBadge plate={row.plate} compact />
        </span>
        <span className="dispatch-movement-person">
          <small title={display}>{display}</small>
          {row.flagged && <StatusBadge tone="danger" size="sm">
            {lang === "fr" ? "Liste noire" : "القائمة السوداء"}
          </StatusBadge>}
        </span>
        <span className="dispatch-movement-status">
          <StatusBadge tone={pill.tone} size="sm">{pill.label}</StatusBadge>
          {hasAmount && <Amount value={formatMAD(row.balance)} size="sm" dir="ltr" className="font-medium" />}
        </span>
      </button>
      {phone && <a href={"tel:" + phone.replace(/[\s()-]/g, "")} className="dispatch-plain-icon"
        aria-label={(lang === "fr" ? "Appeler " : "اتصال ") + display}>
        <Phone size={15} aria-hidden="true" />
      </a>}
    </li>
  );
}

"use client";

/* ============================================================
   TABLEAU DE BORD — COMPOSITION (réf. « Cars », nov. 2026)
   ------------------------------------------------------------
   Référence visuelle : « Screenshot_…050459_ChatGPT.jpg » — la
   grille d'appareils automobiles (cartes véhicules + panneau
   secondaire « Recent Activity »), transposée à la gestion de
   flotte locative. Ordre de lecture :

   1. EN-TÊTE      titre « Tableau de bord » · salutation + date · CTA
   2. VUE D'ENSEMBLE  5 KPI — bande unique à filets
   3. LA FLOTTE    barre de filtres + véhicules DISPONIBLES (cartes
                   photo) (8/12) + « Activité récente » : retours /
                   départs du jour (4/12)
   4. L'ACTION     « À traiter maintenant » (7/12) + flotte & recouvrement (5/12)
   5. LA SEMAINE   planning 7 jours, ruban pleine largeur
   6. POUR INFO    notices non actionnables

   POURQUOI LES KPI AVANT L'ACTION
   L'en-tête dit déjà *combien* de choses sont critiques : le gérant sait
   s'il doit descendre. Les chiffres tiennent en 100 px de haut et se lisent
   en 3 secondes ; ils ne volent donc pas la place au travail. Ensuite
   seulement, le détail actionnable — chaque ligne portant son bouton.

   RÈGLE DE COULEUR
   Un seul aplat rouge à l'écran : le CTA principal. Les actions critiques
   sont teintées (fond danger-soft, texte danger), jamais pleines. La tuile
   « À traiter maintenant » et les compteurs suivent la gravité la plus
   haute (critique = rouge, haute = ambre, sinon neutre) ; le recouvrement
   colore uniquement le palier d'ancienneté, jamais les montants.

   REPRISE EN ARRIÈRE-PLAN (audit 2026-11-29)
   `CockpitLive` déclenche `load()` (reprise silencieuse) et remonte
   `refreshing` via `CockpitApp`, mais cet écran ne lisait ni `refreshing`
   ni `onRefresh` : l'état mourrait ici, sans bouton pour déclencher la
   reprise et sans retour visible pendant le rechargement. Complétude des
   états d'interaction : bouton icône 44 px (encre discrète, jamais une
   couleur de plus), `aria-busy` sur la zone de données, filet pulsé
   2 px en tête de la bande KPI — motif `.ck-skel`, déjà coupé par
   `prefers-reduced-motion` (tokens.css § 8). Aucune disposition ne bouge :
   le filet est posé en absolu sur la carte, la donnée reste affichée.
   ============================================================ */

import * as React from "react";
import { CaretRight, Warning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AGING_TIER_TEXT, ErrorState, PlateBadge, agingTier, toneSoft, toneText } from "./ck-primitives";
import { ActionItem, AgingBar, FleetSplit, KpiBand, PlanningGantt } from "./dashboard-components";
import { AvailableFleet } from "./available-fleet";
import { StatusBadge } from "@/components/shared/badges";
import type {
  ActionItemData,
  ActionKind,
  DashboardSnapshot,
  Locale,
  MovementRow,
  Tone,
} from "@/lib/cockpit/dashboard-types";
import {
  formatMAD,
  greetingFirst,
  localized,
  isAllClear,
  plural,
  sortActions,
  sortMovements,
  splitClientName,
  statusLine,
  todayLabel,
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

export function CockpitDashboard({
  snapshot,
  lang,
  loading,
  error,
  onRetry,
  onNewReservation,
  onOpenSearch,
  onNavigate,
  onAction,
  onMovementAction,
  onCall,
  onRefresh,
  refreshing,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onNewReservation: () => void;
  onOpenSearch: () => void;
  onNavigate: (tab: string) => void;
  onAction: (item: ActionItemData) => void;
  onMovementAction: (row: MovementRow) => void;
  onCall: (row: MovementRow) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const [movementTab, setMovementTab] = React.useState<"returns" | "departures">("returns");
  const [actionTab, setActionTab] = React.useState<ActionTab>("all");
  /* Dépliage du pied de liste (« Voir les M dossiers ») : le seul
     autre état du bloc, exigé par le pied lui-même — il se replie
     à chaque changement d'onglet. */
  const [actionsExpanded, setActionsExpanded] = React.useState(false);
  const now = React.useMemo(() => new Date(snapshot.now), [snapshot.now]);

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
  /* UN SEUL calcul (D3) sur la liste plafonnée retournée : badge
     critique, onglets, groupes et pied lisent tous cet objet —
     aucun second filtre de `actions` pour compter. Les compteurs
     d'onglets somment à Tout (les kinds partitionnent l'ensemble).
     `statusLine()` n'est pas rebranché dessus : il compte déjà
     depuis le même tableau `actions` (voir dashboard-cockpit.ts) et
     son 3e fait (retours en retard, `movements`) n'est pas l'un des
     compteurs unifiés. */
  const actionCounts = React.useMemo(() => {
    const countIn = (kinds?: ActionKind[]) => {
      const list = kinds ? actions.filter((a) => kinds.includes(a.kind)) : actions;
      return {
        total: list.length,
        /* Groupe « Retards de retour » = late_return seul ; groupe
           « Échéances et maintenance » = tout le reste du filtre. */
        lateReturns: list.filter((a) => a.kind === "late_return").length,
        others: list.filter((a) => a.kind !== "late_return").length,
      };
    };
    return {
      total: actions.length,
      critical: actions.filter((a) => a.severity === "critical").length,
      high: actions.filter((a) => a.severity === "high").length,
      tabs: {
        all: countIn(),
        late: countIn(TAB_KINDS.late),
        due: countIn(TAB_KINDS.due),
        maintenance: countIn(TAB_KINDS.maintenance),
      },
    };
  }, [actions]);
  const criticalCount = actionCounts.critical;
  /* Onglet actif → liste filtrée (ordre `sortActions` conservé),
     puis les 5 PREMIÈRES lignes, puis le regroupement de ces 5
     pour l'affichage (la découpe précède le regroupement). Les
     compteurs des barres de groupe, eux, portent sur la liste
     filtrée entière (avant la découpe). */
  const tabCounts = actionCounts.tabs[actionTab];
  const filteredActions = React.useMemo(
    () =>
      actionTab === "all"
        ? actions
        : actions.filter((a) => TAB_KINDS[actionTab].includes(a.kind)),
    [actions, actionTab],
  );
  const displayedActions = React.useMemo(
    () => (actionsExpanded ? filteredActions : filteredActions.slice(0, 5)),
    [filteredActions, actionsExpanded],
  );
  /* Barres de groupe : une barre n'apparaît que si son groupe a au
     moins une ligne AFFICHÉE (après la découpe à 5) ; son N est le
     compte du groupe dans la liste filtrée entière. `start` sert au
     `last` d'ActionItem (filet de la toute dernière ligne). */
  const actionGroups = React.useMemo(() => {
    const lateRows = displayedActions.filter((a) => a.kind === "late_return");
    const otherRows = displayedActions.filter((a) => a.kind !== "late_return");
    let offset = 0;
    return [
      { key: "late" as const, rows: lateRows, count: tabCounts.lateReturns, barClass: toneSoft("danger") },
      { key: "other" as const, rows: otherRows, count: tabCounts.others, barClass: toneSoft("warning") },
    ]
      .map((group) => {
        const start = offset;
        offset += group.rows.length;
        return { ...group, start };
      })
      .filter((group) => group.rows.length > 0);
  }, [displayedActions, tabCounts]);
  const actionTabs: { id: ActionTab; label: string; count: number }[] = [
    { id: "all", label: lang === "fr" ? "Tout" : "الكل", count: actionCounts.tabs.all.total },
    { id: "late", label: lang === "fr" ? "Retards" : "التأخيرات", count: actionCounts.tabs.late.total },
    { id: "due", label: lang === "fr" ? "Échéances" : "الاستحقاقات", count: actionCounts.tabs.due.total },
    { id: "maintenance", label: lang === "fr" ? "Maintenance" : "الصيانة", count: actionCounts.tabs.maintenance.total },
  ];
  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const unpaid = snapshot.kpis.find((k) => k.id === "unpaid")?.value ?? 0;
  const unpaidRows = actions.filter((a) => a.kind === "unpaid");
  const unpaidShown = unpaidRows.reduce((sum, a) => sum + (a.amount ?? 0), 0);
  const oldestUnpaidDays = unpaidRows.reduce((max, a) => Math.max(max, a.ageDays ?? 0), 0);

  /* En-tête réf. « Cars » : titre de page clair + une seule ligne
     méta contextuelle (salutation · date · agence), segment statut
     tonal, CTA principal à droite. Le bouton « Rechercher » n'existe
     que sous lg (la coque porte déjà la recherche ⌘K au-dessus). */
  const header = (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="ck-h1 truncate">{lang === "fr" ? "Tableau de bord" : "لوحة التحكم"}</h1>
        <p className="mt-1 truncate text-ck-meta font-medium text-ck-muted">
          {greetingFirst(snapshot.user.firstName, now, lang)}
          <span aria-hidden="true" className="text-ck-disabled"> · </span>
          {`${todayLabel(now, lang)} · ${snapshot.user.agency}`}
        </p>
        <p className={"mt-0.5 truncate text-ck-sm font-medium " + toneText(tone)}>
          {status}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Reprise des données : `onRefresh` existait dans la chaîne
            (CockpitLive → CockpitApp → ici) mais aucun contrôle ne
            l'appelait. Bouton icône seul (44 px, taille `icon`),
            variante `outline` : l'accent d'interaction est l'encre,
            jamais une couleur de plus (tokens, règle 3). Désactivé
            pendant la reprise — `disabled:` de la base (opacité 45,
            pointer-events none). Pas d'icône tournante : `animate-spin`
            est hors des durées tokenisées et ignorerait
            `prefers-reduced-motion` ; le retour visible passe par le
            filet pulsé de la bande KPI. */}
        {onRefresh ? (
          <Button
            variant="outline"
            size="icon"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={lang === "fr" ? "Actualiser les données" : "تحديث البيانات"}
          >
            <AppIcon name="refresh" size="sm" />
          </Button>
        ) : null}
        <Button variant="outline" size="sm" onClick={onOpenSearch} className="lg:hidden">
          <AppIcon name="search" size="sm" />
          {lang === "fr" ? "Rechercher" : "بحث"}
        </Button>
        {/* `text-[13px]` (et non `text-ck-sm`) — voir la note
            historique de ScreenHeader : la valeur arbitraire est
            classée TAILLE de police, donc la couleur de la
            variante `brand` survit à tailwind-merge. */}
        <Button variant="brand" onClick={onNewReservation} className="px-4 text-[13px]">
          <AppIcon name="add" size="sm" />
          {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
        </Button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {header}
        {/* Bande KPI : squelettes calés sur la bande chargée (même
            géométrie — pas de saut au chargement). */}
        <KpiBand kpis={[]} lang={lang} loading onNavigate={onNavigate} />
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="ck-card space-y-3 p-4 lg:col-span-7 2xl:col-span-8">
            <Skeleton className="h-3 w-44" />
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className={cn("flex items-center gap-3 py-3.5", index === 5 && "md:hidden")}>
                <Skeleton className="size-7 rounded-ck-sm" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-2.5 w-5/6" />
                </div>
                <Skeleton className="h-7 w-24 rounded-ck-md" />
              </div>
            ))}
          </div>
          <div className="ck-card space-y-3 p-4 lg:col-span-5 2xl:col-span-4">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-2.5 w-full rounded-full" />
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        {header}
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
    <div className="space-y-4" aria-busy={refreshing || undefined}>
      {header}

      {/* ─────────── 2. LE POULS ─────────── */}
      <section aria-labelledby="ck-kpi-title">
        <div className="mb-2 flex items-end justify-between gap-3">
          {/* Titre + période sur une seule ligne au bureau ; la période
              reste sous le titre sur mobile (deux lignes). */}
          <div className="min-w-0 lg:flex lg:items-baseline lg:gap-x-2">
            <h2 id="ck-kpi-title" className="shrink-0">
              <button
                type="button"
                onClick={() => onNavigate("invoices")}
                className="ck-h2 font-bold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
              >
                {lang === "fr" ? "Vue d’ensemble" : "نظرة عامة"}
              </button>
            </h2>
            <p className="mt-0.5 text-ck-sm font-medium text-ck-muted lg:mt-0">
              <span className="lg:whitespace-nowrap">
                {lang === "fr"
                  ? `1er – ${now.getDate()} ${now.toLocaleDateString("fr-FR", { month: "long" })}`
                  : `من 1 إلى ${now.getDate()}`}
              </span>
              <span className="hidden lg:inline"> · </span>
              <span className="block lg:inline">
                {lang === "fr" ? "comparé à la même période du mois précédent" : "مقارنة بنفس فترة الشهر الماضي"}
              </span>
            </p>
          </div>
        </div>
        {/* Bande KPI unique : grille, filets, squelettes et filet de
            reprise silencieuse vivent dans `KpiBand` (PR #628
            préservée : `refreshing` + `aria-busy` sur la zone). */}
        <KpiBand kpis={snapshot.kpis} lang={lang} refreshing={refreshing} onNavigate={onNavigate} />
      </section>

      {/* ─────────── 3. LA FLOTTE + L’ACTIVITÉ (réf. « Cars ») ───────────
          À gauche : les véhicules DISPONIBLES (données réelles, photos
          réelles). À droite : « Activité récente » — retours et départs
          du jour, même source que l’ancien panneau « Le jour même »,
          condensé en colonne secondaire. */}
      <div className="grid items-start gap-3 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <AvailableFleet lang={lang} onOpenFleet={() => onNavigate("vehicles")} />
        </div>

        <section
          aria-labelledby="ck-activity-title"
          className="ck-card flex min-w-0 flex-col overflow-hidden lg:col-span-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ck-line px-4 py-2.5 bg-ck-sunken/50">
            <h2 id="ck-activity-title" className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="flex min-w-0 items-center gap-2 ck-h2 font-semibold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
              >
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-ck-sm bg-ck-brand-soft text-ck-brand"
                  aria-hidden="true"
                >
                  <AppIcon name="clock" size="sm" />
                </span>
                <span className="truncate">{lang === "fr" ? "Activité récente" : "النشاط الأخير"}</span>
              </button>
            </h2>
            <div
              role="tablist"
              aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                  event.preventDefault();
                  const next = movementTab === "returns" ? "departures" : "returns";
                  setMovementTab(next);
                  const nextId = next === "returns" ? "ck-tab-returns" : "ck-tab-departures";
                  document.getElementById(nextId)?.focus();
                }
              }}
              className="flex items-center gap-0.5 rounded-ck-md bg-ck-surface p-0.5 border border-ck-line"
            >
              <TabButton
                id="ck-tab-returns"
                controlsId="ck-panel-movements"
                active={movementTab === "returns"}
                onClick={() => setMovementTab("returns")}
                label={lang === "fr" ? "Retours" : "العودات"}
                count={returns.length}
                alert={returns.some((row) => row.offsetDays < 0)}
              />
              <TabButton
                id="ck-tab-departures"
                controlsId="ck-panel-movements"
                active={movementTab === "departures"}
                onClick={() => setMovementTab("departures")}
                label={lang === "fr" ? "Départs" : "المغادرات"}
                count={departures.length}
              />
            </div>
          </div>

          <div
            id="ck-panel-movements"
            role="tabpanel"
            aria-labelledby={movementTab === "returns" ? "ck-tab-returns" : "ck-tab-departures"}
          >
          {movementTab === "returns" ? (
            returns.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  compact
                  icon="calendar"
                  title={lang === "fr" ? "Aucun retour aujourd’hui" : "لا عودة اليوم"}
                  hint={
                    lang === "fr"
                      ? "Les retours de la semaine apparaissent dans le planning ci-dessous."
                      : "تظهر عودات الأسبوع في التخطيط أدناه."
                  }
                />
              </div>
            ) : (
              <ul>
                {returns.slice(0, 6).map((row) => (
                  <ActivityRow key={row.id} row={row} lang={lang} onAction={onMovementAction} onCall={onCall} />
                ))}
              </ul>
            )
          ) : departures.length === 0 ? (
            <div className="p-4">
              <EmptyState
                compact
                icon="calendar"
                title={lang === "fr" ? "Aucun départ aujourd’hui" : "لا مغادرة اليوم"}
                hint={
                  lang === "fr"
                    ? "Crée une réservation pour remplir le planning de la journée."
                    : "أنشئ حجزًا لتعبئة تخطيط اليوم."
                }
                action={
                  <Button variant="brand" size="sm" onClick={onNewReservation}>
                    <AppIcon name="add" size="sm" />
                    {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
                  </Button>
                }
              />
            </div>
          ) : (
            <ul>
              {departures.slice(0, 6).map((row) => (
                <ActivityRow key={row.id} row={row} lang={lang} onAction={onMovementAction} onCall={onCall} />
              ))}
            </ul>
          )}
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ck-line px-4 py-2">
            <span className="text-ck-sm text-ck-muted">
              {(() => {
                const late = returns.filter((row) => row.offsetDays < 0).length;
                if (lang === "ar") return `${late} تأخير`;
                return late > 1 ? `${late} retards` : `${late} retard`;
              })()}
            </span>
          </div>
        </section>
      </div>

      {/* ─────────── 4. L'ACTION ─────────── */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section aria-labelledby="ck-actions-title" className="ck-card flex flex-col overflow-hidden lg:col-span-8 2xl:col-span-8">
          <div className="flex items-start justify-between gap-3 border-b border-ck-line px-4 py-2.5 bg-ck-sunken/50">
            <div className="min-w-0">
              <h2 id="ck-actions-title">
                <button
                  type="button"
                  onClick={() => onNavigate("reservations")}
                  className="flex items-center gap-2 ck-h2 font-semibold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
                >
                  {/* Tuile mobile d'origine (20 px, ton de sévérité) —
                      masquée dès `md`, où la tuile iOS 28 px prend le
                      relais (mobile < 768 px identique). */}
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-ck-xs md:hidden",
                      tone === "danger"
                        ? "bg-ck-danger-soft text-ck-danger"
                        : tone === "warning"
                          ? "bg-ck-warning-soft text-ck-warning"
                          : "bg-ck-success-soft text-ck-success",
                    )}
                    aria-hidden="true"
                  >
                    <AppIcon name="attention" size="sm" />
                  </span>
                  {/* Tuile bureau 28 px, coins 7 px : rouge si un dossier
                      critique, orange sinon — jamais de texte blanc sur
                      ces aplats (le glyphe seul y est posé, cf. D5). */}
                  <span
                    className={cn(
                      "hidden size-7 items-center justify-center rounded-[7px] text-white md:flex",
                      tone === "danger" ? "bg-ios-red" : "bg-ios-orange",
                    )}
                    aria-hidden="true"
                  >
                    <Warning weight="fill" size={20} aria-hidden="true" />
                  </span>
                  <span>{lang === "fr" ? "À traiter maintenant" : "للمعالجة الآن"}</span>
                  {criticalCount > 0 ? (
                    <span className="ck-num inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-ck-xs bg-danger-solid px-1 text-ck-sm font-semibold leading-none text-on-danger">
                      {criticalCount}
                    </span>
                  ) : null}
                </button>
              </h2>
              {/* Sous-titre mobile d'origine uniquement (`md:hidden`) :
                  sous `md` le bloc reste identique à avant ; dès `md`
                  le nombre de dossiers vit dans les onglets et le pied. */}
              <p className="mt-0.5 text-ck-sm font-medium text-ck-muted md:hidden">
                {lang === "fr"
                  ? `${actions.length} dossiers · triés par gravité, le plus ancien d’abord`
                  : `${actions.length} ملفًا · مرتبة حسب الخطورة`}
              </p>
            </div>
          </div>

          {isAllClear({ actions }) ? (
            <div className="p-4">
              <EmptyState
                icon="success"
                title={lang === "fr" ? "Tout est traité" : "تمت معالجة كل شيء"}
                hint={
                  lang === "fr"
                    ? "Aucun retard, aucun impayé critique, aucune échéance dans les 7 jours. Le comptoir peut respirer."
                    : "لا تأخير، لا غير مؤدى حرج، لا استحقاق في الأيام السبعة القادمة."
                }
              />
            </div>
          ) : (
            <>
              {/* Onglets de filtre — compteurs issus de `actionCounts`.
                  Vrais boutons (`aria-selected`), atteignables au Tab,
                  flèches ←/→ comme les onglets « Activité récente ». */}
              <div
                role="tablist"
                aria-label={lang === "fr" ? "Filtrer les dossiers à traiter" : "تصفية الملفات للمعالجة"}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const order: ActionTab[] = ["all", "late", "due", "maintenance"];
                  const at = order.indexOf(actionTab);
                  const delta = event.key === "ArrowRight" ? 1 : -1;
                  const next = order[(at + delta + order.length) % order.length];
                  setActionTab(next);
                  setActionsExpanded(false);
                  document.getElementById(`ck-action-tab-${next}`)?.focus();
                }}
                className="hidden flex-wrap items-center gap-1.5 border-b border-ck-line px-4 py-2 md:flex"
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
                      aria-controls="ck-panel-actions"
                      onClick={() => {
                        setActionTab(tab.id);
                        setActionsExpanded(false);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-ck-md px-2.5 text-ck-sm font-semibold transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45",
                        active ? "bg-ck-ink text-ck-on-ink" : "text-ck-text hover:bg-ck-hover",
                      )}
                    >
                      {tab.label}
                      <span
                        className={cn(
                          "ck-num rounded-ck-xs px-1 text-ck-meta leading-4",
                          tab.id === "late"
                            ? toneSoft("danger")
                            : active
                              ? "bg-ck-inverse/15 text-ck-on-ink"
                              : "bg-ck-sunken text-ck-text",
                        )}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div id="ck-panel-actions" role="tabpanel" aria-labelledby={`ck-action-tab-${actionTab}`} className="hidden md:block">
                {filteredActions.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon="success"
                      title={lang === "fr" ? "Tout est traité" : "تمت معالجة كل شيء"}
                      hint={
                        lang === "fr"
                          ? "Aucun retard, aucun impayé critique, aucune échéance dans les 7 jours. Le comptoir peut respirer."
                          : "لا تأخير، لا غير مؤدى حرج، لا استحقاق في الأيام السبعة القادمة."
                      }
                    />
                  </div>
                ) : (
                  <>
                    {actionGroups.map((group) => (
                      <div key={group.key}>
                        <div
                          className={cn(
                            "flex items-center gap-2 px-4 py-1.5 text-ck-sm font-semibold",
                            group.barClass,
                          )}
                        >
                          {group.key === "late"
                            ? lang === "fr"
                              ? `Retards de retour · ${group.count}`
                              : `تأخيرات الإرجاع · ${group.count}`
                            : lang === "fr"
                              ? `Échéances et maintenance · ${group.count}`
                              : `الاستحقاقات والصيانة · ${group.count}`}
                        </div>
                        <ul>
                          {group.rows.map((item, index) => (
                            <ActionItem
                              key={item.id}
                              item={item}
                              lang={lang}
                              onAction={onAction}
                              onOpen={() => onNavigate(item.target)}
                              last={group.start + index === displayedActions.length - 1}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-ck-line bg-ck-sunken/40 px-4 py-1">
                      <span className="text-ck-sm text-ck-muted">
                        {lang === "fr"
                          ? `${displayedActions.length} dossiers affichés sur ${tabCounts.total}`
                          : `${displayedActions.length} ملفًا معروضًا من أصل ${tabCounts.total}`}
                      </span>
                      {/* Dépliage en place (pas de navigation) : une fois
                          déplié, le lien disparaît et le pied lit M sur M. */}
                      {!actionsExpanded && tabCounts.total > displayedActions.length ? (
                        <button
                          type="button"
                          onClick={() => setActionsExpanded(true)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-ck-xs px-1 py-1 text-ck-sm font-semibold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
                        >
                          {lang === "fr"
                            ? `Voir les ${tabCounts.total} dossiers`
                            : `عرض ${tabCounts.total} ملفًا`}
                          <CaretRight weight="bold" size={14} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </>
                )}
              </div>
              {/* Mobile (< md) : structure d'origine — 6 lignes max,
                  ancien pied (« N de plus »). Le bloc y est identique
                  à avant la refonte (seuls les libellés de pastille
                  suivent le formateur unique, §5 global). */}
              <ul className="md:hidden">
                {actions.slice(0, 6).map((item, index) => (
                  <ActionItem
                    key={item.id}
                    item={item}
                    lang={lang}
                    onAction={onAction}
                    onOpen={() => onNavigate(item.target)}
                    last={index === Math.min(actions.length, 6) - 1}
                  />
                ))}
              </ul>
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-ck-line bg-ck-sunken/40 px-4 py-1 md:hidden">
                <span className="text-ck-sm text-ck-muted">
                  {actions.length > 6
                    ? lang === "fr"
                      ? `${actions.length - 6} de plus, moins urgents`
                      : `${actions.length - 6} إضافية أقل إلحاحًا`
                    : lang === "fr"
                      ? "Chaque ligne porte son action — rien n’est caché derrière un menu."
                      : "كل سطر يحمل إجراءه."}
                </span>
              </div>
            </>
          )}
        </section>

        {/* Étape 7 — `min-w-0` : sans lui, le `min-content` de la liste
            Recouvrement (titre rogné « FACT-2025-0187 · … », 300 px)
            forçait l’item de grille à 334 px à 360 px de large — les
            deux cartes de la colonne dépassaient de 22 px à droite
            de toutes les autres. Les cartes tiennent déjà à 312 px
            par leurs propres `truncate`/`min-w-0` internes. */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-4 2xl:col-span-4">
          <FleetSplit
            slices={snapshot.fleet}
            total={totalVehicles}
            lang={lang}
            onOpen={() => onNavigate("vehicles")}
          />

          <div className="ck-card p-4">
            <PageHeader level="h2"
              title={
                <button
                  type="button"
                  onClick={() => onNavigate("invoices")}
                  className="ck-h2 font-semibold text-ck-ink transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
                >
                  {lang === "fr" ? "Recouvrement" : "التحصيل"}
                </button>
              }
              hint={
                <span className="text-ck-sm font-medium text-ck-muted">
                  {oldestUnpaidDays > 0
                    ? lang === "fr"
                      ? `Plus ancien impayé : ${plural(oldestUnpaidDays, "jour")}`
                      : `أقدم غير مؤدى: ${oldestUnpaidDays} يومًا`
                    : lang === "fr"
                      ? "Aucun dossier échu"
                      : "لا ملفات متأخرة"}
                </span>
              }
            />
            <ul className="mt-2 divide-y divide-ck-line/70">
              {unpaidRows.slice(0, 2).map((action) => (
                <li key={action.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    {/* Étape 7 — `title` : le titre est rogné à 360 px
                        (carte désormais à 312 px) ; texte complet au
                        survol, comme les titres « À traiter ». */}
                    <p className="truncate text-ck-meta font-medium text-ck-ink" title={localized(action.title, lang)}>{localized(action.title, lang)}</p>
                    <p className={cn("text-ck-sm", AGING_TIER_TEXT[agingTier(action.ageDays ?? 0)])}>
                      <span className="ck-num" dir="ltr">{lang === "fr" ? plural(action.ageDays ?? 0, "jour") : action.ageDays}</span>{" "}
                      {lang === "fr" ? "de retard" : "يومًا متأخر"}
                    </p>
                  </div>
                  <Amount
                    value={formatMAD(action.amount ?? 0)}
                    size="sm"
                    dir="ltr"
                    className="shrink-0 font-medium"
                  />
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 py-2">
                <span className="text-ck-sm text-ck-muted">
                  {lang === "fr" ? "Autres dossiers impayés" : "ملفات أخرى غير مؤداة"}
                </span>
                <Amount
                  value={formatMAD(Math.max(0, unpaid - unpaidShown))}
                  size="sm"
                  dir="ltr"
                  className="font-medium text-ck-muted"
                />
              </li>
            </ul>
            <AgingBar ages={unpaidRows.map((action) => action.ageDays ?? 0)} lang={lang} />
            <div className="mt-1 flex items-center justify-between border-t border-ck-line pt-2">
              <span className="text-ck-sm text-ck-muted">
                {lang === "fr" ? "dont TVA collectée (20 %)" : "منها الضريبة (20٪)"}
              </span>
              <Amount
                value={formatMAD(Math.round((unpaid * 20) / 120))}
                size="sm"
                dir="ltr"
                className="font-medium text-ck-text"
              />
            </div>
          </div>

        </div>
      </div>

      {/* ─────────── 5. LA SEMAINE ─────────── */}
      <PlanningGantt
        days={snapshot.planning.days}
        rows={snapshot.planning.rows}
        lang={lang}
        onOpen={() => onNavigate("calendar")}
        full
      />

      {/* ─────────── 6. POUR INFORMATION ───────────
          Les informations non actionnables vivent ICI, en fin de page :
          elles ne doivent jamais occuper la zone d’attention. */}
      <section
        aria-label={lang === "fr" ? "Pour information" : "للعلم"}
        className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-ck-lg border border-ck-line bg-ck-surface/60 px-4 py-2.5"
      >
        <button
          type="button"
          onClick={() => onNavigate("settings")}
          className="ck-micro shrink-0 text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:text-ck-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 rounded-ck-xs"
        >
          {lang === "fr" ? "Pour information" : "للعلم"}
        </button>
        {snapshot.notices.slice(0, 2).map((notice) => (
          <span key={notice.id} className="flex min-w-0 items-center gap-1.5 text-ck-sm text-ck-muted">
            <span
              className={cn(
                "size-1.5 shrink-0 rounded-full",
                notice.tone === "info"
                  ? "bg-ck-info"
                  : notice.tone === "warning"
                    ? "bg-ck-warning"
                    : notice.tone === "danger"
                      ? "bg-ck-danger"
                      : "bg-ck-subtle",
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
        "ck-tap inline-flex h-10 items-center gap-1.5 rounded-ck-sm px-2.5 text-ck-meta font-medium transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45",
        active ? "bg-ck-surface text-ck-ink shadow-ck-1" : "text-ck-muted hover:text-ck-ink",
      )}
    >
      {label}
      <span
        className={cn(
          "ck-num rounded-ck-xs px-1 text-ck-meta leading-4",
          alert
            ? "bg-ck-danger-soft font-semibold text-ck-danger"
            : active
              ? "bg-ck-sunken text-ck-text"
              : "text-ck-muted",
        )}
      >
        {count}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------
   ACTIVITÉ RÉCENTE — ligne compacte (colonne secondaire, réf.
   « Recent Activity »). Heure + horizon à gauche, véhicule + plaque,
   client, statut + solde ; action principale = toute la ligne,
   appel téléphonique en bouton séparé (jamais de bouton dans bouton).
   ------------------------------------------------------------------ */
function ActivityRow({
  row,
  lang,
  onAction,
  onCall,
}: {
  row: MovementRow;
  lang: Locale;
  onAction?: (row: MovementRow) => void;
  onCall?: (row: MovementRow) => void;
}) {
  const { display } = splitClientName(row.client);
  const late = row.offsetDays < 0;
  const today = row.offsetDays === 0;
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Casablanca",
  }).format(new Date(row.at));
  const offsetLabel = row.lateLabel
    ? row.lateLabel
    : today
      ? lang === "fr"
        ? "auj."
        : "اليوم"
      : row.offsetDays === 1
        ? lang === "fr"
          ? "demain"
          : "غدًا"
        : `+${row.offsetDays} j`;

  return (
    <li className="flex items-center gap-1.5 border-b border-ck-line/70 px-2 py-1.5 transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] last:border-b-0 hover:bg-ck-hover">
      {/* Heure + horizon */}
      <div className="flex w-10 shrink-0 flex-col leading-tight">
        <span className="ck-num text-ck-meta font-semibold text-ck-ink" dir="ltr">
          {time}
        </span>
        <span
          className={cn(
            "ck-num text-ck-micro font-semibold",
            late ? "text-ck-danger" : "text-ck-muted",
          )}
          dir="ltr"
        >
          {offsetLabel}
        </span>
      </div>

      {/* Corps cliquable — ouvre le dossier (clôture / ouverture) */}
      <button
        type="button"
        onClick={() => onAction?.(row)}
        className="min-w-0 flex-1 rounded-ck-sm px-1 py-0.5 text-start transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
        aria-label={`${row.vehicle} · ${row.plate} · ${display}`}
      >
        <span className="flex items-center gap-1.5">
          <span className="truncate text-ck-sm font-semibold text-ck-ink" title={row.vehicle}>
            {row.vehicle}
          </span>
          {row.flagged ? (
            <span
              className="shrink-0 rounded-ck-xs bg-ck-danger-soft px-1 py-0.5 text-ck-micro font-semibold text-ck-danger"
              title={lang === "fr" ? "Client en liste noire" : "عميل في القائمة السوداء"}
            >
              {lang === "fr" ? "LN" : "ق.س"}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <PlateBadge plate={row.plate} compact />
          <span className="truncate text-ck-meta text-ck-muted" title={display}>
            {display}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={row.status.tone} size="sm">
            {tr(row.status.label, lang)}
          </StatusBadge>
          {typeof row.balance === "number" && row.balance > 0 ? (
            <Amount value={formatMAD(row.balance)} size="sm" dir="ltr" className="font-medium" />
          ) : null}
        </span>
      </button>

      {/* Appel — bouton séparé, cible ≥ 40 px */}
      {onCall ? (
        <button
          type="button"
          onClick={() => onCall(row)}
          aria-label={`${lang === "fr" ? "Appeler" : "اتصال"} ${display}`}
          className="flex size-9 shrink-0 items-center justify-center rounded-ck-sm text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-surface hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 max-sm:size-11"
        >
          <AppIcon name="phone" size="sm" />
        </button>
      ) : null}
    </li>
  );
}

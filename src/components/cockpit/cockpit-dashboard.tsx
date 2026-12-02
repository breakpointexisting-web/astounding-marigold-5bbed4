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
   3. L’ACTIVITÉ   « Activité récente » : retours / départs du jour (4/12)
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
import { Car, CaretRight, Clock, Key, Phone, Warning } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ErrorState, PlateBadge, toneText } from "./ck-primitives";
import { ActionItem, AgingBar, FleetSplit, KpiBand, PlanningGantt, formatMovementAge } from "./dashboard-components";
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

/* Options du contrôle de période (D4, direction « Plein Jour ») :
   l'ordre suit la maquette (en cours / dernier / 7 jours). */
const PERIOD_KEYS: DashboardPeriodKey[] = ["month", "previous", "week"];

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
  onOpenSearch: () => void;
  onNavigate: (tab: string) => void;
  onAction: (item: ActionItemData) => void;
  onMovementAction: (row: MovementRow) => void;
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
      { key: "late" as const, rows: lateRows, count: tabCounts.lateReturns, barClass: "bg-ds-danger-soft text-ds-danger" },
      { key: "other" as const, rows: otherRows, count: tabCounts.others, barClass: "bg-ds-warning-soft text-ds-warning" },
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
        {onNewReservation ? (
          <Button variant="brand" onClick={onNewReservation} className="px-4 text-[13px]">
            <AppIcon name="add" size="sm" />
            {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
          </Button>
        ) : null}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        {header}
        {/* Bande KPI : l'en-tête de section (titre + contrôle de
            période) manquait à la branche — 42 px de décalage au
            chargement. Squelettes calés sur la bande chargée (même
            géométrie — pas de saut au chargement). La piste de
            période reprend les 3 pastilles (28 px bureau / 48 px
            mobile, plancher tactile < 1024 px). */}
        <section>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-2" aria-hidden="true">
            <div className="min-w-0 lg:flex lg:items-baseline lg:gap-x-2">
              <Skeleton className="h-6 w-40 max-lg:h-12" />
              <Skeleton className="mt-0.5 h-5 w-72 lg:mt-0" />
              <Skeleton className="h-5 w-48 lg:hidden" />
            </div>
            <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px]">
              <Skeleton className="h-7 w-28 rounded-full max-lg:h-12" />
              <Skeleton className="h-7 w-28 rounded-full max-lg:h-12" />
              <Skeleton className="h-7 w-28 rounded-full max-lg:h-12" />
            </div>
          </div>
          <KpiBand kpis={[]} lang={lang} loading onNavigate={onNavigate} />
        </section>
        {/* « Activité récente » : squelette calé sur la carte
            chargée — en-tête 61/81 px, onglets 36/56 px, 4 lignes
            73/95 px (72/94 px la dernière, sans filet bas), pied
            39/43 px. Les hauteurs sont fixes : les lignes chargées
            ne s'enroulent pas (tronquées), le plancher tactile
            48 px < 1024 px est reproduit par `max-lg:`. */}
        <div className="grid items-start gap-3 lg:grid-cols-12">
          <div
            className="flex min-w-0 flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface lg:col-span-4"
            aria-hidden="true"
          >
            <div className="flex items-center gap-2.5 border-b border-ds-line px-4 py-4">
              <Skeleton className="size-6 rounded-[6px] md:size-7 md:rounded-[7px]" />
              <Skeleton className="h-4 w-36 max-lg:h-12" />
            </div>
            <div className="mx-4 mt-3 flex items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px] max-lg:min-h-14">
              <Skeleton className="h-[30px] flex-1 rounded-full max-lg:h-12" />
              <Skeleton className="h-[30px] flex-1 rounded-full max-lg:h-12" />
            </div>
            <div className="mt-3">
              <ul>
                {Array.from({ length: 4 }).map((_, index) => (
                  <li
                    key={index}
                    className={cn(
                      "flex items-center gap-2 px-4",
                      index < 3
                        ? "h-[95px] border-b border-ds-line md:h-[92px] lg:h-[73px]"
                        : "h-[94px] md:h-[91px] lg:h-[72px]",
                    )}
                  >
                    <Skeleton className="hidden size-7 shrink-0 rounded-[7px] md:block" />
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <Skeleton className="h-[21px] w-3/4" />
                      <Skeleton className="h-[18px] w-1/2" />
                      <Skeleton className="h-[22px] w-2/3" />
                    </span>
                    <Skeleton className="size-8 shrink-0 rounded-full max-sm:size-11" />
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5">
              <Skeleton className="h-[18px] w-16" />
            </div>
          </div>
        </div>
        {/* « À traiter » + colonne droite : même grille que le
            chargé (`gap-4`, 8 + 4 colonnes — la branche rendait
            7 + 5, soit −94 px / +98 px à 1440). Bureau : 5 lignes
            de 64 px + 2 barres de groupe de 37 px + pied 47 px ;
            mobile : 6 lignes de 95 px (94 px la dernière) + pied
            43 px. Colonne droite : « Répartition de la flotte »
            222 px + « Recouvrement » 321 px. */}
        <div className="grid items-start gap-4 lg:grid-cols-12">
          <div
            className="flex min-w-0 flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface lg:col-span-8"
            aria-hidden="true"
          >
            <div className="flex items-start gap-3 border-b border-ds-line px-4 py-4">
              <Skeleton className="size-5 shrink-0 rounded-[6px] md:size-7 md:rounded-[7px]" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-7 w-44 max-lg:h-12" />
                <Skeleton className="mt-0.5 h-4 w-full" />
                <Skeleton className="h-4 w-2/3 md:hidden" />
              </div>
            </div>
            <div className="mx-4 mt-3 hidden w-fit items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px] max-lg:min-h-14 md:flex">
              <Skeleton className="h-8 w-24 rounded-full max-lg:h-12" />
              <Skeleton className="h-8 w-24 rounded-full max-lg:h-12" />
              <Skeleton className="h-8 w-28 rounded-full max-lg:h-12" />
              <Skeleton className="h-8 w-28 rounded-full max-lg:h-12" />
            </div>
            <div className="hidden md:block">
              <Skeleton className="mx-4 mt-3 h-[37px] rounded-[10px]" />
              <div className="flex h-[65px] items-center gap-3 border-b border-ds-line px-4 lg:h-16">
                <Skeleton className="h-10 w-1 shrink-0 rounded-full" />
                <Skeleton className="hidden size-7 shrink-0 rounded-[7px] md:block" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-2.5 w-1/2" />
                </span>
                <Skeleton className="hidden h-3 w-14 shrink-0 md:block" />
                <Skeleton className="h-[38px] w-[158px] shrink-0 rounded-ds-control" />
              </div>
              <Skeleton className="mx-4 mt-3 h-[37px] rounded-[10px]" />
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className={cn(
                    "flex h-[65px] items-center gap-3 px-4 lg:h-16",
                    index < 3 && "border-b border-ds-line",
                  )}
                >
                  <Skeleton className="h-10 w-1 shrink-0 rounded-full" />
                  <Skeleton className="hidden size-7 shrink-0 rounded-[7px] md:block" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </span>
                  <Skeleton className="hidden h-3 w-14 shrink-0 md:block" />
                  <Skeleton className="h-[38px] w-[158px] shrink-0 rounded-ds-control" />
                </div>
              ))}
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5">
                <Skeleton className="h-[18px] w-32" />
                <Skeleton className="h-[26px] w-32 rounded-[7px] max-lg:h-12" />
              </div>
            </div>
            <ul className="md:hidden">
              {Array.from({ length: 6 }).map((_, index) => (
                <li
                  key={index}
                  className={cn(
                    "flex items-center gap-3 px-4",
                    index < 5 ? "h-[95px] border-b border-ds-line" : "h-[94px]",
                  )}
                >
                  <Skeleton className="h-10 w-1 shrink-0 rounded-full" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <Skeleton className="h-3 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </span>
                  <Skeleton className="h-[38px] w-24 shrink-0 rounded-ds-control" />
                </li>
              ))}
            </ul>
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5 md:hidden">
              <Skeleton className="h-[18px] w-40" />
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-4" aria-hidden="true">
            {/* « Répartition de la flotte » : en-tête 41/72 px
                (titre + indice + lien « Flotte », retour à la ligne
                libre), barre 10 px + légende 2 × 2, pied 47 px.
                Largeurs calées sur les chaînes mesurées : en arabe
                les libellés sont plus courts (en-tête 1 ligne,
                21 px ; pied 1 ligne, 30 px) — les largeurs suivent
                `lang`, sinon le squelette dépasserait de 37 px. */}
            <div className="flex h-full flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface p-4">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <Skeleton className={cn("h-5 max-lg:h-6", lang === "ar" ? "w-[86px]" : "w-[155px]")} />
                <Skeleton className={cn("h-4", lang === "ar" ? "w-[148px]" : "w-[221px]")} />
                <Skeleton className={cn("ms-auto h-[21px] max-lg:h-12", lang === "ar" ? "w-[64px]" : "w-[55px]")} />
              </div>
              <div className="mt-4">
                <Skeleton className="h-2.5 w-full rounded-full" />
                <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <li key={index} className="flex min-w-0 items-center gap-2">
                      <Skeleton className="size-2.5 shrink-0 rounded-[3px]" />
                      <Skeleton className="h-[18px] w-16" />
                      <Skeleton className="ms-auto h-[18px] w-10 shrink-0" />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4 flex items-start gap-2 border-t border-ds-line pt-3">
                <Skeleton className="mt-px size-4 shrink-0 rounded-full" />
                <span className="flex min-w-0 flex-1 flex-col gap-0">
                  <Skeleton className="h-[17px] w-full" />
                  <Skeleton
                    className={cn(
                      "h-[17px] w-3/4",
                      lang === "ar" ? "hidden" : "max-md:block md:hidden lg:block",
                    )}
                  />
                </span>
              </div>
            </div>
            {/* « Recouvrement » : en-tête 24/48 px, 3 lignes
                57/61 px (41/45 px la dernière), barre d'ancienneté
                34 px, pied 42/46 px. */}
            <div className="overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface p-4">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <Skeleton className="h-6 w-[103px] max-lg:h-12" />
                <Skeleton className="h-4 w-[161px]" />
              </div>
              <ul className="mt-2 divide-y divide-ds-line">
                {Array.from({ length: 3 }).map((_, index) => (
                  <li key={index} className="flex items-center justify-between gap-2 py-2.5">
                    {index < 2 ? (
                      <span className="flex min-w-0 flex-1 flex-col gap-0">
                        <Skeleton className="h-[18px] w-3/4" />
                        <Skeleton className="h-[18px] w-1/2" />
                      </span>
                    ) : (
                      <Skeleton className="h-[18px] w-32" />
                    )}
                    <Skeleton className="h-[21px] w-16 shrink-0" />
                  </li>
                ))}
              </ul>
              <div className="mt-3">
                <Skeleton className="h-2.5 w-full rounded-full" />
                <Skeleton className="mt-2 h-4 w-56" />
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-ds-line py-2.5">
                <Skeleton className="h-[18px] w-32" />
                <Skeleton className="h-[21px] w-16 shrink-0" />
              </div>
            </div>
          </div>
        </div>
        {/* Gantt : en-tête 70/164 px, jours 54/56 px, 8 lignes
            de 32 px — même grille partagée 220/240 px que le
            chargé, ruban toujours LTR. */}
        <div
          className="flex flex-col rounded-ds-card border border-ds-line bg-ds-surface"
          aria-hidden="true"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4">
            <div className="min-w-0">
              <Skeleton className="h-5 w-56 max-lg:h-6" />
              <Skeleton className="mt-0.5 h-4 w-72" />
              <Skeleton className="h-4 w-48 md:hidden" />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Skeleton className="h-4 w-11" />
              <Skeleton className="h-4 w-[62px]" />
              <Skeleton className="h-4 w-[52px]" />
              <Skeleton className="h-4 w-[104px]" />
              <Skeleton className="h-4 w-[74px]" />
              <Skeleton className="h-8 w-[148px] max-lg:h-12" />
            </div>
          </div>
          <div className="ck-timeline overflow-x-auto ck-scroll" dir="ltr">
            <div className="min-w-180 px-4 pb-4 pt-2">
              <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-0 2xl:grid-cols-[240px_minmax(0,1fr)]">
                <div />
                <div className="grid grid-cols-7">
                  {Array.from({ length: 7 }).map((_, index) => (
                    <div
                      key={index}
                      className="flex flex-col items-center gap-0.5 border-b border-ds-line pb-2"
                    >
                      <Skeleton className="h-[21px] w-8" />
                      <Skeleton className="h-[22px] w-[22px] rounded-full" />
                    </div>
                  ))}
                </div>
              </div>
              <ul className="pt-1">
                {Array.from({ length: 8 }).map((_, index) => (
                  <li
                    key={index}
                    className="grid h-8 grid-cols-[220px_minmax(0,1fr)] items-center rounded-[4px]"
                  >
                    <div className="flex min-w-0 items-center gap-2 pe-3">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-5 w-16 shrink-0" />
                    </div>
                    <div className="relative grid h-8 items-center">
                      <Skeleton className="h-2 w-[30%] rounded-[2px]" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        {/* Notices : même bandeau que le chargé (pastille 26 px,
            48 px mobile par le plancher tactile). */}
        <div
          className="flex flex-wrap items-center gap-3 rounded-ds-card border border-ds-line bg-ds-surface px-4 py-2.5"
          aria-hidden="true"
        >
          <Skeleton className="h-[26px] w-28 rounded-full max-lg:h-12" />
          <Skeleton className="h-5 w-[490px] max-w-full max-lg:h-[18px]" />
          <Skeleton className="h-5 w-[306px] max-w-full max-lg:h-[18px]" />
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
        <div className="mb-2 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          {/* Titre + période sur une seule ligne au bureau ; la période
              reste sous le titre sur mobile (deux lignes). Le
              sous-titre suit la période : mois en cours = le libellé
              historique (« 1er – … · comparé à … »), autres périodes =
              libellé de période + comparaison des revenus (chaînes
              serveur existantes). */}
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
            className="flex shrink-0 items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px]"
            role="group"
            aria-label="Période"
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

      {/* ─────────── 3. L’ACTIVITÉ (réf. « Cars ») ───────────
          « Activité récente » — retours et départs du jour, même source
          que l’ancien panneau « Le jour même », condensé en colonne
          secondaire. Les véhicules disponibles ne sont plus affichés
          ici (voir l’onglet Flotte). */}
      <div className="grid items-start gap-3 lg:grid-cols-12">
        <section
          aria-labelledby="ck-activity-title"
          className="flex min-w-0 flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface transition-shadow duration-[var(--ds-dur-1)] ease-ds hover:shadow-ds-hover lg:col-span-4"
        >
          {/* En-tête « Plein Jour » (maquette) : tuile 28 px marque +
              titre 15 px/600, filet bas, sans fond teinté ; les onglets
              vivent sous l'en-tête, sur la piste segmentée. */}
          <div className="flex items-center gap-2.5 border-b border-ds-line px-4 py-4">
            <h2 id="ck-activity-title" className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="flex min-w-0 items-center gap-2 rounded-[7px] text-[15px] font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
              >
                {/* Tuile mobile d'origine (24 px, marque douce) —
                    masquée dès `md`, où la tuile 28 px prend le relais
                    (mobile < 768 px identique). */}
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-ds-brand-soft text-ds-brand md:hidden"
                  aria-hidden="true"
                >
                  <AppIcon name="clock" size="sm" />
                </span>
                {/* Tuile bureau 28 px, coins 7 px, marque : même motif
                    que la tuile d'en-tête « À traiter » (glyphe blanc
                    sur aplat, 8,97:1 en clair). */}
                <span
                  className="hidden size-7 shrink-0 items-center justify-center rounded-[7px] bg-ds-brand text-ds-on-brand md:flex"
                  aria-hidden="true"
                >
                  <Clock weight="fill" size={20} aria-hidden="true" />
                </span>
                <span className="truncate">{lang === "fr" ? "Activité récente" : "النشاط الأخير"}</span>
              </button>
            </h2>
          </div>
          {/* Onglets segmentés « Plein Jour » (maquette) : piste
              `#F7F8FA` (`--ds-tab-track`), pastille blanche active +
              ombre, 13 px/600, compteurs = longueurs des listes. */}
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
            className="mx-4 mt-3 flex items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px]"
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

          <div
            id="ck-panel-movements"
            role="tabpanel"
            aria-labelledby={movementTab === "returns" ? "ck-tab-returns" : "ck-tab-departures"}
            className="mt-3"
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
                  <ActivityRow key={row.id} row={row} lang={lang} onAction={onMovementAction} />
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
                  onNewReservation ? (
                    <Button variant="brand" size="sm" onClick={onNewReservation}>
                      <AppIcon name="add" size="sm" />
                      {lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <ul>
              {departures.slice(0, 6).map((row) => (
                <ActivityRow key={row.id} row={row} lang={lang} onAction={onMovementAction} />
              ))}
            </ul>
          )}
          </div>

          {/* Pied : « N retards » seul — le qualificatif `todayCounts`
              (« N retours · N départs aujourd'hui ») est SUPPRIMÉ sur
              décision de Danvers (maquette approuvée 2026-12-01). */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5">
            <span className="text-ds-sm text-ds-muted">
              {(() => {
                const late = returns.filter((row) => row.offsetDays < 0).length;
                if (lang === "ar") {
                  if (late === 0) return "لا تأخير";
                  if (late === 1) return "تأخير واحد";
                  if (late === 2) return "تأخيران";
                  if (late <= 10) return `${late} تأخيرات`;
                  return `${late} تأخيرًا`;
                }
                return late > 1 ? `${late} retards` : `${late} retard`;
              })()}
            </span>
          </div>
        </section>
      </div>

      {/* ─────────── 4. L'ACTION ───────────
          « À traiter maintenant » — direction « Plein Jour »
          (phase 5, maquette approuvée 2026-12-01) : carte
          `rounded-ds-card`, en-tête sans fond teinté (tuile 28 px +
          titre 15 px/600 + pastille critique + sous-titre visible
          à toutes les largeurs, comme la maquette), onglets sur
          piste `--ds-tab-track` (actif = pastille encre, inversion
          sombre automatique), barres de groupe en retrait coins
          10 px, pied sans fond teinté. Structure et données
          inchangées (mission « À traiter », D1/D3). */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section aria-labelledby="ck-actions-title" className="flex min-w-0 flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface transition-shadow duration-[var(--ds-dur-1)] ease-ds hover:shadow-ds-hover lg:col-span-8 2xl:col-span-8">
          <div className="flex items-start gap-3 border-b border-ds-line px-4 py-4">
            <div className="min-w-0">
              <h2 id="ck-actions-title">
                <button
                  type="button"
                  onClick={() => onNavigate("reservations")}
                  className="flex items-center gap-2 rounded-[7px] text-[15px] font-semibold text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:text-ds-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
                >
                  {/* Tuile mobile d'origine (20 px, ton de sévérité) —
                      masquée dès `md`, où la tuile iOS 28 px prend le
                      relais (mobile < 768 px identique). */}
                  <span
                    className={cn(
                      "flex size-5 items-center justify-center rounded-[6px] md:hidden",
                      tone === "danger"
                        ? "bg-ds-danger-soft text-ds-danger"
                        : tone === "warning"
                          ? "bg-ds-warning-soft text-ds-warning"
                          : "bg-ds-success-soft text-ds-success",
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
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ds-brand px-1 text-ds-xs font-semibold leading-none tabular-nums text-ds-on-brand">
                      {criticalCount}
                    </span>
                  ) : null}
                </button>
              </h2>
              {/* Sous-titre visible à toutes les largeurs (maquette) :
                  aligné sous le titre (tuile 20 px + gap 8 px sous
                  `md`, tuile 28 px + gap 8 px dès `md`). */}
              <p className="mt-0.5 ps-7 text-ds-xs font-medium text-ds-muted md:ps-9">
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
                  Segmenté « Plein Jour » (maquette) : piste
                  `--ds-tab-track`, actif = pastille encre + texte
                  clair (en sombre, l'encre claire donne la pastille
                  blanche de la maquette — inversion voulue).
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
                className="mx-4 mt-3 hidden w-fit items-center gap-0.5 rounded-full bg-ds-tab-track p-[3px] md:flex"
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
                            "mx-4 mt-3 flex items-center gap-2 rounded-[10px] px-3 py-2 text-ds-sm font-semibold",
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
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5">
                      <span className="text-ds-sm text-ds-muted">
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
                          className="inline-flex shrink-0 items-center gap-1 rounded-[7px] px-1 py-1 text-ds-sm font-semibold text-ds-brand-ink transition-colors duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand"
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
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-ds-line px-4 py-2.5 md:hidden">
                <span className="text-ds-sm text-ds-muted">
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

          <div className="overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface p-4 transition-shadow duration-[var(--ds-dur-1)] ease-ds hover:shadow-ds-hover">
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
                    ? "Aucun dossier échu"
                    : "لا ملفات متأخرة"}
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
              <li className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-ds-sm text-ds-muted">
                  {lang === "fr" ? "Autres dossiers impayés" : "ملفات أخرى غير مؤداة"}
                </span>
                <Amount
                  value={formatMAD(Math.max(0, unpaid - unpaidShown))}
                  size="sm"
                  dir="ltr"
                  className="text-[13px] font-semibold"
                />
              </li>
            </ul>
            <AgingBar ages={unpaidRows.map((action) => action.ageDays ?? 0)} lang={lang} />
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-ds-line py-2.5">
              <span className="text-ds-sm text-ds-muted">
                {lang === "fr" ? "dont TVA collectée (20 %)" : "منها الضريبة (20٪)"}
              </span>
              <Amount
                value={formatMAD(Math.round((unpaid * 20) / 120))}
                size="sm"
                dir="ltr"
                className="text-[13px] font-semibold"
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
          elles ne doivent jamais occuper la zone d’attention.
          « Plein Jour » (maquette, `.notices`) : carte plate, pastille
          26 px fond teinté + texte 12 px/600 encre (le libellé n'est
          plus un texte atténué), pastilles 6 px de ton, texte 13 px
          atténué, écart 12 px. */}
      <section
        aria-label={lang === "fr" ? "Pour information" : "للعلم"}
        className="flex flex-wrap items-center gap-3 rounded-ds-card border border-ds-line bg-ds-surface px-4 py-2.5"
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

/* ------------------------------------------------------------------
   ACTIVITÉ RÉCENTE — ligne (direction « Plein Jour », maquette
   approuvée 2026-12-01). Bureau (dès `md`) : grille 4 colonnes
   64 px `[28px_minmax(0,1fr)_auto_32px]`, gaps 6 px — tuile
   Phosphor 28 px (aplat solide du ton, glyphe encre sur warning),
   corps 3 lignes, montant seul en colonne 3 (nombre 14 px/600 sans
   « MAD » + « Montant dû » 11 px dessous, plafonné à 62 px pour
   l'arabe, « — » sans solde), téléphone 32 px en 4e colonne.
   Corps bureau (maquette) :
   · ligne 1 : heure 13 px/700 + véhicule 14 px/600 (entier à 1440) ;
   · ligne 2 : client 13 px (tronqué, `title` présent) + pastille LN ;
   · ligne 3 : plaque (`PlateBadge`) + pastille (âge fusionné
     `formatMovementAge`, sinon libellé serveur).
   ÉCART DOCUMENTÉ vs la consigne « plaque en ligne 2 » : mettre
   plaque + client + pastille sur UNE seule ligne écrase le client
   à 0–28 px à 1440 (mesuré : plaque 83 px + pastille jusqu'à 109 px
   + gaps > colonne centrale 197 px) — trois lignes sur quatre
   n'afficheraient plus aucun nom de client. La maquette approuvée
   (3 lignes, lignes de 85 px) est donc suivie ; les lignes restent
   compactes (~67 px, `min-h-16` + `py-0`, sans le padding 10 px de
   la maquette). Mobile (< 768 px) : structure d'origine conservée
   (flex, 3 zones) — les éléments bureau sont `hidden` et l'ancien
   corps `md:hidden`.
   ------------------------------------------------------------------ */
/* Tuile de ligne : aplat solide du ton de statut + glyphe de la
   couleur « on » du ton — blanc partout sauf warning, où le glyphe
   est encre (8,70:1 mesuré, clair comme sombre). En sombre,
   `--ds-on-warning` vaut #101828 sur l'aplat ambre #F5A524
   (correctif nettoyage final 2026-12-02 — avant : #F2F4F7,
   1,85:1, échec AA, rapport phase 4). */
const MOVEMENT_TILE_TONE: Record<Tone, string> = {
  neutral: "bg-ds-line-strong text-ds-ink",
  info: "bg-ds-info-solid text-ds-on-info",
  success: "bg-ds-success-solid text-ds-on-success",
  warning: "bg-ds-warning-solid text-ds-on-warning",
  danger: "bg-ds-danger-solid text-ds-on-danger",
  brand: "bg-ds-brand text-ds-on-brand",
};
/* Pastille de ligne (maquette) : lavis + texte 600 du ton, pastille
   pleine 22 px — même table que `toneSoft` (ck-primitives), renommée
   en `--ds-*` (les alias `--ck-*` sont dépréciés dans le code neuf). */
const MOVEMENT_PILL_TONE: Record<Tone, string> = {
  neutral: "bg-ds-sunken text-ds-text",
  info: "bg-ds-info-soft text-ds-info",
  success: "bg-ds-success-soft text-ds-success",
  warning: "bg-ds-warning-soft text-ds-warning",
  danger: "bg-ds-danger-soft text-ds-danger",
  brand: "bg-ds-brand-soft text-ds-brand-ink",
};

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
  /* Pastille de la ligne 3 : âge fusionné pour un retour en retard,
     sinon libellé serveur — une seule pastille par ligne, lavis +
     texte 600 (`MOVEMENT_PILL_TONE`, sans bordure ni point). */
  const age = formatMovementAge(row, lang);
  const pill = age ?? { tone: row.status.tone, label: tr(row.status.label, lang) };
  const hasAmount = typeof row.balance === "number" && row.balance > 0;
  const TileIcon = row.kind === "return" ? Car : Key;

  return (
    <li className="flex items-center gap-1.5 border-b border-ds-line px-2 py-1.5 transition-colors duration-[var(--ds-dur-1)] ease-ds last:border-b-0 hover:bg-ds-hover md:grid md:min-h-16 md:grid-cols-[28px_minmax(0,1fr)_auto_32px] md:gap-1.5 md:px-4 md:py-0">
      {/* Tuile Phosphor — bureau seulement (28 px : la carte ne laisse
          pas la place à 32 px + noms de véhicules entiers) */}
      <span
        aria-hidden="true"
        className={cn(
          "hidden size-7 shrink-0 items-center justify-center rounded-[7px] md:flex",
          MOVEMENT_TILE_TONE[row.status.tone],
        )}
      >
        <TileIcon weight="fill" size={16} aria-hidden="true" />
      </span>

      {/* Heure + horizon — mobile seulement */}
      <div className="flex w-10 shrink-0 flex-col leading-tight md:hidden">
        <span className="text-ds-xs font-semibold tabular-nums text-ds-ink" dir="ltr">
          {time}
        </span>
        <span
          className={cn(
            "text-ds-xs font-semibold tabular-nums",
            late ? "text-ds-danger" : "text-ds-muted",
          )}
          dir="ltr"
        >
          {offsetLabel}
        </span>
      </div>

      {/* Corps mobile d'origine — masqué dès `md` */}
      <button
        type="button"
        onClick={() => onAction?.(row)}
        className="min-w-0 flex-1 rounded-[7px] px-1 py-0.5 text-start transition-colors duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand md:hidden"
        aria-label={`${row.vehicle} · ${row.plate} · ${display}`}
      >
        <span className="flex items-center gap-1.5">
          <span className="truncate text-ds-sm font-semibold text-ds-ink" title={row.vehicle}>
            {row.vehicle}
          </span>
          {row.flagged ? (
            <span
              className="shrink-0 rounded-[6px] bg-ds-danger-soft px-1 py-0.5 text-ds-xs font-semibold leading-tight text-ds-danger"
              title={lang === "fr" ? "Client en liste noire" : "عميل في القائمة السوداء"}
            >
              {lang === "fr" ? "LN" : "ق.س"}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          <PlateBadge plate={row.plate} compact />
          <span className="truncate text-ds-xs text-ds-muted" title={display}>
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

      {/* Corps bureau — masqué sous `md` (sans `px-1` : chaque pixel
          compte pour le nom du véhicule dans cette carte étroite) */}
      <button
        type="button"
        onClick={() => onAction?.(row)}
        className="hidden min-w-0 rounded-[7px] py-0.5 text-start transition-colors duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand md:block"
        aria-label={`${row.vehicle} · ${row.plate} · ${display}`}
      >
        <span className="flex min-w-0 flex-col gap-[3px]">
          {/* Ligne 1 — heure + véhicule seul : la plaque a quitté cette
              ligne (maquette « Plein Jour »), le nom tient entier à 1440. */}
          <span className="flex items-baseline gap-2">
            <span className="shrink-0 text-[13px] font-bold tabular-nums text-ds-ink" dir="ltr">
              {time}
            </span>
            <span className="min-w-0 truncate text-ds-base font-semibold text-ds-ink" title={row.vehicle}>
              {row.vehicle}
            </span>
          </span>
          {/* Ligne 2 — client (tronqué, `title` présent) + pastille LN. */}
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-ds-sm text-ds-muted" title={display}>
              {display}
            </span>
            {row.flagged ? (
              <span
                className="shrink-0 rounded-[6px] border border-ds-line px-[5px] py-px text-ds-xs font-semibold leading-tight text-ds-muted"
                title={lang === "fr" ? "Client en liste noire" : "عميل في القائمة السوداء"}
              >
                {lang === "fr" ? "LN" : "ق.س"}
              </span>
            ) : null}
          </span>
          {/* Ligne 3 — plaque + pastille (âge fusionné ou statut serveur).
              Pastille 11 px (et non 12 px comme la maquette) : Inter est
              ~16 % plus large que la police système de la maquette, et
              « Retour attendu » à 12 px mesure 115 px — plaque 85 px +
              pastille 115 px + gap 8 px = 208 px pour une colonne de
              197 px à 1440 (débordement mesuré de 11 px). À 11 px +
              `px-1.5` + gap 6 px, la ligne tient (194 px / 197 px). */}
          <span className="flex items-center gap-1.5">
            <PlateBadge plate={row.plate} compact />
            <span
              className={cn(
                "inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                MOVEMENT_PILL_TONE[pill.tone],
              )}
            >
              {pill.label}
            </span>
          </span>
        </span>
      </button>

      {/* Montant — bureau seulement (« — » sans solde). Sans le suffixe
          « MAD » : le libellé « Montant dû » dessous lève l'ambiguïté
          (le MAD est la seule devise de l'app). Nombre 14 px/600
          (maquette) ; libellé plafonné à 62 px — en arabe
          « المبلغ المستحق » (71 px) passe sur 2 lignes au lieu de
          voler 9 px à la colonne véhicule (correctif maquette §5.5) ;
          en français « Montant dû » (61 px) tient sur une ligne. */}
      {hasAmount ? (
        <span className="hidden text-end tabular-nums md:flex md:flex-col md:items-end">
          <span className="leading-4" dir="ltr">
            <Amount value={formatCount(row.balance)} size="md" className="font-semibold" />
          </span>
          <span className="max-w-[62px] text-[11px] leading-[1.35] text-ds-muted">
            {lang === "fr" ? "Montant dû" : "المبلغ المستحق"}
          </span>
        </span>
      ) : (
        <span className="hidden text-end tabular-nums md:flex md:flex-col md:items-end">
          <span className="text-sm leading-5 text-ds-muted">—</span>
        </span>
      )}

      {/* Appel — lien `tel:` réel : le numéro est une vraie donnée
          du dossier. Cercle bordé (maquette), glyphe encre, 32 px
          bureau / 44 px mobile (`max-sm:size-11`). */}
      {row.phone.trim() ? (
        <a
          href={`tel:${row.phone.replace(/[\s()-]/g, "")}`}
          aria-label={`${lang === "fr" ? "Appeler" : "اتصال"} ${display}`}
          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ds-line bg-ds-surface text-ds-ink transition-colors duration-[var(--ds-dur-1)] ease-ds hover:bg-ds-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand max-sm:size-11"
        >
          <Phone weight="fill" size={16} aria-hidden="true" />
        </a>
      ) : null}
    </li>
  );
}

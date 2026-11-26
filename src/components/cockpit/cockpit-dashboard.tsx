"use client";

/* ============================================================
   TABLEAU DE BORD — COMPOSITION
   ------------------------------------------------------------
   Ordre de lecture :

   1. EN-TÊTE      salutation + prénom · date · UNE ligne de statut · CTA
   2. LE POULS     5 KPI — 100 px, chaque valeur avec sa période
   3. L'ACTION     « À traiter maintenant » (7/12) + flotte & recouvrement (5/12)
   4. LE JOUR      retours / départs (pleine largeur, deux onglets)
   5. LA SEMAINE   planning 7 jours, ruban pleine largeur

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
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AGING_TIER_TEXT, ErrorState, agingTier } from "./ck-primitives";
import { ActionItem, AgingBar, DataRow, FleetSplit, KpiCard, PlanningGantt, ScreenHeader } from "./dashboard-components";
import type {
  ActionItemData,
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
  statusLine,
  todayLabel,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

function statusTone(actions: ActionItemData[]): Tone {
  if (actions.some((a) => a.severity === "critical")) return "danger";
  if (actions.some((a) => a.severity === "high")) return "warning";
  return "success";
}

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
  const criticalCount = actions.filter((a) => a.severity === "critical").length;
  const totalVehicles = snapshot.fleet.reduce((sum, slice) => sum + slice.count, 0);
  const unpaid = snapshot.kpis.find((k) => k.id === "unpaid")?.value ?? 0;
  const unpaidRows = actions.filter((a) => a.kind === "unpaid");
  const unpaidShown = unpaidRows.reduce((sum, a) => sum + (a.amount ?? 0), 0);

  const header = (
    <ScreenHeader
      greeting={greetingFirst(snapshot.user.firstName, now, lang)}
      date={`${todayLabel(now, lang)} · ${snapshot.user.agency}`}
      status={status}
      statusTone={tone}
      onOpenSearch={onOpenSearch}
      onNewReservation={onNewReservation}
      ctaLabel={lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}
      searchLabel={lang === "fr" ? "Rechercher" : "بحث"}
    />
  );

  if (loading) {
    return (
      <div className="space-y-3">
        {header}
        {/* Bande KPI (étape 1) : une seule carte, 5 cellules à filets —
            mêmes paliers de colonnes que la bande chargée, mêmes
            hauteurs de squelette (pas de saut au chargement). */}
        <div className="ck-card grid grid-cols-2 gap-2.5 overflow-hidden p-2.5 md:grid-cols-3 md:gap-0 md:p-0 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, index) => (
            <KpiCard
              key={index}
              lang={lang}
              loading
              index={index}
              kpi={{ id: "revenue", label: { fr: "", ar: "" }, value: 0, format: "mad" }}
            />
          ))}
        </div>
        <div className="grid gap-3 lg:grid-cols-12">
          <div className="ck-card space-y-3 p-4 lg:col-span-7 2xl:col-span-8">
            <Skeleton className="h-3 w-44" />
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-3.5">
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
    <div className="space-y-3">
      {header}

      {/* ─────────── 2. LE POULS ─────────── */}
      <section aria-labelledby="ck-kpi-title">
        <div className="mb-2 flex items-end justify-between gap-3">
          {/* Titre + période sur une seule ligne au bureau ; la période
              reste sous le titre sur mobile (deux lignes). */}
          <div className="min-w-0 lg:flex lg:items-baseline lg:gap-x-2">
            <h2 id="ck-kpi-title" className="ck-h2 shrink-0">
              {lang === "fr" ? "Activité du mois" : "نشاط الشهر"}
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
          <LinkAction onClick={() => onNavigate("invoices")}>
            {lang === "fr" ? "Rapports" : "التقارير"}
          </LinkAction>
        </div>
        {/* Bande KPI unique à filets (étape 1) : une seule carte, 5
            cellules — mêmes paliers de colonnes qu'avant (2 → 3 md →
            5 xl), filets verticaux dès `md:` (voir KpiCard). */}
        <div className="ck-card grid grid-cols-2 gap-2.5 overflow-hidden p-2.5 md:grid-cols-3 md:gap-0 md:p-0 xl:grid-cols-5">
          {snapshot.kpis.map((kpi, index) => (
            <KpiCard key={kpi.id} kpi={kpi} lang={lang} index={index} />
          ))}
        </div>
      </section>

      {/* ─────────── 3. L'ACTION ─────────── */}
      <div className="grid items-start gap-3 lg:grid-cols-12">
        <section aria-labelledby="ck-actions-title" className="ck-card flex flex-col overflow-hidden lg:col-span-7 2xl:col-span-8">
          <div className="flex items-start justify-between gap-3 border-b border-ck-line px-4 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-ck-xs",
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
                <h2 id="ck-actions-title" className="ck-h2">
                  {lang === "fr" ? "À traiter maintenant" : "للمعالجة الآن"}
                </h2>
                {criticalCount > 0 ? (
                  <span className="ck-num inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-ck-xs bg-danger-solid px-1 text-ck-sm font-semibold leading-none text-on-danger">
                    {criticalCount}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-ck-sm font-medium text-ck-muted">
                {lang === "fr"
                  ? `${actions.length} dossiers · triés par gravité, le plus ancien d’abord`
                  : `${actions.length} ملفًا · مرتبة حسب الخطورة`}
              </p>
            </div>
            {onRefresh ? (
              /* Étape 4 — Tooltip Radix sur le bouton icône
                 « Rafraîchir » (`asChild` : pas de bouton dans
                 bouton). Même libellé que l'aria-label existant.
                 `hover:bg-ck-hover` déjà présent ; anneau focus
                 ajouté (même motif que le primitif `Button`).
                 Le `Tooltip` monte son propre Provider : coque
                 non touchée. Survol + focus clavier (Radix). */
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onRefresh}
                    aria-label={lang === "fr" ? "Rafraîchir" : "تحديث"}
                    className="flex size-10 shrink-0 items-center justify-center rounded-ck-sm text-ck-subtle outline-none hover:bg-ck-hover hover:text-ck-ink focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card max-sm:size-11"
                  >
                    <AppIcon name="refresh" size="sm" className={cn(refreshing && "animate-spin")} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{lang === "fr" ? "Rafraîchir" : "تحديث"}</TooltipContent>
              </Tooltip>
            ) : null}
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
              <ul>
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
              <div className="mt-auto flex items-center justify-between gap-2 border-t border-ck-line bg-ck-sunken/40 px-4 py-1">
                <span className="text-ck-sm text-ck-muted">
                  {actions.length > 6
                    ? lang === "fr"
                      ? `${actions.length - 6} de plus, moins urgents`
                      : `${actions.length - 6} إضافية أقل إلحاحًا`
                    : lang === "fr"
                      ? "Chaque ligne porte son action — rien n’est caché derrière un menu."
                      : "كل سطر يحمل إجراءه."}
                </span>
                <LinkAction onClick={() => onNavigate("reservations")}>
                  {lang === "fr" ? "Tout voir" : "عرض الكل"}
                </LinkAction>
              </div>
            </>
          )}
        </section>

        {/* Étape 7 — `min-w-0` : sans lui, le `min-content` de la liste
            Recouvrement (titre rogné « FACT-2025-0187 · … », 300 px)
            forçait l'item de grille à 334 px à 360 px de large — les
            deux cartes de la colonne dépassaient de 22 px à droite
            de toutes les autres. Les cartes tiennent déjà à 312 px
            par leurs propres `truncate`/`min-w-0` internes. */}
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-5 2xl:col-span-4">
          <FleetSplit
            slices={snapshot.fleet}
            total={totalVehicles}
            lang={lang}
            onOpen={() => onNavigate("vehicles")}
          />

          <div className="ck-card p-4">
            <PageHeader level="h2"
              title={lang === "fr" ? "Recouvrement" : "التحصيل"}
              hint={
                <span className="text-ck-sm font-medium text-ck-muted">
                  {lang === "fr" ? "Plus ancien impayé : 19 jours" : "أقدم غير مؤدى: 19 يومًا"}
                </span>
              }
              action={
                <LinkAction onClick={() => onNavigate("invoices")}>
                  {lang === "fr" ? "Factures" : "الفواتير"}
                </LinkAction>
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

      {/* ─────────── 4. LE JOUR ─────────── */}
      <section aria-labelledby="ck-movements-title" className="ck-card overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ck-line px-4 pb-0 pt-3">
          <div className="min-w-0">
            <h2 id="ck-movements-title" className="ck-h2">
              {lang === "fr" ? "Le jour même" : "اليوم"}
            </h2>
            <p className="mb-2.5 mt-0.5 text-ck-sm font-medium text-ck-muted">
              {lang === "fr"
                ? "Retours et départs triés par urgence · action sans quitter l’écran"
                : "العودات والمغادرات مرتبة حسب الإلحاح"}
            </p>
          </div>
          <div
            role="tablist"
            aria-label={lang === "fr" ? "Type de mouvement" : "نوع الحركة"}
            className="mb-2 flex items-center gap-0.5 rounded-ck-md bg-ck-sunken p-0.5"
          >
            <TabButton
              active={movementTab === "returns"}
              onClick={() => setMovementTab("returns")}
              label={lang === "fr" ? "Retours" : "العودات"}
              count={returns.length}
              alert={returns.some((row) => row.offsetDays < 0)}
            />
            <TabButton
              active={movementTab === "departures"}
              onClick={() => setMovementTab("departures")}
              label={lang === "fr" ? "Départs" : "المغادرات"}
              count={departures.length}
            />
          </div>
        </div>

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
              {returns.map((row) => (
                <DataRow key={row.id} row={row} lang={lang} onAction={onMovementAction} onCall={onCall} />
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
            {departures.map((row) => (
              <DataRow key={row.id} row={row} lang={lang} onAction={onMovementAction} onCall={onCall} />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ck-line px-4 py-2">
          {/* Légende des montants : une fois, sous l'onglet qui les porte.
              Pluriel marocain correct : jamais « retard(s) ». */}
          <span className="text-ck-sm text-ck-muted">
            {(() => {
              const late = returns.filter((row) => row.offsetDays < 0).length;
              if (lang === "ar") return `${late} تأخير · المبالغ = المتبقي للأداء`;
              return late > 1
                ? `${late} retards · montants = restes à payer`
                : `${late} retard · montants = restes à payer`;
            })()}
          </span>
          <LinkAction onClick={() => onNavigate("reservations")}>
            {lang === "fr" ? "Toutes les réservations" : "كل الحجوزات"}
          </LinkAction>
        </div>
      </section>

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
          elles ne doivent jamais occuper la zone d'attention. */}
      <section
        aria-label={lang === "fr" ? "Pour information" : "للعلم"}
        className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-ck-lg border border-ck-line bg-ck-surface/60 px-4 py-2.5"
      >
        <span className="ck-micro shrink-0">{lang === "fr" ? "Pour information" : "للعلم"}</span>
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
                au-delà dès qu'elle est longue) ; le texte complet
                reste lisible au survol. */}
            <span className="truncate" title={tr(notice.message, lang)}>{tr(notice.message, lang)}</span>
          </span>
        ))}
        <LinkAction className="ms-auto" onClick={() => onNavigate("settings")}>
          {lang === "fr" ? "Réglages" : "الإعدادات"}
        </LinkAction>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function TabButton({
  active,
  onClick,
  label,
  count,
  alert,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  alert?: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "ck-tap inline-flex h-10 items-center gap-1.5 rounded-ck-sm px-2.5 text-ck-meta font-medium transition-colors",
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

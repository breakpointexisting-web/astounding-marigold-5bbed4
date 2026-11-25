"use client";

/* ============================================================
   COMPOSANTS DU TABLEAU DE BORD
   ------------------------------------------------------------
   Chacun correspond à UN bloc de l'écran et à UNE question :
   · KpiCard     → « comment va l'activité ? »
   · ActionItem  → « que dois-je faire maintenant ? »
   · DataRow     → « que se passe-t-il cette semaine ? »
   · FleetSplit  → « de quoi est faite ma flotte ? »
   · PlanningGantt → « qu'est-ce qui bloque dans 3 jours ? »
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/badges";
import {
  AGING_TIER_BAR,
  AGING_TIER_TEXT,
  Delta,
  MetricRow,
  PlateBadge,
  Sparkline,
  StackedBar,
  agingTier,
  toneBar,
  toneDot,
  toneSoft,
  toneText,
  type AgingTier,
} from "./ck-primitives";
import type {
  ActionItemData,
  ActionKind,
  FleetSlice,
  KpiData,
  Locale,
  MovementRow,
  PlanningDay,
  PlanningRow,
  Tone,
} from "@/lib/cockpit/dashboard-types";
import {
  compactMAD,
  formatCount,
  formatKpiValue,
  formatMAD,
  localized,
  splitClientName,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

/* ==================================================================
   1. KPI CARD
   ------------------------------------------------------------------
   Structure constante : tuile d'icône teintée du rôle · étiquette
   11 px · valeur 28 px tabulaire · delta en pastille + période de
   référence · sparkline 12 points. La carte ne porte AUCUNE
   bordure colorée : seuls la tuile et le delta sont teintés.
   ================================================================== */
/** Rôle visuel de chaque KPI : icône + ton de la tuile. Mapping
    d'affichage par identifiant (les données ne portent pas le rôle). */
const KPI_TILE: Record<KpiData["id"], { icon: AppIconName; tone: Tone }> = {
  revenue: { icon: "cash", tone: "success" },
  occupancy: { icon: "mileage", tone: "info" },
  available: { icon: "fleet", tone: "success" },
  unpaid: { icon: "invoice", tone: "danger" },
  active: { icon: "calendar", tone: "info" },
};
export function KpiCard({
  kpi,
  lang,
  loading,
}: {
  kpi: KpiData;
  lang: Locale;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="ck-card flex flex-col justify-between gap-4 p-4">
        <Skeleton className="h-2.5 w-24" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-3 w-36" />
        </div>
      </div>
    );
  }

  const value = formatKpiValue(kpi);
  const isMoney = kpi.format === "mad";
  const compact = isMoney ? compactMAD(kpi.value) : null;

  return (
    <div
      className={cn(
        // Mobile : une ligne compacte par KPI — libellé à gauche, valeur à
        // droite, contexte dessous. Cinq cartes empilées en 2 colonnes
        // tronquaient chaque chiffre : illisible, donc inutile.
        "ck-card group relative flex flex-col justify-between gap-2 p-3",
        "sm:min-h-[104px] sm:gap-3 sm:p-4",
        "transition-[border-color,box-shadow] duration-[var(--ck-dur-2)] hover:border-ck-line-strong hover:shadow-ck-2",
      )}
    >
      {/* Desktop : libellé + sparkline sur une ligne, deux lignes réservées
          pour que les cinq valeurs s'alignent. Mobile : libellé et
          sparkline côte à côte, valeur en dessous. */}
      <div className="flex items-start justify-between gap-2 sm:min-h-7 sm:block">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-ck-sm",
              toneSoft(KPI_TILE[kpi.id].tone),
            )}
            aria-hidden="true"
          >
            <AppIcon name={KPI_TILE[kpi.id].icon} size="sm" />
          </span>
          <p className="ck-micro">{tr(kpi.label, lang)}</p>
        </div>
        {kpi.spark && kpi.spark.length > 1 ? (
          <Sparkline
            points={kpi.spark}
            tone={kpi.tone === "danger" ? "danger" : kpi.tone === "success" ? "success" : "neutral"}
            width={64}
            height={18}
            className="mt-0.5 shrink-0 opacity-70 transition-opacity group-hover:opacity-100 sm:hidden"
          />
        ) : null}
        {/* Desktop : la sparkline partage la ligne du libellé. */}
        {kpi.spark && kpi.spark.length > 1 ? (
          <Sparkline
            points={kpi.spark}
            tone={kpi.tone === "danger" ? "danger" : kpi.tone === "success" ? "success" : "neutral"}
            width={64}
            height={20}
            className="mt-0.5 hidden shrink-0 opacity-70 transition-opacity group-hover:opacity-100 sm:block"
          />
        ) : null}
      </div>

      <div className="min-w-0">
        <p
          className={cn(
            "flex items-baseline gap-1 truncate",
            // La taille mobile du KPI vit dans cockpit.css (media query),
            // pas dans une classe arbitraire : une seule source de vérité.
            "ck-kpi",
            kpi.tone === "danger" && "text-ck-danger",
          )}
          title={compact ? compact.full : value}
          dir="ltr"
        >
          {compact && isMoney ? (
            <span className="inline-flex items-baseline gap-1">
              <span className="ck-num">{compact.value.split("\u00A0MAD")[0]}</span>
              <span className="text-ck-meta font-medium text-ck-subtle">MAD</span>
            </span>
          ) : (
            value
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
          {typeof kpi.delta === "number" ? (
            <>
              <Delta value={kpi.delta} unit={kpi.deltaUnit} invert={kpi.id === "unpaid"} />
              {kpi.compareLabel ? (
                <span className="text-ck-meta text-ck-subtle">{tr(kpi.compareLabel, lang)}</span>
              ) : null}
            </>
          ) : kpi.foot ? (
            <span className="text-ck-meta text-ck-subtle">{tr(kpi.foot, lang)}</span>
          ) : null}
        </div>
        {typeof kpi.delta === "number" && kpi.foot ? (
          // Deux lignes lisibles valent mieux qu'une ligne rognée : le
          // contexte ne disparaît jamais derrière une ellipse.
          <p className="mt-0.5 text-ck-meta text-ck-subtle/90">{tr(kpi.foot, lang)}</p>
        ) : null}
      </div>
    </div>
  );
}

/* ==================================================================
   2. ACTION ITEM — une ligne = un problème = une action
   ------------------------------------------------------------------
   Colonne de gravité (3 px), icône, texte, montant/ancienneté,
   bouton. Le bouton est TOUJOURS visible (jamais au survol seul :
   un comptoir travaille au clavier et au doigt).
   ================================================================== */
const ACTION_ICON: Record<ActionKind, AppIconName> = {
  late_return: "fleet",
  unpaid: "invoice",
  maintenance: "maintenance",
  infraction: "infraction",
  document: "calendar",
  claim: "claims",
};

const SEVERITY_TONE: Record<ActionItemData["severity"], Tone> = {
  critical: "danger",
  high: "warning",
  medium: "neutral",
};

export function ActionItem({
  item,
  lang,
  onAction,
  onOpen,
  last,
}: {
  item: ActionItemData;
  lang: Locale;
  onAction: (item: ActionItemData) => void;
  onOpen?: (item: ActionItemData) => void;
  last?: boolean;
}) {
  const tone = SEVERITY_TONE[item.severity];
  /** Échéance documentaire proche (≤ 7 j) : le détail passe en ambre.
      La sévérité `high` est déjà fournie par les données. */
  const isDocSoon = item.kind === "document" && item.severity === "high";

  return (
    <li
      className={cn(
        "group relative flex items-center gap-3 py-2.5 ps-4 pe-3 transition-colors hover:bg-ck-hover",
        !last && "border-b border-ck-line/70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-2.5 start-0 w-[3px] rounded-full",
          tone === "danger" ? "bg-ck-danger" : tone === "warning" ? "bg-ck-warning" : "bg-transparent",
        )}
      />

      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-ck-sm",
          tone === "danger" && "bg-ck-danger-soft text-ck-danger",
          tone === "warning" && "bg-ck-warning-soft text-ck-warning",
          tone === "neutral" && "bg-ck-sunken text-ck-subtle",
        )}
        aria-hidden="true"
      >
        <AppIcon name={ACTION_ICON[item.kind]} size="sm" />
      </span>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen?.(item)}
          className="block w-full text-start"
          disabled={!onOpen}
        >
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="truncate text-ck-sm font-medium text-ck-ink">
              {localized(item.title, lang)}
            </span>
            {item.ageDays ? (
              <span
                className={cn(
                  "shrink-0 text-[13px] font-medium",
                  tone === "danger" ? "text-ck-danger" : tone === "warning" ? "text-ck-warning" : "text-ck-muted",
                )}
                dir="ltr"
              >
                <span className="ck-num">{item.ageDays}</span> j
              </span>
            ) : null}
          </span>
          <span
            className={cn(
              "mt-0.5 block truncate text-ck-meta leading-[18px] text-ck-subtle",
              isDocSoon && "text-ck-warning",
            )}
          >
            {localized(item.detail, lang)}
          </span>
        </button>
      </div>

      <div className="mt-0.5 flex shrink-0 items-center gap-2">
        {item.amount && item.amount > 0 ? (
          <span className="hidden text-ck-meta font-medium text-ck-ink sm:block" dir="ltr">
            <span className="ck-num">{formatMAD(item.amount)}</span>
          </span>
        ) : null}
        <Button variant="outline" size="sm" onClick={() => onAction(item)}>
          {tr(item.actionLabel, lang)}
        </Button>
      </div>
    </li>
  );
}

/* ==================================================================
   3. DATA ROW — départ ou retour du jour
   ------------------------------------------------------------------
   Grille : heure · véhicule + plaque · client · statut · action.
   Survol : l'action rapide devient visible, mais un bouton discret
   reste accessible au clavier (focus-visible).
   ================================================================== */
export function DataRow({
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

  return (
    <li
      className={cn(
        "group relative grid items-center gap-x-3 gap-y-1 border-b border-ck-line/70 px-3 py-2.5 last:border-b-0",
        "grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[56px_minmax(0,1.35fr)_minmax(0,1fr)_auto_auto]",
        "transition-colors hover:bg-ck-hover",
      )}
    >
      {/* Heure + retard */}
      <div className="flex flex-col leading-tight">
        <span className="ck-num text-ck-meta font-medium text-ck-ink" dir="ltr">
          {new Intl.DateTimeFormat("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Africa/Casablanca",
          }).format(new Date(row.at))}
        </span>
        {row.lateLabel ? (
          <span className="ck-num text-[13px] font-semibold text-ck-danger" dir="ltr">
            {row.lateLabel}
          </span>
        ) : today ? (
          <span className="text-[13px] text-ck-subtle">{lang === "fr" ? "auj." : "اليوم"}</span>
        ) : (
          <span className="text-[13px] text-ck-subtle">{lang === "fr" ? "demain" : "غدًا"}</span>
        )}
      </div>

      {/* Véhicule + plaque */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0">
          <span className="block truncate text-ck-sm font-medium text-ck-ink">{row.vehicle}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <PlateBadge plate={row.plate} compact />
            <span className="truncate text-[13px] text-ck-subtle sm:hidden">{display}</span>
          </span>
        </span>
      </div>

      {/* Client — masqué en très petit écran (déjà répété sous la plaque) */}
      <div className="hidden min-w-0 sm:block">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-ck-meta text-ck-text" title={display}>
            {display}
          </span>
          {row.flagged ? (
            <span
              className="shrink-0 rounded-ck-xs bg-ck-danger-soft px-1 py-0.5 text-[12px] font-semibold text-ck-danger"
              title={lang === "fr" ? "Client en liste noire" : "عميل في القائمة السوداء"}
            >
              {lang === "fr" ? "LN" : "ق.س"}
            </span>
          ) : null}
        </span>
        <span className="block text-[13px] text-ck-subtle tabular-nums" dir="ltr">
          {row.phone}
        </span>
      </div>

      {/* Statut + solde */}
      <div className="flex flex-col items-end gap-0.5 sm:items-start">
        <StatusBadge tone={row.status.tone} size="sm">
          {tr(row.status.label, lang)}
        </StatusBadge>
        {row.balance ? (
          <span className="text-[13px] text-ck-subtle">
            {lang === "fr" ? "Reste " : "الباقي "}
            <span className="ck-num" dir="ltr">{formatMAD(row.balance)}</span>
          </span>
        ) : null}
      </div>

      {/* Actions rapides — visibles au survol, TOUJOURS au focus clavier */}
      <div className="col-span-3 flex items-center justify-end gap-1 sm:col-span-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
        {onCall ? (
          <button
            type="button"
            onClick={() => onCall(row)}
            aria-label={`Appeler ${display}`}
            title={lang === "fr" ? "Appeler" : "اتصال"}
            className="flex size-10 items-center justify-center rounded-ck-sm text-ck-subtle hover:bg-ck-surface hover:text-ck-ink max-sm:size-11"
          >
            <AppIcon name="phone" size="sm" />
          </button>
        ) : null}
        <Button variant="outline" size="sm" onClick={() => onAction?.(row)}>
          {row.kind === "return"
            ? lang === "fr"
              ? "Clôturer"
              : "إغلاق"
            : lang === "fr"
              ? "Ouvrir"
              : "فتح"}
        </Button>
      </div>
    </li>
  );
}

/* ==================================================================
   4. RÉPARTITION DE LA FLOTTE
   ------------------------------------------------------------------
   Un anneau serait joli ; une barre empilée + 4 lignes chiffrées est
   PLUS LISIBLE en 1 seconde et tient dans 1/3 de colonne.
   ================================================================== */
export function FleetSplit({
  slices,
  total,
  lang,
  onOpen,
  blocked = 2,
}: {
  slices: FleetSlice[];
  total: number;
  lang: Locale;
  onOpen?: () => void;
  blocked?: number;
}) {
  /* Mapping unique statut → couleur (Règle 2.1) : loué = bleu,
     réservé = violet (aplat plein), disponible = vert,
     maintenance = ambre, hors service = ardoise. Aplats -500 :
     aucun texte ne repose dessus, donc pas de contrainte AA ici. */
  const barStyle = (id: FleetSlice["id"]): React.CSSProperties => {
    if (id === "rented") return { background: "var(--ck-info-500)" };
    if (id === "reserved") return { background: "var(--ck-reserved-500)" };
    if (id === "available") return { background: "var(--ck-success-500)" };
    if (id === "maintenance") return { background: "var(--ck-warning-500)" };
    return { background: "var(--ck-slate-500)" };
  };

  const available = slices.find((slice) => slice.id === "available")?.count ?? 0;

  return (
    <div className="ck-card flex h-full flex-col p-4">
      <PageHeader level="h2"
        title={lang === "fr" ? "Répartition de la flotte" : "توزيع الأسطول"}
        hint={
          lang === "fr"
            ? `${formatCount(total)} véhicules actifs · ${formatCount(available)} libres aujourd’hui`
            : `${formatCount(total)} مركبة نشطة · ${formatCount(available)} متوفرة اليوم`
        }
        action={onOpen ? <LinkAction onClick={onOpen}>{lang === "fr" ? "Flotte" : "الأسطول"}</LinkAction> : undefined}
      />
      <div className="mt-3">
        <StackedBar
          height={10}
          segments={slices.map((slice) => ({
            id: slice.id,
            label: tr(slice.label, lang),
            count: slice.count,
            style: barStyle(slice.id),
          }))}
        />
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-0.5">
          {slices.map((slice) => (
            <li key={slice.id}>
              <MetricRow
                tone={slice.tone}
                dot={false}
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={barStyle(slice.id)}
                      aria-hidden="true"
                    />
                    {tr(slice.label, lang)}
                  </span>
                }
                value={
                  <span dir="ltr" className="inline-flex items-baseline">
                    <span className="ck-num text-ck-ink">{formatCount(slice.count)}</span>
                    <span className="ck-num ms-1 text-[12px] font-normal text-ck-subtle">
                      {Math.round((slice.count / Math.max(total, 1)) * 100)} %
                    </span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex items-start gap-1.5 border-t border-ck-line pt-2.5 text-[13px] leading-[17px] text-ck-subtle">
        <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
        <p>
          {lang === "fr"
            ? `${blocked} immobilisations atelier (carrosserie, révision) comptent dans l’occupation.`
            : `${blocked} مركبات في الورشة تُحتسب في نسبة الإشغال.`}
        </p>
      </div>
    </div>
  );
}

/* ==================================================================
   4b. BARRE D'ANCIENNETÉ (recouvrement)
   ------------------------------------------------------------------
   Répartition des impayés par palier de gravité : 0-30 j ambre,
   31-60 j orange, > 60 j rouge. Les segments sont proportionnels
   au NOMBRE de dossiers (pas aux montants : les montants restent
   en texte neutre dans la liste). Fonction pure d'affichage : ne
   lit que les `ageDays` déjà fournis.
   ================================================================== */
export function AgingBar({ ages, lang }: { ages: number[]; lang: Locale }) {
  const tiers: AgingTier[] = ["warning", "orange", "danger"];
  const counts = tiers.map((tier) => ages.filter((age) => agingTier(age) === tier).length);
  const total = ages.length;
  if (total === 0) return null;
  const tierLabel: Record<AgingTier, Record<Locale, string>> = {
    warning: { fr: "0–30 jours", ar: "0–30 يومًا" },
    orange: { fr: "31–60 jours", ar: "31–60 يومًا" },
    danger: { fr: "> 60 jours", ar: "أكثر من 60 يومًا" },
  };
  return (
    <div className="mt-3">
      <StackedBar
        height={10}
        segments={tiers.map((tier, index) => ({
          id: tier,
          label: tierLabel[tier][lang],
          count: counts[index],
          style: { background: AGING_TIER_BAR[tier] },
        }))}
      />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5">
        {tiers.map((tier, index) => (
          <li key={tier} className="inline-flex items-center gap-1.5 text-[13px] text-ck-muted">
            <span
              className="size-2.5 shrink-0 rounded-[2px]"
              style={{ background: AGING_TIER_BAR[tier] }}
              aria-hidden="true"
            />
            <span className={AGING_TIER_TEXT[tier]}>{tierLabel[tier][lang]}</span>
            <span className="ck-num font-medium text-ck-ink" dir="ltr">
              {formatCount(counts[index])}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ==================================================================
   5. PLANNING — mini-Gantt 7 jours
   ------------------------------------------------------------------
   Le temps va TOUJOURS de gauche à droite, même en arabe : une
   frise chronologique inversée serait illisible.
   Ligne du jour marquée (fond creusé), week-end teinté.
   ================================================================== */
/* Trois états, TROIS COULEURS SÉMANTIQUES (Règle 2.1) : loué = bleu,
   réservé = violet (aplat plein), atelier = ambre. Texte blanc sur
   aplats -solid (≥ 4,5:1) ; l'atelier garde un fond doux + texte
   ambre, sans hachures. Le rouge n'apparaît que si un retour est
   dépassé (bordure pointillée danger). */
const STATE_CLASS: Record<PlanningRow["state"], string> = {
  rented: "border-transparent bg-ck-info-solid text-ck-on-info",
  reserved: "border-transparent bg-ck-reserved-solid text-ck-on-reserved",
  maintenance: "border-ck-warning-line bg-ck-warning-soft text-ck-warning",
};

const STATE_LABEL: Record<PlanningRow["state"], Record<Locale, string>> = {
  rented: { fr: "Loué", ar: "مكتراة" },
  reserved: { fr: "Réservé", ar: "محجوزة" },
  maintenance: { fr: "Atelier", ar: "ورشة" },
};

export function PlanningGantt({
  days,
  rows,
  lang,
  onOpen,
  full = false,
}: {
  days: PlanningDay[];
  rows: PlanningRow[];
  lang: Locale;
  onOpen?: () => void;
  full?: boolean;
}) {
  const visible = full ? rows.slice(0, 8) : rows.slice(0, 5);
  const dayCount = days.length;

  return (
    <section className="ck-card flex flex-col" aria-labelledby="ck-planning-title">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ck-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="ck-planning-title" className="ck-h2">
            {lang === "fr" ? "Planning de la flotte · 7 jours" : "تخطيط الأسطول · 7 أيام"}
          </h2>
          <p className="mt-0.5 text-[13px] text-ck-subtle">
            {lang === "fr"
              ? "Locations, réservations et atelier · le ruban va toujours de gauche à droite"
              : "الكراءات والحجوزات والورشة · الشريط دائمًا من اليسار إلى اليمين"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {onOpen ? (
            <LinkAction onClick={onOpen}>{lang === "fr" ? "Ouvrir le calendrier" : "فتح التقويم"}</LinkAction>
          ) : null}
        </div>
      </div>

      <div className="ck-timeline overflow-x-auto ck-scroll" dir="ltr">
        <div className="min-w-[720px] px-4 pb-1 pt-2">
          {/* En-tête des jours — mêmes colonnes que les barres */}
          <div className="grid grid-cols-[208px_minmax(0,1fr)] gap-0">
            <div />
            <div className="grid" style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(0, 1fr))` }}>
              {days.map((day) => (
                <div
                  key={day.key}
                  className={cn(
                    "flex flex-col items-center gap-0.5 border-b pb-2",
                    day.today ? "border-ck-ink" : "border-ck-line",
                  )}
                >
                  <span
                    className={cn(
                      "text-[12px] uppercase tracking-[0.04em]",
                      day.today ? "font-semibold text-ck-ink" : "text-ck-subtle",
                    )}
                  >
                    {day.short[lang].split(" ")[0]}
                  </span>
                  <span
                    className={cn(
                      "ck-num flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[13px]",
                      day.today
                        ? "bg-ck-ink font-semibold text-ck-inverse"
                        : day.off
                          ? "text-ck-subtle"
                          : "text-ck-text",
                    )}
                  >
                    {day.short[lang].split(" ").slice(-1)[0]}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Lignes */}
          <ul className="pt-1">
            {visible.map((row) => (
              <li
                key={row.id}
                className="group grid grid-cols-[168px_minmax(0,1fr)] items-center rounded-ck-xs transition-colors hover:bg-ck-hover"
              >
                <div className="flex min-w-0 items-center gap-2 pe-3" title={`${row.vehicle} · ${row.client}`}>
                  <span className="truncate text-ck-meta font-medium text-ck-ink">{row.vehicle}</span>
                  <PlateBadge plate={row.plate} compact className="shrink-0" />
                </div>
                <div
                  className="relative grid h-9 items-center"
                  style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(0, 1fr))` }}
                >
                  {/* Colonnes de fond : week-end + aujourd'hui */}
                  {days.map((day) => (
                    <span
                      key={`bg-${day.key}`}
                      aria-hidden="true"
                      className={cn(
                        "absolute inset-y-0 border-e border-ck-line/50",
                        day.off && "bg-ck-sunken/60",
                      )}
                      style={{
                        left: `${(days.indexOf(day) / dayCount) * 100}%`,
                        width: `${(1 / dayCount) * 100}%`,
                      }}
                    />
                  ))}
                  {/* Barre */}
                  <span
                    className={cn(
                      "absolute inset-y-1.5 flex items-center gap-1 overflow-hidden rounded-ck-xs border px-1.5",
                      STATE_CLASS[row.state],
                      row.late && "border-dashed border-ck-danger",
                    )}
                    style={{
                      left: `calc(${(row.start / dayCount) * 100}% + 1px)`,
                      width: `calc(${((row.end - row.start + 1) / dayCount) * 100}% - 2px)`,
                    }}
                    title={`${row.vehicle} · ${STATE_LABEL[row.state][lang]} · ${row.start + 1}–${row.end + 1}`}
                  >
                    <span className="truncate text-[12px] font-medium leading-none">
                      {row.late
                        ? lang === "fr"
                          ? "retour dépassé"
                          : "إرجاع متجاوز"
                        : STATE_LABEL[row.state][lang]}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-ck-line px-4 py-2">
        {(["rented", "reserved", "maintenance"] as const).map((state) => (
          <span key={state} className="inline-flex items-center gap-1.5 text-[13px] text-ck-muted">
            <span className={cn("size-2.5 rounded-[3px] border", STATE_CLASS[state])} aria-hidden="true" />
            {STATE_LABEL[state][lang]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 text-[13px] text-ck-muted">
          <span className="size-2.5 rounded-[3px] border border-dashed border-ck-danger bg-ck-danger-soft" aria-hidden="true" />
          {lang === "fr" ? "Retour dépassé" : "إرجاع متجاوز"}
        </span>
        <span className="ms-auto inline-flex items-center gap-1.5 text-[13px] text-ck-subtle">
          <span className="size-2.5 rounded-[3px] bg-ck-sunken" aria-hidden="true" />
          {lang === "fr" ? "Week-end" : "نهاية الأسبوع"}
        </span>
        {full && rows.length > visible.length ? (
          <span className="text-[13px] text-ck-subtle">
            · {rows.length - visible.length} {lang === "fr" ? "autres véhicules" : "مركبات أخرى"}
          </span>
        ) : null}
      </div>
    </section>
  );
}

/* ==================================================================
   6. EN-TÊTE DE L'ÉCRAN
   ------------------------------------------------------------------
   Une salutation avec prénom, une date, UNE ligne de statut
   (construite depuis les actions, donc sans doublon), un CTA unique.
   ================================================================== */
export function ScreenHeader({
  greeting,
  date,
  status,
  statusTone,
  onOpenSearch,
  onNewReservation,
  ctaLabel,
  searchLabel,
}: {
  greeting: string;
  date: string;
  status: string;
  statusTone: Tone;
  onOpenSearch: () => void;
  onNewReservation: () => void;
  ctaLabel: string;
  searchLabel: string;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-ck-subtle" aria-hidden="true" />
          <p className="text-[13px] font-medium uppercase tracking-[0.05em] text-ck-subtle">{date}</p>
        </div>
        <h1 className="ck-h1 mt-1.5 truncate">{greeting}</h1>
        <p className={cn("mt-1 truncate text-ck-sm font-medium", toneText(statusTone))}>{status}</p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="sm" onClick={onOpenSearch} className="lg:hidden">
          <AppIcon name="search" size="sm" />
          {searchLabel}
        </Button>
        <Button variant="brand" onClick={onNewReservation} className="px-4 text-ck-sm">
          <AppIcon name="add" size="sm" />
          {ctaLabel}
        </Button>
      </div>
    </div>
  );
}

/* ==================================================================
   7. ÉTAT DE CHARGEMENT COMPLET — même géométrie que l'écran réel
   ================================================================== */
export function DashboardSkeleton({ lang }: { lang: Locale }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-2.5 w-40" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-3 w-72" />
        </div>
        <Skeleton className="h-10 w-40 rounded-ck-md" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <KpiCard
            key={index}
            lang={lang}
            loading
            kpi={{ id: "revenue", label: { fr: "", ar: "" }, value: 0, format: "mad" }}
          />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="ck-card space-y-3 p-4 lg:col-span-7">
          <Skeleton className="h-3 w-40" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 py-1">
              <Skeleton className="size-7 rounded-ck-sm" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-2.5 w-5/6" />
              </div>
              <Skeleton className="h-7 w-24 rounded-ck-md" />
            </div>
          ))}
        </div>
        <div className="ck-card space-y-3 p-4 lg:col-span-5">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-2.5 w-full rounded-full" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
          <Skeleton className="mt-4 h-[168px] w-full rounded-ck-md" />
        </div>
      </div>
      <div className="ck-card p-4">
        <div className="flex gap-4 border-b border-ck-line pb-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-24" />
          ))}
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-ck-line/60 py-3 last:border-0">
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="ms-auto h-3 w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================================================================
   8. NOTICE — information non actionnable. Maximum 2, jamais plus.
   ================================================================== */
export function Notice({ tone, message }: { tone: Tone; message: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-ck-subtle">
      <span className={cn("size-1 rounded-full", toneDot(tone))} aria-hidden="true" />
      <span className="truncate">{message}</span>
    </span>
  );
}


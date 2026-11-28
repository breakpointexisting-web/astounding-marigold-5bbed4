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
import { Car, FileText, Receipt, ShieldCheck, Siren, Wrench, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/badges";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AGING_TIER_BAR,
  AGING_TIER_TEXT,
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
  formatMAD,
  localized,
  plural,
  splitClientName,
} from "@/lib/cockpit/dashboard-cockpit";

const tr = (record: Record<Locale, string>, lang: Locale) => record[lang] ?? record.fr;

/* ==================================================================
   1. KPI — bande unique « Le Pouls » (refonte KPI, nov. 2026)
   ------------------------------------------------------------------
   UNE bande bordée (`ck-kpi-band`) : bureau = grille 9 colonnes
   `1.5fr 1px 1fr 1px 1fr 1px 1fr 1px 1fr` (les colonnes 1 px sont
   des filets `--ck-line-soft`, marge verticale 18 px) ; mobile
   (< 768 px) = héros pleine largeur puis 4 cartes 2×2, chacune
   bordée, min-height 112 px. Chaque carte est un `<button>` qui
   appelle `onNavigate(target)` (pas d'URL par module — précédent
   PR #622). Valeur 32 px / 600 bureau, 28 px héros / 24 px autres
   sur mobile (règle `.ck-kpi-band .ck-kpi-value`, tokens.css).
   Rouge réservé aux
   exceptions (impayés, retards, delta négatif) ; delta positif ou
   nul = pastille NEUTRE (le vert est réservé aux pastilles
   « disponibles »). Aucun texte de contexte n'est rogné.
   ================================================================== */

/** Champs ajoutés par l'API — tous optionnels : chaque ligne qui dépend
    d'un champ absent est MASQUÉE, jamais inventée. */

/** Cible de navigation par KPI (noms d'onglets `onNavigate`). */
const KPI_TARGET: Record<KpiData["id"], string> = {
  revenue: "invoices",
  occupancy: "vehicles",
  available: "vehicles",
  unpaid: "invoices",
  active: "reservations",
};
/** Ordre canonique de la bande (le héros Revenus en premier). */
const KPI_ORDER: KpiData["id"][] = ["revenue", "occupancy", "available", "unpaid", "active"];
/** Libellés courts mobiles (FR, spec) — repli = libellé complet. */
const KPI_SHORT_FR: Record<Exclude<KpiData["id"], "revenue">, string> = {
  occupancy: "Occupation",
  available: "Disponibles",
  unpaid: "Impayés",
  active: "En cours",
};

/* ------------------------------------------------------------------
   Tuile d'icône « app icon » : 28 px (24 px mobile), glyphe blanc
   18 px (16 px mobile), dégradé linéaire 180° — les SEULS hexadécimaux
   en ligne du fichier. Glyphe SVG dessiné à la main (style SF),
   jamais Lucide ici. Décoratif : `aria-hidden`.
   ------------------------------------------------------------------ */
export type KpiIconName = "banknote" | "activity" | "car" | "document" | "calendar";
const KPI_ICON_GRADIENT: Record<KpiIconName, [string, string]> = {
  banknote: ["#BC2F45", "#7E1626"],
  activity: ["#9A9AA0", "#5E5E63"],
  car: ["#47D96B", "#2BAE4B"],
  document: ["#FF6B60", "#E0342A"],
  calendar: ["#40A0FF", "#0A68EE"],
};
const KPI_ICON_FOR_KPI: Record<KpiData["id"], KpiIconName> = {
  revenue: "banknote",
  occupancy: "activity",
  available: "car",
  unpaid: "document",
  active: "calendar",
};

export function KpiIconTile({ name, pct }: { name: KpiIconName; pct?: number }) {
  const [top, bottom] = KPI_ICON_GRADIENT[name];
  return (
    <span
      aria-hidden="true"
      className="flex size-6 shrink-0 items-center justify-center rounded-[7px] shadow-[inset_0_0_0_.5px_rgba(0,0,0,.16),inset_0_1px_0_rgba(255,255,255,.28),0_1px_2px_rgba(16,24,40,.14)] dark:shadow-[inset_0_0_0_.5px_rgba(255,255,255,.14),inset_0_1px_0_rgba(255,255,255,.28),0_1px_2px_rgba(0,0,0,.5)] md:size-7"
      style={{ background: `linear-gradient(180deg, ${top}, ${bottom})` }}
    >
      <svg viewBox="0 0 24 24" className="size-4 md:size-[18px]" fill="#fff" focusable="false">
        {name === "banknote" ? (
          <path
            fillRule="evenodd"
            d="M5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5v-7A2.5 2.5 0 0 1 5.5 6ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6.2 11.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8ZM17.8 11.1a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z"
          />
        ) : name === "activity" ? (
          <>
            <circle cx="12" cy="12" r="7" fill="none" stroke="#fff" strokeWidth="3" strokeOpacity=".4" />
            <circle
              cx="12"
              cy="12"
              r="7"
              fill="none"
              stroke="#fff"
              strokeWidth="3"
              strokeLinecap="round"
              transform="rotate(-90 12 12)"
              strokeDasharray={`${(((pct ?? 0) * 43.98) / 100).toFixed(2)} 44`}
            />
          </>
        ) : name === "car" ? (
          <path
            fillRule="evenodd"
            d="M5.2 9.5 6.6 6.2c.4-.7.8-.9 1.4-.9h8c.6 0 1 .2 1.4.9l1.4 3.3c1.7.3 2.4 1.1 2.4 2.5v3.1c0 .6-.4 1-1 1H19V17.2c0 .6-.4 1-1 1h-.8c-.6 0-1-.4-1-1v-1.4H7.3v1.4c0 .6-.4 1-1 1h-.8c-.6 0-1-.4-1-1v-1.4h-.9c-.6 0-1-.4-1-1V12c0-1.4.7-2.2 2.4-2.5ZM7.2 9.3h9.6l-.9-2.1H8.1l-.9 2.1ZM6.6 11.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2ZM17.4 11.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
          />
        ) : name === "document" ? (
          <path
            fillRule="evenodd"
            d="M8 3h5.2c.4 0 .8.2 1.1.4l3.3 3.3c.3.3.4.7.4 1.1V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM12 9.6a.8.8 0 0 0-.8.8v3.5a.8.8 0 0 0 1.6 0v-3.5a.8.8 0 0 0-.8-.8ZM12 15.6a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"
          />
        ) : (
          <>
            <path
              fillRule="evenodd"
              d="M7.5 5h9A3.5 3.5 0 0 1 20 8.5v8a3.5 3.5 0 0 1-3.5 3.5h-9A3.5 3.5 0 0 1 4 16.5v-8A3.5 3.5 0 0 1 7.5 5Z"
            />
            <circle cx="8.5" cy="13.25" r=".95" />
            <circle cx="12" cy="13.25" r=".95" />
            <circle cx="15.5" cy="13.25" r=".95" />
            <circle cx="8.5" cy="16.75" r=".95" />
            <circle cx="12" cy="16.75" r=".95" />
            <rect x="8" y="3" width="2" height="4" rx="1" />
            <rect x="14" y="3" width="2" height="4" rx="1" />
          </>
        )}
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------
   Pastille delta : le primitif `Delta` colore un delta favorable en
   vert — ici le vert est réservé aux pastilles « disponibles ».
   Donc : rouge si négatif, NEUTRE sinon (positif ou nul).
   ------------------------------------------------------------------ */
function KpiDeltaPill({ value, unit }: { value: number; unit?: "pct" | "pp" }) {
  const negative = value < 0;
  const arrow = value > 0 ? "↗" : value < 0 ? "↘" : "±";
  const text = `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Math.abs(value))}${unit === "pp" ? " pt" : " %"}`;
  return (
    <span
      dir="ltr"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-[6px] px-1.5 py-px text-[12.5px] font-medium tabular-nums",
        negative ? "bg-ck-danger-soft text-ck-danger" : "bg-ck-sunken text-ck-muted",
      )}
    >
      <span aria-hidden="true">{arrow}</span>
      {text}
    </span>
  );
}

/** Flèche « ouvrir » (14 px, `--ck-subtle`) : apparaît au survol /
    focus de la carte ; miroir en RTL (`rtl:scale-x-[-1]`). */
function KpiOpenArrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      className="pointer-events-none absolute end-4 top-4 size-3.5 text-ck-subtle opacity-0 transition-opacity duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] group-hover:opacity-100 group-focus-visible:opacity-100 rtl:scale-x-[-1]"
    >
      <path d="M7 17 17 7M9 7h8v8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function KpiCard({
  kpi,
  lang,
  loading,
  index = 0,
  onNavigate,
}: {
  kpi: KpiData;
  lang: Locale;
  loading?: boolean;
  /** Position 0–4 dans la bande (conservée pour compatibilité). */
  index?: number;
  onNavigate?: (tab: string) => void;
}) {
  const isHero = kpi.id === "revenue";
  void index;

  if (loading) {
    // Squelette calé sur la carte chargée : mêmes classes de
    // conteneur, mêmes lignes, mêmes hauteurs mesurées (bureau /
    // mobile) — valeur 36 px bureau (28 px mobile, 32 px héros),
    // ligne delta 22 px (28 px mobile), sparkline 36 px + pt-1,
    // barre de progression 4 px, rangée de pastilles 8 px bureau
    // (20 px mobile : 14 pastilles sur 2 rangées), lignes de
    // contexte 20 px, ligne rouge 20 px (40 px mobile : 2 lignes).
    // Chaque ligne chargée a son double : une ligne absente du
    // squelette = un décalage de mise en page au chargement.
    return (
      <div
        aria-hidden="true"
        className={cn(
          "flex min-w-0 flex-col gap-2",
          "min-h-[112px] rounded-[14px] border border-ck-line bg-ck-surface p-4 md:min-h-0 md:rounded-none md:border-0 md:bg-transparent md:p-[22px_24px]",
          isHero && "col-span-2 md:col-span-1",
        )}
      >
        <div className="flex items-center gap-2.5">
          <Skeleton className="size-6 shrink-0 rounded-[7px] md:size-7" />
          <Skeleton className="h-3 w-24" />
        </div>
        {/* Valeur : 36 px bureau (28 px mobile, 32 px héros) —
            la ligne avec unité (MAD, %) mesure 29 px sur mobile
            (alignement de la base de l'unité 14 px), 28 px sans
            unité ; 1 px d'écart = 1 px de décalage au chargement. */}
        <Skeleton className={cn("w-32", isHero ? "h-8 md:h-9" : kpi.format === "count" ? "h-7 md:h-9" : "h-[29px] md:h-9")} />
        {isHero ? (
          <>
            <Skeleton className="h-7 w-36 md:h-[22px]" />
            <span className="mt-auto block pt-1">
              <Skeleton className="h-9 w-full" />
            </span>
          </>
        ) : kpi.id === "occupancy" ? (
          <>
            <Skeleton className="h-1 w-full" />
            <Skeleton className="h-5 w-28" />
          </>
        ) : kpi.id === "available" ? (
          <>
            <Skeleton className="h-5 w-full md:h-2" />
            <Skeleton className="h-5 w-28" />
          </>
        ) : kpi.id === "unpaid" ? (
          <>
            <Skeleton className="h-10 w-32 md:h-5" />
            <Skeleton className="h-5 w-24" />
          </>
        ) : (
          <Skeleton className="h-5 w-24" />
        )}
      </div>
    );
  }

  const label = tr(kpi.label, lang);
  const shortLabel = isHero
    ? label
    : (kpi.shortLabel?.[lang] ?? (lang === "fr" ? KPI_SHORT_FR[kpi.id as Exclude<KpiData["id"], "revenue">] : label));
  const foot = kpi.foot ? tr(kpi.foot, lang) : null;
  const isMoney = kpi.format === "mad";
  const compact = isMoney ? compactMAD(kpi.value) : null;
  /* Valeur : nombre tabulaire LTR + unité 14 px / 500 `--ck-subtle`.
     L'argent est compacté (≥ 1 M → « 1,2 M MAD »), montant complet
     en `title`. La valeur reste encre : le rouge est réservé aux
     lignes d'exception, jamais au chiffre. */
  const valueNumber = compact
    ? compact.value.split("\u00A0MAD")[0]
    : kpi.format === "pct"
      ? formatCount(kpi.value)
      : formatCount(kpi.value);
  const valueUnit = compact ? "MAD" : kpi.format === "pct" ? "%" : null;
  const valueTitle = compact ? compact.full : undefined;
  /* Delta : masqué s'il n'y a pas de période précédente (`prevTotal`
     nul ou 0 quand Worker A le fournit ; sinon présence du delta). */
  const hasPrev = kpi.prevTotal === undefined ? typeof kpi.delta === "number" : typeof kpi.prevTotal === "number" && kpi.prevTotal > 0;
  const hasDelta = hasPrev && typeof kpi.delta === "number";
  const compare = kpi.compareLabel ? tr(kpi.compareLabel, lang) : null;

  return (
    <button
      type="button"
      onClick={() => onNavigate?.(KPI_TARGET[kpi.id])}
      className={cn(
        "ck-kpi-card group relative flex min-w-0 flex-col gap-2 text-start transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover",
        "min-h-[112px] rounded-[14px] border border-ck-line bg-ck-surface p-4 md:min-h-0 md:rounded-none md:border-0 md:bg-transparent md:p-[22px_24px]",
        isHero && "col-span-2 md:col-span-1",
      )}
    >
      <KpiOpenArrow />

      {/* Ligne 1 : tuile + libellé (court sur mobile, complet dès md).
          Le libellé s'enroule, jamais rogné. L'icône info de
          l'occupation porte le texte `foot` en infobulle Radix.
          Mobile : pas de réserve `pe-8` — la flèche (absolute,
          14 px à 16 px du bord) ne recouvre pas le libellé court
          (« Occupation », 72 px) ; la réserve reste dès `md`. */}
      <span className="flex min-w-0 items-center gap-2.5 pe-8 max-md:pe-0">
        <KpiIconTile name={KPI_ICON_FOR_KPI[kpi.id]} pct={kpi.id === "occupancy" ? kpi.value : undefined} />
        <span
          className="min-w-0 flex-1 text-[13px] font-medium leading-5"
          style={{ color: "var(--ck-label, var(--ck-muted))" }}
        >
          <span className="md:hidden">{shortLabel}</span>
          <span className="max-md:hidden">{label}</span>
        </span>
        {kpi.id === "occupancy" && foot ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="flex size-3.5 shrink-0 cursor-default items-center justify-center rounded-full bg-ck-icon-info text-[10px] font-bold leading-none text-ck-inverse"
                aria-hidden="true"
              >
                i
              </span>
            </TooltipTrigger>
            <TooltipContent>{foot}</TooltipContent>
          </Tooltip>
        ) : null}
      </span>
      {kpi.id === "occupancy" && foot ? <span className="sr-only">{foot}</span> : null}

      {/* Valeur : 32 px / 600, -0.02 em, tabulaire, LTR (règle
          `.ck-kpi-band .ck-kpi-value`, tokens.css). Mobile :
          28 px héros, 24 px autres. */}
      <span
        className={cn(
          "ck-kpi-value flex items-baseline gap-1.5 tabular-nums",
          isHero && "ck-kpi-value--hero",
          "text-ck-ink",
        )}
        title={valueTitle}
      >
        <span dir="ltr">{valueNumber}</span>
        {valueUnit ? <span className="text-[14px] font-medium leading-5 text-ck-subtle">{valueUnit}</span> : null}
      </span>

      {/* Corps par identifiant — chaque ligne disparaît si son champ
          API est absent (jamais de valeur inventée). */}
      {kpi.id === "revenue" ? (
        <>
          {hasDelta || compare ? (
            <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-[13px] leading-5 text-ck-subtle">
              {hasDelta ? <KpiDeltaPill value={kpi.delta ?? 0} unit={kpi.deltaUnit} /> : null}
              {compare ? <span>{compare}</span> : null}
            </span>
          ) : null}
          {kpi.spark && kpi.spark.length > 1 ? (
            <span className="mt-auto block pt-1">
              <Sparkline
                points={kpi.spark}
                tone="brand"
                width={220}
                height={36}
                className="h-9 w-full"
                ariaLabel={lang === "fr" ? "Tendance des revenus du mois" : "اتجاه إيرادات الشهر"}
              />
            </span>
          ) : null}
        </>
      ) : kpi.id === "occupancy" ? (
        <>
          <span
            className="block h-1 overflow-hidden rounded-full"
            style={{ background: "var(--ck-line-soft, var(--ck-line))" }}
            role="progressbar"
            aria-valuenow={Math.round(kpi.value)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={lang === "fr" ? `Occupation ${Math.round(kpi.value)} %` : `الإشغال ${Math.round(kpi.value)}٪`}
          >
            <span className="block h-full rounded-full bg-ck-ink" style={{ width: `${Math.min(100, Math.max(0, kpi.value))}%` }} />
          </span>
          {typeof kpi.occupiedCount === "number" && typeof kpi.totalVehicles === "number" ? (
            <span className="block text-[13px] leading-5 text-ck-subtle">
              {lang === "fr" ? (
                <>
                  <span dir="ltr" className="ck-num">{formatCount(kpi.occupiedCount)}</span> sur{" "}
                  <span dir="ltr" className="ck-num">{formatCount(kpi.totalVehicles)}</span> véhicules
                </>
              ) : (
                <>
                  <span dir="ltr" className="ck-num">{formatCount(kpi.occupiedCount)}</span> من أصل{" "}
                  <span dir="ltr" className="ck-num">{formatCount(kpi.totalVehicles)}</span> مركبة
                </>
              )}
            </span>
          ) : null}
        </>
      ) : kpi.id === "available" ? (
        <>
          {typeof kpi.totalActive === "number" ? (
            <>
              <span
                className="flex flex-wrap items-center gap-1"
                role="img"
                aria-label={
                  lang === "fr"
                    ? `${formatCount(kpi.value)} sur ${formatCount(kpi.totalActive)} véhicules disponibles`
                    : `${formatCount(kpi.value)} من أصل ${formatCount(kpi.totalActive)} مركبة متوفرة`
                }
              >
                {Array.from({ length: kpi.totalActive }).map((_, dot) => (
                  <span
                    key={dot}
                    aria-hidden="true"
                    className={cn("size-2 rounded-full", dot < kpi.value ? "bg-ck-success" : "bg-ck-line")}
                  />
                ))}
              </span>
              <span className="block text-[13px] leading-5 text-ck-subtle">
                {lang === "fr" ? (
                  <>
                    sur <span dir="ltr" className="ck-num">{formatCount(kpi.totalActive)}</span> véhicules actifs
                  </>
                ) : (
                  <>
                    من أصل <span dir="ltr" className="ck-num">{formatCount(kpi.totalActive)}</span> مركبة نشطة
                  </>
                )}
              </span>
            </>
          ) : null}
        </>
      ) : kpi.id === "unpaid" ? (
        <>
          {typeof kpi.unpaidCount === "number" ? (
            <span className="flex items-center gap-1.5 text-[13px] font-medium leading-5 text-ck-danger">
              <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-ck-danger" />
              {lang === "fr" ? (
                <>
                  <span dir="ltr" className="ck-num">{formatCount(kpi.unpaidCount)}</span>{" "}
                  {kpi.unpaidCount > 1 ? "factures en retard" : "facture en retard"}
                </>
              ) : (
                <>
                  <span dir="ltr" className="ck-num">{formatCount(kpi.unpaidCount)}</span> فواتير متأخرة
                </>
              )}
            </span>
          ) : null}
          {typeof kpi.oldestUnpaidDays === "number" ? (
            <span className="block text-[13px] leading-5 text-ck-subtle">
              {lang === "fr" ? (
                <>
                  Plus ancienne : <span dir="ltr" className="ck-num">{formatCount(kpi.oldestUnpaidDays)}</span> j
                </>
              ) : (
                <>
                  أقدم غير مؤدى: <span dir="ltr" className="ck-num">{formatCount(kpi.oldestUnpaidDays)}</span> يومًا
                </>
              )}
            </span>
          ) : null}
        </>
      ) : (
        /* active */
        typeof kpi.overdueCount === "number" && kpi.overdueCount > 0 ? (
          <span className="block text-[13px] leading-5 text-ck-subtle">
            {lang === "fr" ? (
              <>
                dont{" "}
                <span className="font-medium text-ck-danger">
                  <span dir="ltr" className="ck-num">{formatCount(kpi.overdueCount)}</span> en retard
                </span>
              </>
            ) : (
              <>
                منها{" "}
                <span className="font-medium text-ck-danger">
                  <span dir="ltr" className="ck-num">{formatCount(kpi.overdueCount)}</span> متأخرة
                </span>
              </>
            )}
          </span>
        ) : null
      )}
    </button>
  );
}

/* ------------------------------------------------------------------
   BANDE KPI — possède la bande, les filets, les paliers mobiles, le
   squelette et le filet de reprise silencieuse (`aria-busy` est porté
   par l'appelant, voir `cockpit-dashboard.tsx`). Remplace la grille
   de `cockpit-dashboard.tsx` et la logique `KPI_DIVIDER`.
   ------------------------------------------------------------------ */
export function KpiBand({
  kpis,
  lang,
  loading,
  refreshing,
  onNavigate,
}: {
  kpis: KpiData[];
  lang: Locale;
  loading?: boolean;
  refreshing?: boolean;
  onNavigate: (tab: string) => void;
}) {
  const ordered = loading
    ? KPI_ORDER.map(
        (id): KpiData => ({
          id,
          label: { fr: "", ar: "" },
          value: 0,
          /* Même `format` que la vraie carte : la hauteur de la
             ligne valeur en dépend (29 px avec unité sur mobile). */
          format: id === "revenue" || id === "unpaid" ? "mad" : id === "occupancy" ? "pct" : "count",
        }),
      )
    : KPI_ORDER.map((id) => kpis.find((kpi) => kpi.id === id)).filter(
        (kpi): kpi is KpiData => Boolean(kpi),
      );
  return (
    <div className="ck-kpi-band relative overflow-hidden rounded-[14px] border border-ck-line bg-ck-surface shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_-12px_rgba(16,24,40,.08)] max-md:border-0 max-md:bg-transparent max-md:shadow-none">
      {/* Reprise silencieuse (PR #628, préservée) : filet pulsé 2 px
          en tête de bande, posé en absolu → aucun décalage de mise
          en page, la donnée reste affichée. */}
      {refreshing ? <div className="ck-skel absolute inset-x-0 top-0 z-10 h-0.5" aria-hidden="true" /> : null}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-[1.5fr_1px_1fr_1px_1fr_1px_1fr_1px_1fr] md:gap-0">
        {ordered.flatMap((kpi, index) => [
          <KpiCard key={kpi.id} kpi={kpi} lang={lang} loading={loading} index={index} onNavigate={onNavigate} />,
          index < ordered.length - 1 ? (
            <div
              key={`sep-${kpi.id}`}
              aria-hidden="true"
              className="my-[18px] hidden w-px md:block"
              style={{ background: "var(--ck-line-soft, var(--ck-line))" }}
            />
          ) : null,
        ])}
      </div>
    </div>
  );
}

/* ==================================================================
   2. ACTION ITEM — une ligne = un problème = une action
   ------------------------------------------------------------------
   Mobile (< 768 px) : layout d'origine inchangé (colonne flexible,
   montant masqué, tuile Lucide 28 px, bouton `outline`).
   Bureau (≥ `md`) : grille fixe 5 colonnes
   `[36px minmax(0,1fr) auto auto 158px]`, hauteur ≈ 64 px
   (`md:min-h-16`) — tuile Phosphor 36 px, titre + plaque,
   pastille d'ancienneté (`formatActionAge`), montant, bouton
   d'action 158 × 38 px. Les conteneurs de droite passent en
   `md:contents` pour que pastille, montant et bouton deviennent
   des cellules directes de la grille. Le bouton est TOUJOURS
   visible (jamais au survol seul : un comptoir travaille au
   clavier et au doigt). Propriétés logiques partout (RTL arabe).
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
/* ------------------------------------------------------------------
   Glyphe Phosphor par kind (bloc « À traiter » uniquement, ≥ md ;
   `weight="fill"`, 20 px, blanc sur tuile iOS unie — décoratif).
   Choix pour les kinds sans glyphe imposé par la mission :
   `unpaid` → Receipt (facture), `infraction` → Siren (police),
   `claim` → FileText (dossier). Famille de tuile : Retards
   (`late_return` + `unpaid`) → rouge iOS ; tous les autres →
   orange iOS. Les glyphes blancs sur ces tuiles sont des remplis
   décoratifs, pas du texte (blanc sur #FF9500 = 2,20:1 — ordonné
   par la mission, non « corrigé »).
   ------------------------------------------------------------------ */
const ACTION_PHOSPHOR_ICON: Record<ActionKind, Icon> = {
  late_return: Car,
  unpaid: Receipt,
  maintenance: Wrench,
  infraction: Siren,
  document: ShieldCheck,
  claim: FileText,
};

/** Formateur UNIQUE de la pastille d'ancienneté (remplace le rendu
    verbatim d'`AgePill`) : prend la VALEUR ABSOLUE — aucun nombre
    négatif, aucun signe n'est jamais rendu (le bug de signe API
    reste hors périmètre : il est masqué ici, pas corrigé). Le
    libellé dépend du SENS porté par `kind` :
    · `late_return` / `unpaid` : retard avéré (« Retard N j »),
      ton danger ;
    · `maintenance` : dépassement (« Dépassée N j »), ton danger ;
    · `document` : compte à rebours sur `inDays` (« Dans N j » /
      « Aujourd'hui »), ton warning ; sans `inDays` (données démo),
      repli neutre « N j » sur l'âge absolu ;
    · `infraction` / `claim` : âge neutre du dossier (« N j »),
      ton de sévérité existant (`fallbackTone`).
    Retourne `null` quand aucun âge n'est disponible (pastille
    absente — `AgePill` rend alors une cellule vide dès `md`). */
function formatActionAge(
  item: ActionItemData,
  lang: Locale,
  fallbackTone: Tone,
): { tone: Tone; label: string } | null {
  /* `inDays` (Worker 1) : jours avant échéance documentaire. */
  const inDays = item.inDays;
  const age = item.ageDays ? Math.abs(item.ageDays) : undefined;
  switch (item.kind) {
    case "late_return":
    case "unpaid":
      if (age === undefined) return null;
      return {
        tone: "danger",
        label: lang === "fr" ? `Retard ${age} j` : `متأخر ${age} يومًا`,
      };
    case "maintenance":
      if (age === undefined) return null;
      return {
        tone: "danger",
        label: lang === "fr" ? `Dépassée ${age} j` : `متجاوزة ${age} يومًا`,
      };
    case "document": {
      if (inDays !== undefined && inDays >= 0) {
        return {
          tone: "warning",
          label:
            inDays === 0
              ? lang === "fr"
                ? "Aujourd'hui"
                : "اليوم"
              : lang === "fr"
                ? `Dans ${inDays} j`
                : `خلال ${inDays} يومًا`,
        };
      }
      const n = inDays !== undefined ? Math.abs(inDays) : age;
      if (n === undefined) return null;
      return { tone: fallbackTone, label: `${n} j` };
    }
    case "infraction":
    case "claim":
    default:
      if (age === undefined) return null;
      return { tone: fallbackTone, label: `${age} j` };
  }
}

function AgePill({ item, lang, tone }: { item: ActionItemData; lang: Locale; tone: Tone }) {
  const formatted = formatActionAge(item, lang, tone);
  if (!formatted) {
    /* Aucun âge à afficher : cellule vide dès `md` pour garder les
       5 colonnes alignées ; `hidden` sous `md` = rien ne change. */
    return <span aria-hidden="true" className="hidden md:block" />;
  }
  /* Pastille neutre « N j » (infraction / sinistre, repli document) :
     libellé latin — `dir="ltr"` évite qu'il se lise « j N » en RTL
     (l'ancien code portait déjà ce `dir="ltr"` sur la pastille). */
  const neutral = /^\d+ j$/.test(formatted.label);
  return (
    <span
      className={
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-ck-sm px-1.5 py-0.5 text-ck-meta font-semibold tabular-nums " +
        toneSoft(formatted.tone)
      }
    >
      {neutral ? <span dir="ltr">{formatted.label}</span> : formatted.label}
    </span>
  );
}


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
  /* Titre garanti par la route (contrat Worker 1) : segments joints
     par « · », PREMIER segment = identifiant principal (véhicule
     ou référence), DERNIER segment = plaque — sauf `unpaid`
     (« n° facture · client », sans plaque). Le titre complet reste
     en `title` (infobulle) : les segments médians rognés ne sont
     pas perdus. */
  const fullTitle = localized(item.title, lang);
  const segments = fullTitle
    .split("·")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const primary = segments[0] ?? fullTitle;
  const plate = item.kind === "unpaid" || segments.length < 2 ? null : segments[segments.length - 1];
  const hasAmount = typeof item.amount === "number" && item.amount > 0;
  const PhosphorGlyph = ACTION_PHOSPHOR_ICON[item.kind];
  const tileRed = item.kind === "late_return" || item.kind === "unpaid";
  const isBrandAction = item.kind === "late_return";

  return (
    <li
      className={cn(
        "group relative flex items-center gap-3 py-2 ps-4 pe-3 transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover",
        "md:grid md:min-h-16 md:grid-cols-[36px_minmax(0,1fr)_auto_auto_158px]",
        !last && "border-b border-ck-line/70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-2 start-0 w-[3px] rounded-full",
          tone === "danger" ? "bg-ck-danger" : tone === "warning" ? "bg-ck-warning" : "bg-transparent",
        )}
      />

      {/* Tuile mobile d'origine (Lucide, ton de sévérité) — masquée
          dès `md`, où la tuile Phosphor ci-dessous prend le relais. */}
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-ck-sm md:hidden",
          tone === "danger" && "bg-ck-danger-soft text-ck-danger",
          tone === "warning" && "bg-ck-warning-soft text-ck-warning",
          tone === "neutral" && "bg-ck-sunken text-ck-subtle",
        )}
        aria-hidden="true"
      >
        <AppIcon name={ACTION_ICON[item.kind]} size="sm" />
      </span>

      {/* Tuile bureau : 36 × 36, coins 9 px, fond UNI (ni dégradé
          ni ombre), glyphe blanc 20 px, couleur par famille. */}
      <span
        aria-hidden="true"
        className={cn(
          "hidden size-9 shrink-0 items-center justify-center rounded-[9px] text-white md:flex",
          tileRed ? "bg-ios-red" : "bg-ios-orange",
        )}
      >
        <PhosphorGlyph size={20} weight="fill" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen?.(item)}
          className="block w-full rounded-ck-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!onOpen}
        >
          {/* Titre mobile d'origine (14 px, chaîne complète rognée)
              — masqué dès `md`. */}
          <span className="block truncate text-ck-body font-semibold text-ck-ink md:hidden" title={fullTitle}>
            {fullTitle}
          </span>
          {/* Titre bureau : identifiant principal 15 px / 600 encre
              + plaque monospace ; segments médians rognés, texte
              complet en infobulle (`title`). */}
          <span className="hidden min-w-0 md:flex md:items-center md:gap-2" title={fullTitle}>
            <span className="min-w-0 truncate text-[15px] font-semibold leading-6 text-ck-ink">{primary}</span>
            {plate ? (
              <span
                dir="ltr"
                className="shrink-0 rounded-[6px] bg-ck-plate-bg px-1.5 py-0.5 font-mono text-[12px] leading-4 text-ck-plate-text"
              >
                {plate}
              </span>
            ) : null}
          </span>
          <span
            className={
              "mt-0 block truncate text-ck-sm " +
              (isDocSoon ? "text-ck-warning" : "text-ck-muted")
            }
            title={localized(item.detail, lang)}
          >
            {localized(item.detail, lang)}
          </span>
        </button>
      </div>

      {/* Zone « quand / combien / action » : colonne mobile d'origine
          sous `md` ; `md:contents` fait de la pastille, du montant
          et du bouton des cellules directes de la grille bureau. */}
      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2 md:contents">
        <div className="flex flex-col items-end gap-0.5 md:contents">
          <AgePill item={item} lang={lang} tone={tone} />
          {hasAmount ? (
            <div className="hidden text-end tabular-nums sm:block md:flex md:flex-col md:items-end">
              <span className="leading-4" dir="ltr">
                <Amount value={formatMAD(item.amount)} size="sm" className="font-bold" />
              </span>
              <span className="hidden text-[11px] leading-4 text-ck-muted md:block">
                {lang === "fr" ? "Montant dû" : "المبلغ المستحق"}
              </span>
            </div>
          ) : (
            /* Sans montant (maintenance, document) : « — » dès `md`
               uniquement — rien ne change sous `md`. */
            <div className="hidden text-end tabular-nums md:flex md:flex-col md:items-end">
              <span className="text-[13px] leading-5 text-ck-muted">—</span>
            </div>
          )}
        </div>
        {/* Bouton mobile d'origine — masqué dès `md`. */}
        <Button variant="outline" size="sm" onClick={() => onAction(item)} className="md:hidden">
          {tr(item.actionLabel, lang)}
        </Button>
        {/* Bouton bureau : 158 × 38 px, coins 10 px, 14 px / 500,
            sans retour à la ligne. `late_return` = brand bordeaux ;
            autres kinds = info doux. Survol = une teinte plus
            sombre (brand-700 / info-100 #D1E9FF) ; actif = scale
            0,98 (+ press brand-800) ; focus = anneau brand 2 px,
            offset 2 px. Jamais de bouton blanc à filet gris. */}
        <button
          type="button"
          onClick={() => onAction(item)}
          className={cn(
            "hidden w-[158px] shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border text-[14px] font-medium leading-5 transition-[background-color,border-color,color,transform] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ck-focus-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ck-surface active:scale-[0.98] md:inline-flex md:h-[38px]",
            isBrandAction
              ? "border-ck-brand bg-ck-brand text-white hover:bg-ck-brand-hover active:bg-ck-brand-press"
              : "border-ck-info-line bg-ck-info-soft text-ck-info hover:bg-[var(--ck-info-100)]",
          )}
        >
          {tr(item.actionLabel, lang)}
        </button>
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
        "group relative grid items-center gap-x-3 gap-y-1 border-b border-ck-line/70 px-3 py-2 last:border-b-0",
        "grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[56px_minmax(0,1.35fr)_minmax(0,1fr)_auto_auto]",
        "transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover",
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
          <span className="ck-num text-ck-sm font-semibold text-ck-danger" dir="ltr">
            {row.lateLabel}
          </span>
        ) : today ? (
          <span className="text-ck-sm text-ck-muted">{lang === "fr" ? "auj." : "اليوم"}</span>
        ) : (
          <span className="text-ck-sm text-ck-muted">{lang === "fr" ? "demain" : "غدًا"}</span>
        )}
      </div>

      {/* Véhicule + plaque */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0">
          {/* Étape 7 — `title` sur le véhicule (rogné dès 1920 : la
              colonne ne fait que 168 px) et sur le client mobile
              (seule occurrence du nom sous `sm:`, rognée à 360). */}
          <span className="block truncate text-ck-sm font-semibold text-ck-ink" title={row.vehicle}>{row.vehicle}</span>
          <span className="mt-0.5 flex items-center gap-1.5">
            <PlateBadge plate={row.plate} compact />
            <span className="truncate text-ck-sm text-ck-muted sm:hidden" title={display}>{display}</span>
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
              className="shrink-0 rounded-ck-xs bg-ck-danger-soft px-1 py-0.5 text-ck-meta font-semibold text-ck-danger"
              title={lang === "fr" ? "Client en liste noire" : "عميل في القائمة السوداء"}
            >
              {lang === "fr" ? "LN" : "ق.س"}
            </span>
          ) : null}
        </span>
        <span className="block text-ck-sm text-ck-muted tabular-nums" dir="ltr">
          {row.phone}
        </span>
      </div>

      {/* Statut + solde */}
      <div className="flex flex-col items-end gap-0.5 sm:items-start">
        <StatusBadge tone={row.status.tone} size="sm">
          {tr(row.status.label, lang)}
        </StatusBadge>
        {row.balance ? (
          <span className="text-ck-sm text-ck-muted">
            {lang === "fr" ? "Reste " : "الباقي "}
            <Amount
              value={formatMAD(row.balance)}
              size="sm"
              dir="ltr"
              className="text-ck-sm text-ck-muted"
            />
          </span>
        ) : null}
      </div>

      {/* Actions rapides — visibles au survol, TOUJOURS au focus clavier.
          `sm:focus-within:opacity-100` (et non `sm:group-focus-within:…`) :
          le conteneur porte lui-même le focus (ses boutons sont dedans),
          donc `:focus-within` direct a une spécificité (0,2,0) qui gagne
          sur `sm:opacity-0` quel que soit l'ordre d'émission Tailwind.
          (La variante `group-…` résolvait aussi, par ordre de source
          uniquement — vérifié par sonde après transition : 1 — mais
          elle ne tenait qu'à l'ordre ; la forme directe est robuste.) */}
      <div className="col-span-3 flex items-center justify-end gap-1 sm:col-span-1 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
        {onCall ? (
          /* Étape 4 — Tooltip Radix sur le bouton icône « Appeler » :
             `asChild` obligatoire (le Trigger rend un <button> par
             défaut — sans lui, bouton dans bouton). Le `title` natif
             est retiré : même libellé, pas de double infobulle.
             Le primitif `Tooltip` monte son propre `TooltipProvider`
             (tooltip.tsx) : aucun Provider global, coque non touchée.
             Radix ouvre le tooltip au survol ET au focus clavier.
             `hover:bg-ck-hover` + anneau focus du primitif `Button`. */
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onCall(row)}
                aria-label={`${lang === "fr" ? "Appeler" : "اتصال"} ${display}`}
                className="flex size-10 items-center justify-center rounded-ck-sm text-ck-muted hover:bg-ck-hover hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card max-sm:size-11"
              >
                <AppIcon name="phone" size="sm" />
              </button>
            </TooltipTrigger>
            <TooltipContent>{lang === "fr" ? "Appeler" : "اتصال"}</TooltipContent>
          </Tooltip>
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
          <span className="text-ck-sm font-medium text-ck-muted">
            {lang === "fr"
              ? `${plural(total, "véhicule actif", "véhicules actifs")} · ${plural(available, "libre")} aujourd’hui`
              : `${formatCount(total)} مركبة نشطة · ${formatCount(available)} متوفرة اليوم`}
          </span>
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
                      className="size-2.5 shrink-0 rounded-ck-xs"
                      style={barStyle(slice.id)}
                      aria-hidden="true"
                    />
                    {tr(slice.label, lang)}
                  </span>
                }
                value={
                  <span dir="ltr" className="inline-flex items-baseline">
                    <span className="ck-num text-ck-ink">{formatCount(slice.count)}</span>
                    <span className="ck-num ms-1 text-ck-meta font-normal text-ck-muted">
                      {Math.round((slice.count / Math.max(total, 1)) * 100)} %
                    </span>
                  </span>
                }
              />
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex items-start gap-1.5 border-t border-ck-line pt-2.5 text-ck-sm leading-[17px] text-ck-muted">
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
          <li key={tier} className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
            <span
              className="size-2.5 shrink-0 rounded-ck-xs"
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
  rented: "border-transparent bg-info-solid text-on-info",
  reserved: "border-transparent bg-reserved-solid text-on-reserved",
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-ck-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="ck-planning-title" className="ck-h2">
            {lang === "fr" ? "Planning de la flotte · 7 jours" : "تخطيط الأسطول · 7 أيام"}
          </h2>
          <p className="mt-0.5 text-ck-sm font-medium text-ck-muted">
            {lang === "fr"
              ? "Locations, réservations et atelier · le ruban va toujours de gauche à droite"
              : "الكراءات والحجوزات والورشة · الشريط دائمًا من اليسار إلى اليمين"}
          </p>
        </div>
        {/* Légende en en-tête (motif chart-card dashboard-1, direction § 2.5) :
            pastilles + libellés en ligne, à droite du titre, avec le lien
            d'ouverture. La ligne de légende sous le ruban est supprimée. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {(["rented", "reserved", "maintenance"] as const).map((state) => (
            <span key={state} className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
              <span
                className={cn("size-2.5 shrink-0 rounded-ck-xs border", STATE_CLASS[state])}
                aria-hidden="true"
              />
              {STATE_LABEL[state][lang]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
            <span
              className="size-2.5 shrink-0 rounded-ck-xs border border-dashed border-ck-danger bg-ck-danger-soft"
              aria-hidden="true"
            />
            {lang === "fr" ? "Retour dépassé" : "إرجاع متجاوز"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
            <span className="size-2.5 shrink-0 rounded-ck-xs bg-ck-sunken" aria-hidden="true" />
            {lang === "fr" ? "Week-end" : "نهاية الأسبوع"}
          </span>
          {full && rows.length > visible.length ? (
            <span className="text-ck-sm text-ck-muted">
              · {rows.length - visible.length} {lang === "fr" ? "autres véhicules" : "مركبات أخرى"}
            </span>
          ) : null}
          {onOpen ? (
            <LinkAction onClick={onOpen}>{lang === "fr" ? "Ouvrir le calendrier" : "فتح التقويم"}</LinkAction>
          ) : null}
        </div>
      </div>

      <div className="ck-timeline overflow-x-auto ck-scroll" dir="ltr">
        <div className="min-w-180 px-4 pb-1 pt-2">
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
                      "text-ck-meta",
                      day.today ? "font-semibold text-ck-ink" : "text-ck-muted",
                    )}
                  >
                    {day.short[lang].split(" ")[0]}
                  </span>
                  <span
                    className={cn(
                      "ck-num flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-ck-sm",
                      day.today
                        ? "bg-ck-ink font-semibold text-ck-inverse"
                        : day.off
                          ? "text-ck-muted"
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
                className="group grid grid-cols-[168px_minmax(0,1fr)] items-center rounded-ck-xs transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover"
              >
                <div className="flex min-w-0 items-center gap-2 pe-3" title={`${row.vehicle} · ${row.client}`}>
                  <span className="truncate text-ck-meta font-medium text-ck-ink">{row.vehicle}</span>
                  <PlateBadge plate={row.plate} compact className="shrink-0" />
                </div>
                <div
                  className="relative grid h-8 items-center"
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
                    <span className="truncate text-ck-meta font-medium leading-none">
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
        {/* Étape 2 — une seule ligne méta desktop : date + statut
            (« … · Casablanca — 2 dossiers critiques »). Le segment
            statut garde sa couleur de ton. Mobile inchangé : la méta
            reste en colonne (date puis statut). Concaténation de
            chaîne, pas `cn()` : tailwind-merge supprimerait
            `text-ck-sm` face au `text-*` de `toneText()` (piège
            documenté étape 1) — au passage le statut retrouve sa
            taille 13 px voulue au lieu d'hériter 14 px. */}
        <div className="flex min-w-0 flex-col gap-1 lg:flex-row lg:items-center lg:gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-ck-subtle" aria-hidden="true" />
            <p className="truncate text-ck-sm font-medium text-ck-muted">{date}</p>
          </div>
          <span aria-hidden="true" className="hidden text-ck-sm text-ck-muted lg:inline">
            —
          </span>
          <p className={"min-w-0 truncate text-ck-sm font-medium " + toneText(statusTone)}>
            {status}
          </p>
        </div>
        <h1 className="ck-h1 mt-1.5 truncate lg:mt-1">{greeting}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button variant="outline" size="sm" onClick={onOpenSearch} className="lg:hidden">
          <AppIcon name="search" size="sm" />
          {searchLabel}
        </Button>
        {/* `text-[13px]` (et non `text-ck-sm`) : `cn()` = tailwind-merge
            classe `text-ck-sm` — inconnu de son échelle — comme une
            COULEUR de texte et il écrasait `text-on-brand` de la
            variante (le CTA héritait alors `text-ck-text`, illisible
            sur bordeaux ; défaut pré-existant, idem avec `text-white`).
            La valeur arbitraire est classée taille de police : la
            couleur de la variante survit. Ne jamais passer `text-ck-*`
            en className d'un `Button`. */}
        <Button variant="brand" onClick={onNewReservation} className="px-4 text-[13px]">
          <AppIcon name="add" size="sm" />
          {ctaLabel}
        </Button>
      </div>
    </div>
  );
}

/* ==================================================================
   7. NOTICE — information non actionnable. Maximum 2, jamais plus.
   ================================================================== */
export function Notice({ tone, message }: { tone: Tone; message: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
      <span className={cn("size-1 rounded-full", toneDot(tone))} aria-hidden="true" />
      <span className="truncate">{message}</span>
    </span>
  );
}
"use client";

/* ============================================================
   COMPOSANTS DU TABLEAU DE BORD
   ------------------------------------------------------------
   Chacun correspond à UN bloc de l'écran et à UNE question :
   · KpiCard     → « comment va l'activité ? »
   · ActionItem  → « que dois-je faire maintenant ? »
   · FleetSplit  → « de quoi est faite ma flotte ? »
   · PlanningGantt → « qu'est-ce qui bloque dans 3 jours ? »
   ============================================================ */

import * as React from "react";
import { Car, FileText, Receipt, ShieldCheck, Siren, Wrench, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Amount, LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/badges";
import {
  AGING_TIER_BAR,
  PlateBadge,
  Sparkline,
  StackedBar,
  agingTier,
  toneBar,
  toneDot,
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
/* ------------------------------------------------------------------
   Pastille delta « Plein Jour » : grenat plein, texte blanc (delta
   négatif), blanc-10 % sinon (positif ou nul, maquette) — la flèche
   double le sens, jamais la couleur seule. Hauteur 22 px, 12 px/600.
   ------------------------------------------------------------------ */
function KpiDeltaPill({ value, unit }: { value: number; unit?: "pct" | "pp" }) {
  const negative = value < 0;
  const arrow = value > 0 ? "↗" : value < 0 ? "↘" : "±";
  const text = `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Math.abs(value))}${unit === "pp" ? " pp" : " %"}`;
  return (
    <span
      dir="ltr"
      className={cn(
        "inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full px-2 text-[12.5px] font-semibold tabular-nums md:text-xs",
        /* Pastille positive : blanc-10 % — aucun token `--ds-*` ne
           porte ce rôle (cf. rapport phase 3 : token manquant
           `--ds-kpi-band-delta-pos-bg`). */
        negative ? "bg-ds-kpi-band-delta-bg text-ds-kpi-band-delta-text" : "bg-white/10 text-ds-kpi-band-value",
      )}
    >
      <span aria-hidden="true">{arrow}</span>
      {text}
    </span>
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
    // Squelette calé sur la carte chargée (direction « Plein Jour ») :
    // mêmes classes de conteneur, mêmes lignes, mêmes hauteurs
    // mesurées (bureau / mobile) — libellé 16 px (32 px mobile quand
    // il tient sur 2 lignes), valeur 36 px bureau (24 px mobile,
    // 48 px / 32 px héros), ligne delta 22 px (42 px quand la
    // comparaison passe à la ligne), pied 16 px (32 px mobile quand
    // il tient sur 2 lignes), sparkline 28 px + pt-1. Chaque ligne
    // chargée a son double : une ligne absente du squelette = un
    // décalage de mise en page au chargement. La hauteur de la bande
    // est celle de la carte la plus haute (occupation, delta en
    // 2 lignes) ; c'est elle qui cale l'ensemble — cf. rapport
    // phase 3, § mesures. La démo ne porte pas de spark revenus
    // (`spark: null`) : le squelette du héros n'en a pas non plus.
    // Calage mobile (mesuré, cf. rapport phase 3) : la ligne valeur
    // fait 32 px (remap `--m-title` de `text-2xl` < 1024 px, pas 27),
    // le libellé 17 px (12,5 px × 1,35) / 34 px sur 2 lignes, la
    // comparaison d'occupation 2 lignes (58 px de rangée).
    const deltaSkeleton =
      kpi.id === "available" ? (
        <Skeleton className="h-4 w-28" />
      ) : (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Skeleton className="h-[22px] w-16 shrink-0" />
          <Skeleton
            className={cn(
              "h-4",
              kpi.id === "occupancy" && "max-md:h-8",
              kpi.id === "revenue" ? "w-36" : kpi.id === "occupancy" ? "w-44" : kpi.id === "unpaid" ? "w-24" : "w-20",
            )}
          />
        </span>
      );
    return (
      <div
        aria-hidden="true"
        className={cn(
          "flex min-w-0 flex-col gap-[6px]",
          "min-h-[112px] px-[20px] pb-4 pt-5 md:min-h-0 md:px-4 2xl:px-5",
          isHero && "col-span-2 md:col-span-1",
        )}
      >
        <Skeleton className={cn("h-4 w-28 max-md:h-[17px]", (kpi.id === "occupancy" || kpi.id === "available") && "max-md:h-[34px]")} />
        <Skeleton className={cn("w-32", isHero ? "h-[35px] md:h-12" : "h-8 md:h-9")} />
        {deltaSkeleton}
        <Skeleton
          className={cn(
            "h-4 w-32",
            (kpi.id === "available" || kpi.id === "unpaid") && "max-md:h-8",
          )}
        />
        {kpi.id === "revenue" ? null : (
          <span className="mt-auto block pt-1">
            <Skeleton className="h-7 w-full" />
          </span>
        )}
      </div>
    );
  }

  const label = tr(kpi.label, lang);
  const foot = kpi.foot ? tr(kpi.foot, lang) : null;
  const isMoney = kpi.format === "mad";
  const compact = isMoney ? compactMAD(kpi.value) : null;
  /* Valeur : nombre tabulaire LTR + unité blanc-60 % (16 px, 18 px
     héros). L'argent est compacté (≥ 1 M → « 1,2 M MAD »), montant
     complet en `title`. */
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
        "group relative flex min-w-0 flex-col gap-[6px] text-start",
        "min-h-[112px] px-[20px] pb-4 pt-5 md:min-h-0 md:px-4 2xl:px-5",
        isHero && "col-span-2 md:col-span-1",
      )}
    >
      {/* Libellé : 12 px / 600 blanc-60 %, complet à tous les paliers
          (les libellés courts mobiles disparaissent avec la maquette :
          le libellé s'enroule, jamais rogné). */}
      <span className="min-w-0 text-[12.5px] font-semibold leading-[1.35] text-ds-kpi-band-label md:text-xs">{label}</span>

      {/* Valeur : Archivo largeur régulière (pas d'Expanded — révision
          maquette), tabulaire, blanche — héros 44 px, autres 32 px
          (32 px / 24 px sur mobile). La classe `.ck-kpi-value` n'est
          plus posée : sa règle tokens.css (32 px, encre) écraserait
          les utilitaires canoniques. */}
      <span
        className={cn(
          "flex items-baseline gap-1.5 font-ds-display font-semibold tabular-nums tracking-[-0.02em] text-ds-kpi-band-value",
          isHero ? "text-[2rem] leading-[1.09] md:text-ds-hero" : "text-2xl leading-[1.125] md:text-ds-kpi",
        )}
        title={valueTitle}
      >
        {/* Chiffres toujours latins : la règle non stratifiée
            `.ck :lang(ar)` (tokens.css) impose sinon la police arabe
            sur chaque descendant — chiffres plus larges, « 186 352 MAD »
            rogné à 1440 AR. Le style en ligne (référence au token
            canonique) doit être posé sur chaque portée de texte : une
            règle directe l'emporte sur l'héritage du parent. */}
        <span dir="ltr" style={{ fontFamily: "var(--ds-font-display)" }}>{valueNumber}</span>
        {valueUnit ? (
          <span
            className={cn("font-semibold leading-5 text-ds-kpi-band-label", isHero ? "text-lg" : "text-base")}
            style={{ fontFamily: "var(--ds-font-display)" }}
          >
            {valueUnit}
          </span>
        ) : null}
      </span>

      {/* Ligne delta + comparaison (maquette) : pastille + texte de
          comparaison blanc-50 %. La ligne s'enroule : la comparaison
          passe à la ligne quand pastille + texte ne tiennent pas sur
          une seule (occupation à 1440/1920) — jamais rognée, l'ellipse
          ne sert que de filet pour une chaîne serveur plus longue.
          11 px sous `2xl`, 12 px dès `2xl`. */}
      {hasDelta || compare ? (
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {hasDelta ? <KpiDeltaPill value={kpi.delta ?? 0} unit={kpi.deltaUnit} /> : null}
          {compare ? (
            <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[11.5px] leading-4 text-ds-kpi-band-sub md:text-[11px] 2xl:text-xs max-md:whitespace-normal">
              {compare}
            </span>
          ) : null}
        </span>
      ) : null}

      {/* Pied : contexte chiffré du serveur (`foot`), blanc-50 % —
          désormais visible sur les 5 cartes (avant : seul le pied
          d'occupation existait, en infobulle « i » + sr-only). */}
      {foot ? (
        <span className="block min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[11.5px] leading-4 text-ds-kpi-band-sub md:text-[11px] 2xl:text-xs max-md:whitespace-normal">
          {foot}
        </span>
      ) : null}

      {/* Sparkline (maquette) : dessinée quand la donnée existe
          (`spark`, > 1 point) — jamais inventée. Démo : 4 sur 5
          (revenus `spark: null`) ; API live : 1 sur 5 (revenus
          seuls) — cf. rapport phase 3, § écarts. Sans point final,
          trait 2 px blanc-40 % + fondu (ton `band`). */}
      {kpi.spark && kpi.spark.length > 1 ? (
        <span className="mt-auto block pt-1">
          <Sparkline
            points={kpi.spark}
            tone="band"
            width={220}
            height={28}
            showEndDot={false}
            className="h-7 w-full"
            ariaLabel={
              isHero ? (lang === "fr" ? "Tendance des revenus du mois" : "اتجاه إيرادات الشهر") : undefined
            }
          />
        </span>
      ) : null}
    </button>
  );
}

/* ------------------------------------------------------------------
   BANDE KPI « Plein Jour » — une seule bande encre pleine
   (`--ds-kpi-band-bg`, #101828 clair / #171C25 sombre), chiffres
   blancs, filets 1 px blanc-10 % dès `md:`, empilée sous `md:`
   (héros + 2×2, encre préservée). Le squelette et le filet de
   reprise silencieuse vivent ici (`aria-busy` est porté par
   l'appelant, voir `cockpit-dashboard.tsx`). L'anneau focus
   inset −2 px vient de la règle `.ck-kpi-band` (tokens.css).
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
          /* `format` requis par le type ; la hauteur de la ligne
             valeur ne dépend plus que du héros (44/32 px bureau,
             32/24 px mobile). */
          format: id === "revenue" || id === "unpaid" ? "mad" : id === "occupancy" ? "pct" : "count",
        }),
      )
    : KPI_ORDER.map((id) => kpis.find((kpi) => kpi.id === id)).filter(
        (kpi): kpi is KpiData => Boolean(kpi),
      );
  return (
    <div className="ck-kpi-band relative overflow-hidden rounded-2xl border border-[var(--ds-kpi-band-line)] bg-ds-kpi-band-bg">
      {/* Reprise silencieuse (PR #628, préservée) : filet pulsé 2 px
          en tête de bande, posé en absolu → aucun décalage de mise
          en page, la donnée reste affichée. « Plein Jour » : le
          filet est marque (`--ds-brand`, grenat clair / vin sombre)
          — la pulsation reste le motif `.ck-skel` (coupé par
          `prefers-reduced-motion`, tokens.css § 8), seul son fond
          creusé est remplacé. */}
      {refreshing ? (
        <div
          className="ck-skel absolute inset-x-0 top-0 z-10 h-0.5"
          style={{ background: "var(--ds-brand)" }}
          aria-hidden="true"
        />
      ) : null}
      <div className="grid grid-cols-2 gap-[2px] md:grid-cols-[1.5fr_1px_1fr_1px_1fr_1px_1fr_1px_1fr] md:gap-0">
        {ordered.flatMap((kpi, index) => [
          <KpiCard key={kpi.id} kpi={kpi} lang={lang} loading={loading} index={index} onNavigate={onNavigate} />,
          index < ordered.length - 1 ? (
            <div
              key={`sep-${kpi.id}`}
              aria-hidden="true"
              className="my-[18px] hidden w-px bg-[var(--ds-kpi-band-line)] md:block"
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
   Restyle « Plein Jour » (phase 5) : tokens `--ds-*` uniquement,
   pastille pleine 22 px (maquette), tuile 36 px coins 10 px,
   filet de sévérité `--ds-danger` / `--ds-warning`, survol
   `--ds-hover` ; tuiles iOS pleines + glyphes blancs conservés
   (exception décorative ordonnée, mission « À traiter » D5).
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
/* Pastille d'ancienneté (maquette) : lavis + texte 600 du ton,
   pastille pleine 22 px — même table que `toneSoft`
   (ck-primitives), renommée en `--ds-*` (les alias `--ck-*`
   sont dépréciés dans le code neuf). */
const ACTION_PILL_TONE: Record<Tone, string> = {
  neutral: "bg-ds-sunken text-ds-text",
  info: "bg-ds-info-soft text-ds-info",
  success: "bg-ds-success-soft text-ds-success",
  warning: "bg-ds-warning-soft text-ds-warning",
  danger: "bg-ds-danger-soft text-ds-danger",
  brand: "bg-ds-brand-soft text-ds-brand-ink",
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

/* ------------------------------------------------------------------
   `formatMovementAge` — frère de `formatActionAge` pour les lignes
   de mouvement (« Activité récente », D1). Pour un retour en retard,
   la pastille fusionne le statut serveur (« En retard ») et l'âge
   (« +23 j ») en « Retard N j » (même libellé que `formatActionAge`,
   déjà validé par la mission « À traiter ») ; sinon `null` et le
   composant rend la pastille de statut serveur. Jamais de nombre
   négatif : valeur absolue, comme `formatActionAge` (corrige aussi
   le repli latent « +-2 j »). Les départs n'ont pas d'âge
   (`offsetDays` toujours 0) : `null`, rien n'est inventé. */
export function formatMovementAge(
  row: MovementRow,
  lang: Locale,
): { tone: Tone; label: string } | null {
  if (row.kind !== "return" || row.offsetDays >= 0) return null;
  const age = Math.abs(row.offsetDays);
  return {
    tone: "danger",
    label: lang === "fr" ? `Retard ${age} j` : `متأخر ${age} يومًا`,
  };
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
        "inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-ds-xs font-semibold tabular-nums " +
        ACTION_PILL_TONE[formatted.tone]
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
        "group relative flex items-center gap-3 py-2 ps-4 pe-3 transition-colors duration-[var(--ds-dur-1)] ease-ds hover:bg-ds-hover",
        "md:grid md:min-h-16 md:grid-cols-[36px_minmax(0,1fr)_auto_auto_158px] md:gap-2",
        !last && "border-b border-ds-line/70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-2 start-0 w-[3px] rounded-full",
          tone === "danger" ? "bg-ds-danger" : tone === "warning" ? "bg-ds-warning" : "bg-transparent",
        )}
      />

      {/* Tuile mobile d'origine (Lucide, ton de sévérité) — masquée
          dès `md`, où la tuile Phosphor ci-dessous prend le relais. */}
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-ds-control md:hidden",
          tone === "danger" && "bg-ds-danger-soft text-ds-danger",
          tone === "warning" && "bg-ds-warning-soft text-ds-warning",
          tone === "neutral" && "bg-ds-sunken text-ds-subtle",
        )}
        aria-hidden="true"
      >
        <AppIcon name={ACTION_ICON[item.kind]} size="sm" />
      </span>

      {/* Tuile bureau : 36 × 36, coins 10 px, fond UNI (ni dégradé
          ni ombre), glyphe blanc 20 px, couleur par famille. */}
      <span
        aria-hidden="true"
        className={cn(
          "hidden size-9 shrink-0 items-center justify-center rounded-ds-control text-white md:flex",
          tileRed ? "bg-ios-red" : "bg-ios-orange",
        )}
      >
        <PhosphorGlyph size={20} weight="fill" aria-hidden="true" />
      </span>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpen?.(item)}
          className="block w-full rounded-[7px] text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand disabled:cursor-not-allowed disabled:opacity-45"
          disabled={!onOpen}
        >
          {/* Titre mobile d'origine (14 px, chaîne complète rognée)
              — masqué dès `md`. */}
          <span className="block truncate text-ds-base font-semibold text-ds-ink md:hidden" title={fullTitle}>
            {fullTitle}
          </span>
          {/* Titre bureau : identifiant principal 15 px / 600 encre
              + plaque monospace ; segments médians rognés, texte
              complet en infobulle (`title`). */}
          <span className="hidden min-w-0 md:flex md:items-center md:gap-2" title={fullTitle}>
            <span className="min-w-0 truncate text-[15px] font-semibold leading-6 text-ds-ink">{primary}</span>
            {plate ? (
              <span
                dir="ltr"
                className="shrink-0 rounded-[6px] border border-ds-line bg-ds-plate-bg px-1.5 py-0.5 font-mono text-[12px] leading-4 text-ds-plate-text"
              >
                {plate}
              </span>
            ) : null}
          </span>
          <span
            className={
              "mt-0 block truncate text-ds-sm " +
              (isDocSoon ? "text-ds-warning" : "text-ds-muted")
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
              <span className="hidden text-[11px] leading-4 text-ds-muted md:block">
                {lang === "fr" ? "Montant dû" : "المبلغ المستحق"}
              </span>
            </div>
          ) : (
            /* Sans montant (maintenance, document) : « — » dès `md`
               uniquement — rien ne change sous `md`. */
            <div className="hidden text-end tabular-nums md:flex md:flex-col md:items-end">
              <span className="text-[13px] leading-5 text-ds-muted">—</span>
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
            "hidden w-[158px] shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] border text-[14px] font-medium leading-5 transition-[background-color,border-color,color,transform] duration-[var(--ds-dur-1)] ease-ds focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-brand active:scale-[0.98] md:inline-flex md:h-[38px]",
            isBrandAction
              ? "border-ds-brand bg-ds-brand text-ds-on-brand hover:bg-ds-brand-hover active:bg-ds-brand-press"
              : "border-ds-info-line bg-ds-info-soft text-ds-info hover:bg-ds-info-100",
          )}
        >
          {tr(item.actionLabel, lang)}
        </button>
      </div>
    </li>
  );
}

/* ==================================================================
   3. RÉPARTITION DE LA FLOTTE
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
     réservé = violet (aplat plein), disponible = vert FORÊT,
     maintenance = ambre, hors service = ardoise. « Plein Jour »
     (phase 6, maquette) : pas 700 sémantiques `--ds-*` — aucun
     texte ne repose sur ces aplats, donc pas de contrainte AA ici. */
  const barStyle = (id: FleetSlice["id"]): React.CSSProperties => {
    if (id === "rented") return { background: "var(--ds-info)" };
    if (id === "reserved") return { background: "var(--ds-reserved)" };
    if (id === "available") return { background: "var(--ds-forest)" };
    if (id === "maintenance") return { background: "var(--ds-warning)" };
    return { background: "var(--ds-slate)" };
  };

  const available = slices.find((slice) => slice.id === "available")?.count ?? 0;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-ds-card border border-ds-line bg-ds-surface p-4 transition-shadow duration-[var(--ds-dur-1)] ease-ds hover:shadow-ds-hover">
      {/* En-tête « Plein Jour » (maquette, mini-h) : titre 15 px/600 +
          indice 12 px sur une ligne de base commune, retour à la ligne
          libre, lien « Flotte » repoussé à droite. */}
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[15px] font-semibold text-ds-ink">
          {lang === "fr" ? "Répartition de la flotte" : "توزيع الأسطول"}
        </h2>
        <span className="min-w-0 text-ds-xs text-ds-muted">
          {lang === "fr"
            ? `${plural(total, "véhicule actif", "véhicules actifs")} · ${plural(available, "libre")} aujourd’hui`
            : `${formatCount(total)} مركبة نشطة · ${formatCount(available)} متوفرة اليوم`}
        </span>
        {onOpen ? (
          <LinkAction onClick={onOpen} className="ms-auto min-h-0 text-[13px]">
            {lang === "fr" ? "Flotte" : "الأسطول"}
          </LinkAction>
        ) : undefined}
      </div>
      <div className="mt-4">
        <StackedBar
          height={10}
          segments={slices.map((slice) => ({
            id: slice.id,
            label: tr(slice.label, lang),
            count: slice.count,
            style: barStyle(slice.id),
          }))}
        />
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {slices.map((slice) => (
            <li key={slice.id} className="flex min-w-0 items-center gap-2 text-ds-sm text-ds-ink">
              <span
                className="size-2.5 shrink-0 rounded-[3px]"
                style={barStyle(slice.id)}
                aria-hidden="true"
              />
              <span className="min-w-0 truncate">{tr(slice.label, lang)}</span>
              <span dir="ltr" className="ms-auto flex shrink-0 items-baseline gap-1 tabular-nums">
                <span className="font-semibold text-ds-ink">{formatCount(slice.count)}</span>
                <span className="text-ds-xs font-normal text-ds-muted">
                  {Math.round((slice.count / Math.max(total, 1)) * 100)} %
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex items-start gap-2 border-t border-ds-line pt-3 text-ds-sm text-ds-muted">
        <AppIcon name="info" size="sm" className="mt-px shrink-0" />
        {/* Couleur + interligne posés SUR le <p> : la règle de base
            `p { color: var(--text-body); line-height: 1.55 }`
            (globals.css, @layer base) écrase l'héritage du parent. */}
        <p className="leading-[17px] text-ds-muted">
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
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-ds-xs text-ds-muted">
        {tiers.map((tier, index) => {
          /* Maquette : légende sans pastille (la barre au-dessus
             porte déjà les couleurs), plage en encre 600, unité
             en atténué, compteur en encre 600 tabulaire. La découpe
             plage/unité se fait au dernier espace — les 6 chaînes
             existantes s'y prêtent toutes (« 0–30 jours »,
             « 0–30 يومًا », « > 60 jours », « أكثر من 60 يومًا »). */
          const label = tierLabel[tier][lang];
          const splitAt = label.lastIndexOf(" ");
          const range = splitAt > 0 ? label.slice(0, splitAt) : label;
          const unit = splitAt > 0 ? label.slice(splitAt + 1) : "";
          return (
            <li key={tier}>
              <span className="font-semibold text-ds-ink">{range}</span>
              {unit ? <span>{` ${unit} : `}</span> : null}
              <span className="tabular-nums font-semibold text-ds-ink" dir="ltr">
                {formatCount(counts[index])}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ==================================================================
   4. PLANNING — mini-Gantt 7 jours
   ------------------------------------------------------------------
   Le temps va TOUJOURS de gauche à droite, même en arabe : une
   frise chronologique inversée serait illisible.
   Ligne du jour marquée (fond creusé), week-end teinté.
   ================================================================== */
/* Trois états, TROIS COULEURS SÉMANTIQUES (Règle 2.1) : loué = bleu,
   réservé = violet (aplat plein), atelier = ambre. Phase 7 « Plein
   Jour » : barres plates de 8 px, aplats pleins sans texte dedans —
   le nom de l'état vit dans la légende d'en-tête (et en `title` /
   sr-only par barre). L'atelier passe en aplat ambre plein
   (`--ds-warning`, comme le segment Maintenance de FleetSplit) :
   le fond doux serait illisible à 8 px. Le rouge n'apparaît que si
   un retour est dépassé (bordure pointillée danger). */
const BAR_CLASS: Record<PlanningRow["state"], string> = {
  rented: "bg-ds-info",
  reserved: "bg-ds-reserved",
  maintenance: "bg-ds-warning",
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
    <section
      className="flex flex-col rounded-ds-card border border-ds-line bg-ds-surface transition-shadow duration-[var(--ds-dur-1)] ease-ds hover:shadow-ds-hover"
      aria-labelledby="ck-planning-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4">
        <div className="min-w-0">
          <h2 id="ck-planning-title" className="text-[15px] font-semibold text-ds-ink">
            {lang === "fr" ? "Planning de la flotte · 7 jours" : "تخطيط الأسطول · 7 أيام"}
          </h2>
          <p className="mt-0.5 text-ds-xs text-ds-muted">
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
            <span key={state} className="inline-flex items-center gap-1.5 text-ds-xs text-ds-muted">
              <span
                className={cn("size-2.5 shrink-0 rounded-[3px]", BAR_CLASS[state])}
                aria-hidden="true"
              />
              {STATE_LABEL[state][lang]}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-ds-xs text-ds-muted">
            <span
              className="size-2.5 shrink-0 rounded-[3px] border border-dashed border-ds-danger bg-ds-danger-soft"
              aria-hidden="true"
            />
            {lang === "fr" ? "Retour dépassé" : "إرجاع متجاوز"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-ds-xs text-ds-muted">
            <span className="size-2.5 shrink-0 rounded-[3px] bg-ds-sunken" aria-hidden="true" />
            {lang === "fr" ? "Week-end" : "نهاية الأسبوع"}
          </span>
          {full && rows.length > visible.length ? (
            <span className="text-ds-xs text-ds-muted">
              · {rows.length - visible.length} {lang === "fr" ? "autres véhicules" : "مركبات أخرى"}
            </span>
          ) : null}
          {onOpen ? (
            <LinkAction onClick={onOpen}>{lang === "fr" ? "Ouvrir le calendrier" : "فتح التقويم"}</LinkAction>
          ) : null}
        </div>
      </div>

      <div className="ck-timeline overflow-x-auto ck-scroll" dir="ltr">
        <div className="min-w-180 px-4 pb-4 pt-2">
          {/* En-tête des jours — mêmes colonnes que les barres */}
          <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-0 2xl:grid-cols-[240px_minmax(0,1fr)]">
            <div />
            <div className="grid" style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(0, 1fr))` }}>
              {days.map((day) => (
                <div
                  key={day.key}
                  className={cn(
                    "flex flex-col items-center gap-0.5 border-b border-s pb-2",
                    day.today ? "border-b-ds-ink border-s-ds-line" : "border-ds-line",
                    day.off && "bg-ds-sunken",
                  )}
                >
                  <span
                    className={cn(
                      "text-ds-xs",
                      day.today ? "font-semibold text-ds-ink" : "text-ds-muted",
                    )}
                  >
                    {day.short[lang].split(" ")[0]}
                  </span>
                  <span
                    className={cn(
                      "flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1 text-ds-sm font-semibold tabular-nums",
                      day.today
                        ? "bg-ds-ink text-ds-surface"
                        : day.off
                          ? "text-ds-muted"
                          : "text-ds-ink",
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
                className="group grid grid-cols-[220px_minmax(0,1fr)] items-center rounded-[4px] transition-colors duration-[var(--ds-dur-1)] ease-ds hover:bg-ds-hover 2xl:grid-cols-[240px_minmax(0,1fr)]"
              >
                <div className="flex min-w-0 items-center gap-2 pe-3" title={`${row.vehicle} · ${row.client}`}>
                  <span className="truncate text-ds-base font-medium text-ds-ink">{row.vehicle}</span>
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
                        "absolute inset-y-0 border-e border-ds-line/50",
                        day.off && "bg-ds-sunken/60",
                      )}
                      style={{
                        left: `${(days.indexOf(day) / dayCount) * 100}%`,
                        width: `${(1 / dayCount) * 100}%`,
                      }}
                    />
                  ))}
                  {/* Barre plate de 8 px — le libellé d'état n'y tient
                      pas : il vit dans la légende d'en-tête, gardé ici
                      en sr-only + `title` pour ne rien perdre. */}
                  <span
                    className={cn(
                      "absolute top-3 h-2 rounded-[2px]",
                      BAR_CLASS[row.state],
                      row.late && "border border-dashed border-ds-danger",
                    )}
                    style={{
                      left: `calc(${(row.start / dayCount) * 100}% + 1px)`,
                      width: `calc(${((row.end - row.start + 1) / dayCount) * 100}% - 2px)`,
                    }}
                    title={`${row.vehicle} · ${STATE_LABEL[row.state][lang]} · ${row.start + 1}–${row.end + 1}`}
                  >
                    <span className="sr-only">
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
   5. EN-TÊTE DE L'ÉCRAN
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
   6. NOTICE — information non actionnable. Maximum 2, jamais plus.
   ================================================================== */
export function Notice({ tone, message }: { tone: Tone; message: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-ck-sm text-ck-muted">
      <span className={cn("size-1 rounded-full", toneDot(tone))} aria-hidden="true" />
      <span className="truncate">{message}</span>
    </span>
  );
}
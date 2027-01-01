"use client";
import type { DashboardVehiclePhoto } from "./dashboard-vehicle";
import { VehicleImage } from "@/components/shared/vehicle-image";
import { FLEET_STATUS_COLOR } from "@/lib/cockpit/fleet-rules";

/* ============================================================
   COMPOSANTS DU TABLEAU DE BORD
   ------------------------------------------------------------
   Chacun correspond à UN bloc de l'écran et à UNE question :
   · KpiCard     → « comment va l'activité ? »
   · ActionItem  → « que dois-je faire maintenant ? »
   · FleetSplit  → « de quoi est faite ma flotte ? »
   ============================================================ */

import { CountHistory } from "./reading-charts";
import { IconTip } from "./icon-tip";
import { whatsappLink } from "@/lib/cockpit/contact-links";
import { overdueSchedule } from "@/lib/cockpit/late-duration";
import { FleetMap } from "./fleet-map";
import { AvailabilityRangeForm } from "@/components/shared/availability-range-form";
import type { AvailabilityDates } from "@/lib/rental-availability";
import * as React from "react";
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, Clock3, FileText, Info, MessageCircle, Minus, Phone, ReceiptText, ShieldAlert, TrendingDown, TrendingUp, Wrench } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkAction } from "@/components/shared/semantic-colors";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/shared/badges";
import {
  AGING_TIER_BAR,
  StackedBar,
  agingTier,
  toneBar,
  toneDot,
  toneText,
  type AgingTier,
  PlateBadge,
} from "./ck-primitives";
import type {
  ActionItemData,
  ActionKind,
  FleetSlice,
  KpiData,
  Locale,
  MovementRow,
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
  revenue: "reservations",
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
export const KPI_DEFINITION: Record<KpiData["id"], Record<Locale, string>> = {
  revenue: {
    fr: "Pour les réservations créées pendant la période : montant total si payées, montant versé si partiellement payées, zéro si impayées. Le statut actuel fait foi.",
    ar: "للحجوزات المنشأة خلال الفترة: المبلغ الكامل عند الدفع، والمبلغ المدفوع عند الدفع الجزئي، وصفر عند عدم الدفع. تعتمد حالة الدفع الحالية.",
  },
  occupancy: {
    fr: "Véhicules loués ÷ flotte utilisable. Les véhicules en atelier ou hors service sont exclus du dénominateur.",
    ar: "المركبات المكتراة ÷ الأسطول القابل للاستعمال. تُستثنى مركبات الورشة وخارج الخدمة من المقام.",
  },
  available: {
    fr: "Nombre de véhicules immédiatement prêts à la location à cet instant, hors loués, réservés ou en atelier.",
    ar: "عدد المركبات الجاهزة للكراء فورًا في هذه اللحظة، باستثناء المكتراة والمحجوزة والتي بالورشة.",
  },
  unpaid: {
    fr: "Solde des factures émises non réglées ou partiellement réglées. Les réservations non facturées sont affichées séparément.",
    ar: "رصيد الفواتير الصادرة غير المسددة أو المسددة جزئيًا. تُعرض الحجوزات غير المفوترة بشكل منفصل.",
  },
  active: {
    fr: "Contrats de location actuellement en cours, incluant les retours dépassés non encore clôturés.",
    ar: "عقود الكراء الجارية حاليًا، بما في ذلك الإرجاعات المتأخرة التي لم تُغلق بعد.",
  },
};

function KpiDeltaPill({
  value,
  unit,
  invert = false,
  lang,
}: {
  value: number;
  unit?: "pct" | "pp";
  invert?: boolean;
  lang: Locale;
}) {
  const text = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(value);
  const flat = value === 0;
  const good = invert ? value <= 0 : value >= 0;
  const trend = flat ? "flat" : good ? "good" : "bad";
  const Icon = flat ? Minus : value > 0 ? TrendingUp : TrendingDown;
  const spoken = flat
    ? lang === "fr"
      ? "stable"
      : "مستقر"
    : value > 0
      ? lang === "fr"
        ? good
          ? "en hausse, évolution favorable"
          : "en hausse, évolution défavorable"
        : good
          ? "ارتفاع، تطور إيجابي"
          : "ارتفاع، تطور سلبي"
      : lang === "fr"
        ? good
          ? "en baisse, évolution favorable"
          : "en baisse, évolution défavorable"
        : good
          ? "انخفاض، تطور إيجابي"
          : "انخفاض، تطور سلبي";

  return (
    <span dir="ltr" className="reading-delta" data-trend={trend}>
      <Icon size={12} aria-hidden="true" />
      <span>{text}{unit === "pp" ? " pp" : " %"}</span>
      <span className="sr-only"> ({spoken})</span>
    </span>
  );
}

export function KpiCard({
  kpi,
  lang,
  loading,
  index = 0,
  onNavigate,
  navigationAllowed = true,
}: {
  kpi: KpiData;
  lang: Locale;
  loading?: boolean;
  /** Position 0–4 dans la bande (conservée pour compatibilité). */
  index?: number;
  navigationAllowed?: boolean;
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
        data-kpi={kpi.id}
        className={cn(
          "dispatch-kpi flex min-w-0 flex-col gap-[6px]",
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
        {kpi.id === "active" && (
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

  const definition = KPI_DEFINITION[kpi.id][lang];
  const openLabel = `${label} · ${valueNumber}${valueUnit ? ` ${valueUnit}` : ""}`;
  return (
    <div
      data-kpi={kpi.id}
      className={cn(
        "dispatch-kpi group relative flex min-w-0 flex-col gap-[6px] text-start",
        "min-h-[112px] px-[20px] pb-4 pt-5 md:min-h-0 md:px-4 2xl:px-5",
        isHero && "col-span-2 md:col-span-1",
        navigationAllowed && "dispatch-kpi-interactive",
      )}
    >
      {navigationAllowed && (
        <button
          type="button"
          className="dispatch-kpi-trigger"
          onClick={() => onNavigate?.(KPI_TARGET[kpi.id])}
          aria-label={openLabel}
        />
      )}
      <div className="kpi-card-tools">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="kpi-info-btn"
              aria-label={lang === "fr" ? `Définition : ${label}` : `تعريف: ${label}`}
              title={lang === "fr" ? "Définition de l’indicateur" : "تعريف المؤشر"}
            >
              <Info size={13} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="kpi-info-popover"
            dir={lang === "ar" ? "rtl" : "ltr"}
            align="end"
          >
            <p className="kpi-info-title">{label}</p>
            <p className="kpi-info-body">{definition}</p>
            {compare && <p className="kpi-info-meta">{compare}</p>}
          </PopoverContent>
        </Popover>
        {navigationAllowed && <ArrowUpRight size={14} className="dispatch-kpi-arrow" aria-hidden="true" />}
      </div>
      {/* Libellé : 12 px / 600 blanc-60 %, complet à tous les paliers
          (les libellés courts mobiles disparaissent avec la maquette :
          le libellé s'enroule, jamais rogné). */}
      <span className="min-w-0 text-[length:var(--ds-adaptive-label-size)] font-semibold leading-[1.35] text-ds-kpi-band-label">{label}</span>

      {/* Valeur : Archivo largeur régulière (pas d'Expanded — révision
          maquette), tabulaire, blanche — héros 44 px, autres 32 px
          (32 px / 24 px sur mobile). La classe `.ck-kpi-value` n'est
          plus posée : sa règle tokens.css (32 px, encre) écraserait
          les utilitaires canoniques. */}
      <span
        className={cn(
          "flex items-baseline gap-1.5 font-ds-display font-semibold tabular-nums tracking-[-0.02em] text-ds-kpi-band-value",
          isHero ? "text-[length:var(--type-h2)] leading-[1.09] md:text-ds-hero" : "text-2xl leading-[1.125] md:text-ds-kpi",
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
          {hasDelta ? <KpiDeltaPill value={kpi.delta ?? 0} unit={kpi.deltaUnit} invert={kpi.id === "unpaid"} lang={lang} /> : null}
          {compare ? (
            <span className="dispatch-kpi-context min-w-0 text-ds-xs leading-4 text-ds-kpi-band-sub">
              {compare}
            </span>
          ) : null}
        </span>
      ) : null}

      {/* Pied : contexte chiffré du serveur (`foot`), blanc-50 % —
          désormais visible sur les 5 cartes (avant : seul le pied
          d'occupation existait, en infobulle « i » + sr-only). */}
      {foot ? (
        <span className="dispatch-kpi-context block min-w-0 text-ds-xs leading-4 text-ds-kpi-band-sub">
          {foot}
        </span>
      ) : null}

      {kpi.id === "active" && kpi.spark && kpi.spark.length > 1 &&
        <CountHistory values={kpi.spark} lang={lang}/>}
    </div>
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
  afterRevenue,
  kpis,
  lang,
  loading,
  refreshing,
  onNavigate,
  canNavigate,
}: {
  afterRevenue?: React.ReactNode;
  kpis: KpiData[];
  lang: Locale;
  loading?: boolean;
  refreshing?: boolean;
  canNavigate?: (tab: string) => boolean;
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
    <div className="dispatch-kpis midnight-card midnight-card-tier-b ck-kpi-band relative overflow-hidden rounded-2xl border border-[var(--ds-kpi-band-line)] bg-ds-kpi-band-bg" data-card-tier="b">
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
      <div className="grid">
        {ordered.map((kpi, index) => (
          <React.Fragment key={kpi.id}><KpiCard kpi={kpi} lang={lang} loading={loading} index={index} onNavigate={onNavigate} navigationAllowed={canNavigate?.(KPI_TARGET[kpi.id])} />
          {kpi.id === "revenue" && afterRevenue}</React.Fragment>
        ))}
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
const SEVERITY_TONE: Record<ActionItemData["severity"], Tone> = {
  critical: "danger",
  high: "warning",
  medium: "info",
};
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

export const PRIORITY_LABEL: Record<ActionItemData["severity"], Record<Locale, string>> = {
  critical: { fr: "Critique", ar: "حرج" },
  high: { fr: "Urgent", ar: "عاجل" },
  medium: { fr: "À surveiller", ar: "للمتابعة" },
};

export const ACTION_PROBLEM: Record<ActionKind, Record<Locale, string>> = {
  late_departure: { fr: "Départ à confirmer", ar: "انطلاق يحتاج إلى تأكيد" },
  late_return: { fr: "Retour de véhicule en retard", ar: "تأخر إرجاع المركبة" },
  unpaid: { fr: "Paiement en attente", ar: "دفعة معلقة" },
  maintenance: { fr: "Intervention de maintenance à traiter", ar: "تدخل صيانة مطلوب" },
  infraction: { fr: "Infraction à traiter", ar: "مخالفة للمعالجة" },
  document: { fr: "Échéance de document à traiter", ar: "موعد استحقاق وثيقة" },
  claim: { fr: "Dossier de sinistre à suivre", ar: "ملف حادث للمتابعة" },
};

const ACTION_CTA: Record<ActionKind, Record<Locale, string>> = {
  late_departure: { fr: "Ouvrir la réservation", ar: "فتح الحجز" },
  late_return: { fr: "Consulter les réservations", ar: "عرض الحجوزات" },
  unpaid: { fr: "Consulter les factures", ar: "عرض الفواتير" },
  maintenance: { fr: "Ouvrir le suivi atelier", ar: "فتح متابعة الورشة" },
  infraction: { fr: "Consulter les infractions", ar: "عرض المخالفات" },
  document: { fr: "Consulter le parc", ar: "عرض الأسطول" },
  claim: { fr: "Consulter les sinistres", ar: "عرض الحوادث" },
};

export function invoiceDueTone(days: number | undefined) {
  return days === undefined || days > 0 ? "neutral" : days === 0 ? "warning" : "danger";
}

export function invoiceDueLabel(days: number | undefined, lang: Locale) {
  if (days === undefined) return lang === "fr" ? "Échéance non renseignée" : "تاريخ الاستحقاق غير محدد";
  if (days === 0) return lang === "fr" ? "Échéance aujourd’hui" : "الاستحقاق اليوم";
  if (days < 0) return lang === "fr" ? `En retard de ${formatCount(-days)} j` : `متأخرة ${formatCount(-days)} يومًا`;
  return lang === "fr" ? `Échéance dans ${formatCount(days)} j` : `الاستحقاق بعد ${formatCount(days)} يومًا`;
}

export function actionTiming(item: ActionItemData, lang: Locale) {
  if (item.kind === "unpaid") return invoiceDueLabel(item.invoiceDueInDays, lang);
  if (item.kind === "document" && item.inDays !== undefined) {
    const days = formatCount(Math.abs(item.inDays));
    if (item.inDays < 0) return lang === "fr" ? `Expiré depuis ${days} j` : `منتهية منذ ${days} يومًا`;
    if (item.inDays === 0) return lang === "fr" ? "Aujourd’hui" : "اليوم";
    return lang === "fr" ? `Dans ${days} j` : `خلال ${days} يومًا`;
  }
  if (item.ageDays !== undefined && item.ageDays !== 0 && item.kind !== "document") {
    const days = formatCount(Math.abs(item.ageDays));
    if (item.kind === "late_return" || item.kind === "late_departure" || item.kind === "maintenance") {
      return lang === "fr" ? `Retard de ${days} j` : `تأخر ${days} يومًا`;
    }
    return lang === "fr" ? `Il y a ${days} j` : `وقع منذ ${days} يومًا`;
  }
  return null;
}

function actionVerb(item: ActionItemData, lang: Locale) {
  return item.kind === "claim" ? (localized(item.detail, "fr").includes("Déclaré") ? (lang==="fr"?"Relancer l’assureur":"تذكير شركة التأمين") : (lang==="fr"?"Compléter le dossier":"إكمال الملف")) : item.kind === "late_return" ? (lang === "fr" ? "Traiter le retour" : "معالجة الإرجاع")
    : item.recordId && item.kind === "unpaid" ? (lang === "fr" ? "Ouvrir la facture" : "فتح الفاتورة")
    : item.kind === "document" ? (lang === "fr" ? "Renouveler le document" : "تجديد الوثيقة")
    : ACTION_CTA[item.kind][lang];
}

// Separate the existing title segments so punctuation between fields and the
// Arabic letter inside a registration cannot be reordered across boundaries.
// Live and demo titles carry different fields by category. Only split
// the supported forms; keep an unrecognized subject intact.
export function inboxIdentity(kind: ActionItemData["kind"], subject: string) {
  const [first, second, third, ...rest] = subject.split(" · ");
  if (rest.length) return { name: subject };
  switch (kind) {
    case "late_departure":
      return third ? { name: second, reference: first, plate: third } : { name: subject };
    case "infraction":
      return { name: third ? second : first, reference: first, plate: third ?? second };
    case "claim":
      return third ? { name: subject } : { name: second || first, reference: first };
    case "document":
      return third ? { name: first, context: second, plate: third } : { name: subject };
    case "late_return":
    case "maintenance":
      return !third && second ? { name: first, plate: second } : { name: subject };
    case "unpaid":
      return third ? { name: subject } : { name: first, context: second };
  }
}

function inboxTiming(item: ActionItemData, lang: Locale) {
  const fr = lang === "fr";
  const due = item.kind === "document" ? item.inDays : item.kind === "unpaid" ? item.invoiceDueInDays : undefined;
  if (due === 1) return fr ? "Demain" : "غدًا";
  if (fr && due != null && due > 1) return `Dans ${formatCount(due)} jours`;
  const age = item.ageDays;
  if (age != null && age >= 0 && (item.kind === "claim" || item.kind === "infraction")) {
    if (item.kind === "claim") return fr
      ? (age ? `Survenu il y a ${formatCount(age)} j` : "Survenu aujourd’hui")
      : (age ? `وقع منذ ${formatCount(age)} يومًا` : "وقع اليوم");
    return fr ? (age ? `Commise il y a ${formatCount(age)} j` : "Commise aujourd’hui")
      : (age ? `وقعت المخالفة منذ ${formatCount(age)} يومًا` : "وقعت المخالفة اليوم");
  }
  if (fr && age && item.kind === "late_return") return `En retard · ${formatCount(age)} j`;
  if (age && item.kind === "maintenance") return fr ? `Prévue il y a ${formatCount(age)} j` : `كانت مقررة قبل ${formatCount(age)} يومًا`;
  return actionTiming(item, lang);
}

function isMovementRow(movement: object): movement is MovementRow {
  return "plate" in movement && "offsetDays" in movement && "phone" in movement;
}

export function ActionItem({ item, lang, onAction, vehicle, movement, reveal, now }: {
  item: ActionItemData;
  reveal?: boolean;
  vehicle?: { name?: string; plate: string; photo?: DashboardVehiclePhoto };
  movement?: Pick<MovementRow, "at" | "client" | "reference"> & Partial<Pick<MovementRow, "kind" | "status" | "balance" | "flagged" | "lateLabel" | "phone">>;
  /** Instant de référence du tableau : sert à dater un retard. */
  now?: string;
  lang: Locale;
  onAction?: (item: ActionItemData) => void;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const disclosureId = React.useId();
  const fr = lang === "fr";
  const subject = localized(item.title, lang);
  const detail = localized(item.detail, lang);
  const identity = inboxIdentity(item.kind, subject);
  const name = vehicle?.name || identity.name;
  const plate = vehicle?.plate || identity.plate;
  const reference = movement?.reference || identity.reference;
  const context = movement?.client || identity.context;
  const overdue = movement && now ? overdueSchedule(movement, now, lang) : null;
  const timing = inboxTiming(item, lang);
  const phone = movement?.phone?.trim();
  const whatsapp = movement && isMovementRow(movement) ? whatsappLink({ ...movement, clientLang: movement.clientLang ?? movement.clientLocale }, lang) : null;
  const callLabel = `${fr ? "Appeler" : "اتصال"} ${movement?.client ?? ""}`;
  const action = actionVerb(item, lang);
  const title = ACTION_PROBLEM[item.kind][lang];
  const KindIcon = item.kind === "claim" ? ShieldAlert : item.kind === "infraction" || item.kind === "document" ? FileText
    : item.kind === "maintenance" ? Wrench : item.kind === "unpaid" ? ReceiptText : Clock3;
  const severity = PRIORITY_LABEL[item.severity][lang];
  const amountLabels = {
    late_return: fr ? "Solde de la réservation" : "رصيد الحجز",
    unpaid: fr ? "Solde de la facture" : "رصيد الفاتورة",
    claim: fr ? "Montant estimé du sinistre" : "المبلغ التقديري للحادث",
    infraction: fr ? "Solde de l’infraction" : "رصيد المخالفة",
  } as const;
  const amountLabel = item.kind in amountLabels ? amountLabels[item.kind as keyof typeof amountLabels] : undefined;
  const compactAmountLabels = {
    late_return: fr ? "Solde restant" : "الرصيد المتبقي",
    unpaid: fr ? "Solde facture" : "رصيد الفاتورة",
    claim: fr ? "Estimation" : "تقدير",
    infraction: fr ? "Solde infraction" : "رصيد المخالفة",
  } as const;
  const compactAmountLabel = item.kind in compactAmountLabels ? compactAmountLabels[item.kind as keyof typeof compactAmountLabels] : undefined;
  const hasDetails = !!(vehicle?.photo || reference || movement || (amountLabel && item.amount != null && item.amount > 0) || detail);
  const dueAt = movement && new Intl.DateTimeFormat(fr ? "fr-MA" : "ar-MA",
    { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }).format(new Date(movement.at));

  return (
    <li className="inbox-row" data-kind={item.kind} data-severity={item.severity} data-action-id={item.id} data-extra-action={reveal || undefined}>
      <div className="inbox-entry">
        <span className="inbox-kind-icon" aria-hidden="true"><KindIcon size={18} /></span>
        <div className="inbox-main">
          <div className="inbox-identity">
            <strong><bdi>{name || title}</bdi></strong>
            {plate && <PlateBadge plate={plate} compact />}
          </div>
          <div className="inbox-context">
            <span className="inbox-problem">{title}</span>
            {context && <> · <bdi>{context}</bdi></>}
            {movement?.flagged && <> · {fr ? "Liste noire" : "القائمة السوداء"}</>}
            {reference && reference !== name && <span className="inbox-reference-inline"> · <bdi className="inbox-reference">{reference}</bdi></span>}
          </div>
          {overdue ? <span className="inbox-deadline" data-overdue="">
            {overdue.date ? (fr ? `Prévu le ${overdue.date} à ` : `الموعد ${overdue.date} `) : (fr ? "Prévu à " : "الموعد ")}<time dateTime={movement!.at} dir="ltr">{overdue.time}</time>{fr ? ` · en retard de ${overdue.duration}` : ` · متأخر بمقدار ${overdue.duration}`}
          </span> : timing && <span className="inbox-deadline">{timing}</span>}
        </div>
        <div className="inbox-facts">
          {item.amount != null && item.amount > 0 && <div className="inbox-financial"><bdi className="inbox-amount" dir="ltr">{formatMAD(item.amount)}</bdi>{compactAmountLabel && <span className="inbox-amount-label">{compactAmountLabel}</span>}</div>}
          <span className="inbox-priority">{severity}</span>
        </div>
        {(hasDetails || onAction) && <div className="inbox-actions">
        {phone && <IconTip label={callLabel}><a className="inbox-contact" href={`tel:${phone.replace(/[\s()-]/g, "")}`} aria-label={callLabel}><Phone size={16} aria-hidden="true" /></a></IconTip>}
        {whatsapp && <IconTip label={`WhatsApp · ${movement!.client}`}><a className="inbox-contact" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp · ${movement!.client}`}><MessageCircle size={16} aria-hidden="true" /></a></IconTip>}
        {hasDetails && <IconTip label={expanded ? (fr ? "Masquer les détails" : "إخفاء التفاصيل") : (fr ? "Afficher les détails" : "عرض التفاصيل")}><button type="button" className="inbox-summary" aria-expanded={expanded} aria-controls={disclosureId}
          aria-label={`${fr ? "Détails" : "التفاصيل"} : ${subject}`} onClick={() => setExpanded(value => !value)}>
          <span className="inbox-details-label">{fr ? "Détails" : "التفاصيل"}</span><ChevronDown size={16} aria-hidden="true" />
        </button></IconTip>}
        {onAction && <IconTip label={action}><button className="queue-open inbox-open" type="button" onClick={() => onAction(item)}
          aria-label={`${action} : ${subject}`}>
          <span className="inbox-open-label">{fr ? "Voir le dossier" : "عرض الملف"}</span><ArrowRight size={17} className="pilot-dir" aria-hidden="true" />
        </button></IconTip>}
        </div>}
      </div>
      {hasDetails && <div id={disclosureId} className="inbox-details" data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
        <div className="inbox-details-clip">
          <dl className="inbox-disclosure">
            {vehicle?.photo && <div><dt>{fr ? "Photo du véhicule" : "صورة المركبة"}</dt><dd><span className="dashboard-vehicle-photo"><VehicleImage vehicle={vehicle.photo} alt="" fallback={<span />} /></span></dd></div>}
            {reference && <div><dt>{fr ? "Dossier" : "الملف"}</dt><dd><bdi dir="ltr" className="inbox-reference">{reference}</bdi></dd></div>}
            {movement && <div><dt>{movement.kind === "departure" ? (fr ? "Départ prévu" : "موعد المغادرة") : (fr ? "Retour prévu" : "موعد الإرجاع")}</dt><dd><time dateTime={movement.at}>{dueAt}</time></dd></div>}
            {movement?.status && <div><dt>{fr ? "Statut du dossier" : "حالة الملف"}</dt><dd>{movement.status.label[lang]}{movement.lateLabel ? ` · ${movement.lateLabel}` : ""}</dd></div>}
            {movement?.balance != null && !(amountLabel && item.amount != null && item.amount > 0) && <div><dt>{fr ? "Solde de la réservation" : "رصيد الحجز"}</dt><dd><bdi dir="ltr">{formatMAD(movement.balance)}</bdi></dd></div>}
            {amountLabel && item.amount != null && item.amount > 0 && <div><dt>{amountLabel}</dt><dd><bdi dir="ltr">{formatMAD(item.amount)}</bdi></dd></div>}
            {detail && <div className="inbox-description"><dt>{fr ? "À traiter" : "للمعالجة"}</dt><dd><bdi>{detail}</bdi></dd></div>}
          </dl>
        </div>
      </div>}
    </li>
  );
}

export function FleetSplit({
  slices,
  total,
  lang,
  onOpen,
  blocked = 0,
  onCategory,
  occupancy,
  availableContext,
  availability,
  dateSearch,
}: {
  slices: FleetSlice[];
  total: number;
  lang: Locale;
  onOpen?: () => void;
  blocked?: number;
  onCategory?: (category: FleetSlice["id"]) => void;
  occupancy?: KpiData;
  availableContext?: Record<Locale, string>;
  availability?: { rate: number; count: number; total: number };
  dateSearch?: { today: string; onApply: (dates: AvailabilityDates) => void };
}) {
  const [hovered, setHovered] = React.useState<FleetSlice["id"] | null>(null);
  const [focused, setFocused] = React.useState<FleetSlice["id"] | null>(null);
  const highlight = hovered ?? focused;
  // Source unique (fleet-rules.ts) : la légende et la barre lisent les mêmes couleurs.
  const segmentColors = FLEET_STATUS_COLOR;
  return (
    <section className="ops-fleet" aria-labelledby="dispatch-fleet-title">
      <FleetMap slices={slices} total={total} highlight={highlight} colors={segmentColors} lang={lang}/>
      <div className="ops-fleet-plot">
        <div className="park-index"><span>{lang === "fr" ? "Répartition par statut" : "توزيع حسب الحالة"}</span>
          {onOpen && <LinkAction onClick={onOpen}>{lang === "fr" ? "Flotte" : "الأسطول"}</LinkAction>}
        </div>
        <ul className="ops-fleet-legend">
          {slices.map(slice => {
            const content = <>
              <span className="park-swatch" style={{ background: segmentColors[slice.id] }} aria-hidden="true" />
              <span className="park-category">{tr(slice.label, lang)}<i aria-hidden="true"><em style={{ width: `${total > 0 ? slice.count / total * 100 : 0}%`, backgroundColor: segmentColors[slice.id] }}/></i></span>
              <span dir="ltr" className="tabular-nums">
                <b>{formatCount(slice.count)}</b><small>{Math.round(slice.count / Math.max(total, 1) * 100)} %</small>
              </span>
            </>;
            return <li key={slice.id} data-active={highlight === slice.id} onPointerEnter={e => {if(e.pointerType === "mouse") setHovered(slice.id)}} onPointerLeave={() => setHovered(null)} onFocus={() => setFocused(slice.id)} onBlur={() => setFocused(null)}>
              {onCategory ? <button type="button" onClick={() => onCategory(slice.id)}>{content}</button> : <div>{content}</div>}
            </li>;
          })}
        </ul>
      </div>
      {(occupancy || availableContext) && <div className="ops-fleet-note park-occupancy">
        {occupancy && <b className="occupancy-ratio" dir="ltr">{formatCount(occupancy.value)}<small> %</small></b>}
        <div>
          {occupancy && <h3>{tr(occupancy.label,lang)}</h3>}
          {occupancy?.occupiedCount != null && occupancy.usableVehicles != null && occupancy.totalVehicles != null
            ? <p>{lang === "fr"
              ? `${occupancy.occupiedCount} ${occupancy.occupiedCount === 1 ? "loué" : "loués"} sur ${occupancy.usableVehicles} ${occupancy.usableVehicles === 1 ? "véhicule utilisable" : "véhicules utilisables"} (${occupancy.totalVehicles} au parc).`
              : `${occupancy.occupiedCount} مكتراة من ${occupancy.usableVehicles} مركبة قابلة للاستعمال (${occupancy.totalVehicles} في الأسطول).`}</p>
            : occupancy?.foot && <p>{tr(occupancy.foot,lang)}</p>}
          {occupancy && blocked > 0 && <p>{lang === "fr" ? `${blocked} véhicule${blocked > 1 ? "s" : ""} immobilisé${blocked > 1 ? "s" : ""} exclu${blocked > 1 ? "s" : ""} du dénominateur.` : `${blocked} مركبة متوقفة مستثناة من المقام.`}</p>}
          {availability && <p className="availability-rate">{lang === "fr"
            ? `Disponibilité : ${availability.rate} % · ${availability.count}/${availability.total} véhicules.`
            : `التوفر: ${availability.rate}٪ · ${availability.count}/${availability.total} مركبة.`}</p>}
          {availableContext && <p>{tr(availableContext, lang)}</p>}
        </div>
      </div>}
      {dateSearch && <details className="mt-3 border-t border-ds-line pt-2 text-ds-sm">
        <summary className="min-h-8 cursor-pointer rounded-sm font-semibold text-ds-ink">
          {lang === "fr" ? "Disponibilité par date" : "التوفر حسب التاريخ"}
        </summary>
        <div className="mt-1">
          <AvailabilityRangeForm today={dateSearch.today} lang={lang} onApply={dateSearch.onApply}
            submitLabel={lang === "fr" ? "Voir les disponibilités" : "عرض التوفر"} />
        </div>
      </details>}
    </section>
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
        {/* Le type explicite préserve la couleur de la variante dans tailwind-merge. */}
        <Button variant="brand" onClick={onNewReservation} className="px-4 text-[length:var(--type-table-size)]">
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

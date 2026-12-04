"use client";

/* ============================================================
   PRIMITIVES — les briques réutilisables du tableau de bord.
   ------------------------------------------------------------
   Un seul fichier pour garantir la cohérence : chaque primitive
   ne connaît que les tokens `ck-*`. Aucune couleur en dur, aucune
   valeur arbitraire, aucune variante « au cas où ».

   Phase 3 — fusions : `StatusBadge`, `Amount`, `LinkAction`,
   `EmptyState`, `Skeleton`, `SectionHeader` et `CkButton` ont
   migré vers leurs canoniques (`@/components/shared/badges`,
   `semantic-colors`, `empty-state`, `page-header`,
   `@/components/ui/button`, `@/components/ui/skeleton`) ; ce
   fichier ne garde que les primitives sans équivalent.
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import type { Tone } from "@/lib/cockpit/dashboard-types";

/* ------------------------------------------------------------------
   INTERRUPTEUR GLOBAL DE DENSITÉ
   Compact = pour les écrans 1024 px et les postes de comptoir sur
   écran 13". Confortable = 1440 px et plus.
   ------------------------------------------------------------------ */
export type Density = "compact" | "comfortable";

/* ------------------------------------------------------------------
   TONALITÉ → CLASSES
   Le mapping VIT ICI et nulle part ailleurs. Un ton donne
   toujours : texte, fond et filet cohérents.
   ------------------------------------------------------------------ */
const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-ck-text",
  info: "text-ck-info",
  success: "text-ck-success",
  warning: "text-ck-warning",
  danger: "text-ck-danger",
  brand: "text-ck-brand-ink",
};
const TONE_SOFT: Record<Tone, string> = {
  neutral: "bg-ck-sunken text-ck-text",
  info: "bg-ck-info-soft text-ck-info",
  success: "bg-ck-success-soft text-ck-success",
  warning: "bg-ck-warning-soft text-ck-warning",
  danger: "bg-ck-danger-soft text-ck-danger",
  brand: "bg-ck-brand-soft text-ck-brand-ink",
};
const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-ck-subtle",
  info: "bg-ck-info",
  success: "bg-ck-success",
  warning: "bg-ck-warning",
  danger: "bg-ck-danger",
  brand: "bg-ck-brand",
};
const TONE_BAR: Record<Tone, string> = {
  neutral: "bg-ck-line-strong",
  info: "bg-ck-info",
  success: "bg-ck-success",
  warning: "bg-ck-warning",
  danger: "bg-ck-danger",
  brand: "bg-ck-brand",
};

export const toneText = (tone: Tone) => TONE_TEXT[tone];
export const toneSoft = (tone: Tone) => TONE_SOFT[tone];
export const toneDot = (tone: Tone) => TONE_DOT[tone];
export const toneBar = (tone: Tone) => TONE_BAR[tone];

/* ------------------------------------------------------------------
   2. PLATE BADGE — numéro | lettre | préfecture
   ------------------------------------------------------------
   Une plaque est un OBJET PHYSIQUE : elle reste LTR en arabe, ne se
   coupe jamais sur deux lignes et ne s'inverse pas. Cellules séparées
   par un filet, numéro et préfecture en chiffres tabulaires.
   ------------------------------------------------------------------ */
export function PlateBadge({
  plate,
  compact = false,
  className,
}: {
  plate: string;
  compact?: boolean;
  className?: string;
}) {
  const parts = splitPlate(plate);
  return (
    <span
      className={cn(
        "ck-plate inline-flex shrink-0 items-stretch overflow-hidden rounded-ck-sm border border-ds-line-strong bg-ds-surface text-ds-text",
        compact ? "h-5" : "h-6",
        className,
      )}
      title={`Plaque ${plate}`}
    >
      {parts.map((part, index) => (
        <span
          key={`${part}-${index}`}
          className={cn(
            "ck-plate-cell flex items-center font-medium tabular-nums",
            compact ? "px-1 text-ds-xs" : "px-1.5 text-ds-sm",
            index === 1 && "min-w-[1.25rem] justify-center bg-ds-sunken font-semibold uppercase",
          )}
        >
          {part}
        </span>
      ))}
    </span>
  );
}

function splitPlate(plate: string): string[] {
  // Lettres latines + arabes (U+0600–U+06FF) : les plaques à lettre arabe
  // (« 12345 - أ - 6 ») se découpent en 3 cellules comme les latines,
  // sinon le bidi inverse l'ordre d'affichage (phase 6, QA B n° 10).
  const classic = plate.trim().match(/^(\d+)\s*[-–]\s*([A-Za-zÀ-ÿ\u0600-\u06FF]{1,3})\s*[-–]\s*(\d+)$/);
  if (classic) return [classic[1], classic[2].toUpperCase(), classic[3]];
  return [plate.trim()];
}

/* ------------------------------------------------------------------
   3. AVATAR INITIALES — jamais de photo factice, jamais de dégradé.
   ------------------------------------------------------------------ */
export function Initials({
  name,
  size = 28,
  className,
}: {
  name: string;
  size?: 20 | 24 | 28 | 32;
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: "var(--type-label-size)" }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-ck-line bg-ck-sunken font-semibold tracking-tight text-ck-text",
        className,
      )}
    >
      {initials}
    </span>
  );
}

/* ------------------------------------------------------------------
   7. SPARKLINE — 12 points, pas d'axes, pas de grille, pas d'infobulle.
   Ce n'est pas un graphique : c'est une forme de tendance.
   Ton `brand` (bande KPI) : trait 1,5 px couleur `--ck-spark` + aire
   sous la courbe (dégradé .10 → 0) ; les autres tons gardent leur
   trait 1,75 px sans aire. `ariaLabel` expose la courbe comme image
   (`role="img"`) ; sans lui elle reste décorative (`aria-hidden`).
   `showEndDot={false}` masque le point final (sparkline du héro).
   Ton `band` (bande KPI « Plein Jour », direction 3) : trait 2 px
   blanc-40 % (`--ds-kpi-band-spark`) + aire en fondu .14 → 0, sans
   point final (le passe `showEndDot={false}`).
   ------------------------------------------------------------------ */
export function Sparkline({
  points,
  tone = "neutral",
  width = 96,
  height = 28,
  className,
  ariaLabel,
  showEndDot = true,
}: {
  points: number[];
  /** Ton `band` : blanc-40 % sur la bande encre (direction 3). Les
      autres tons sont inchangés (`brand` = `--ck-spark`). */
  tone?: Tone | "band";
  width?: number;
  height?: number;
  className?: string;
  /** Nom accessible : quand il est fourni, la courbe est exposée comme
      une image (`role="img"`) ; sinon elle reste décorative. */
  ariaLabel?: string;
  /** Masquer le point final (sparkline du héro). Vrai par défaut : les
      autres appelants gardent leur point. */
  showEndDot?: boolean;
}) {
  /* useId AVANT le retour anticipé (règle des hooks) ; les « : » sont
     retirés — un id référencé par `url(#…)` ne doit pas en contenir. */
  const gradientId = `ck-spark-${React.useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!points || points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const coords = points.map((p, i) => {
    const x = i * step;
    const y = height - 3 - ((p - min) / span) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const isBrand = tone === "brand";
  const isBand = tone === "band";
  const withArea = isBrand || isBand;
  const stroke =
    isBand
      ? "var(--ds-kpi-band-spark)"
      : isBrand
        ? "var(--ck-spark)"
        : tone === "danger"
          ? "var(--ck-danger)"
          : tone === "success"
            ? "var(--ck-success)"
            : tone === "info"
              ? "var(--ck-info)"
              : "var(--ck-subtle)";
  /* Aire sous la courbe (tons brand et band uniquement) : le tracé
     redescend jusqu'au bas du viewBox, rempli par le dégradé
     .10 → 0 (brand) ou .14 → 0 (band, maquette). */
  const last = coords[coords.length - 1].split(",");
  const areaPath = withArea
    ? `M${coords[0]} ${coords
        .slice(1)
        .map((c) => `L${c}`)
        .join(" ")} L${last[0]},${height} L0,${height} Z`
    : null;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      className={cn("overflow-visible", className)}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      focusable="false"
    >
      {withArea ? (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: stroke }} stopOpacity={isBand ? "0.14" : "0.10"} />
            <stop offset="100%" style={{ stopColor: stroke }} stopOpacity="0" />
          </linearGradient>
        </defs>
      ) : null}
      {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth={isBand ? "2" : isBrand ? "1.5" : "1.75"}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity="0.9"
      />
      {showEndDot ? <circle cx={last[0]} cy={last[1]} r="2" fill={stroke} /> : null}
    </svg>
  );
}

/* ------------------------------------------------------------------
   8. DELTA — « +8 % » toujours accompagné de sa période de référence.
   Pastille teintée : vert si favorable, rouge si défavorable, neutre
   si nul. La flèche double le sens (jamais la couleur seule).
   ------------------------------------------------------------------ */

/** Palier d'ancienneté d'un impayé (recouvrement) : 0-30 j ambre,
    31-60 j orange, > 60 j rouge. Fonction pure d'affichage : elle ne
    lit que la valeur déjà calculée `ageDays`. */
export type AgingTier = "warning" | "orange" | "danger";
export function agingTier(ageDays: number): AgingTier {
  if (ageDays > 60) return "danger";
  if (ageDays > 30) return "orange";
  return "warning";
}
/** Aplat du palier (segments de la barre d'ancienneté, sans texte).
    « Plein Jour » (phase 6, maquette) : pas 700 sémantiques `--ds-*`
    (ambre #B54708, orange #9A3412, rouge #B42318 en clair). */
export const AGING_TIER_BAR: Record<AgingTier, string> = {
  warning: "var(--ds-warning)",
  orange: "var(--ds-orange)",
  danger: "var(--ds-danger)",
};
export function Delta({
  value,
  unit = "pct",
  invert = false,
  className,
}: {
  value: number | null;
  unit?: "pct" | "pp";
  /** Pour les KPI où « moins » est une bonne nouvelle (impayés). */
  invert?: boolean;
  className?: string;
}) {
  if (value === null || !Number.isFinite(value)) {
    return <span className={cn("text-ck-meta text-ck-subtle", className)}>—</span>;
  }
  const good = invert ? value <= 0 : value >= 0;
  const flat = value === 0;
  const tone: Tone = flat ? "neutral" : good ? "success" : "danger";
  const iconName = flat ? null : value > 0 ? "trend-up" : "trend-down";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-ck-sm px-1.5 py-px text-ck-sm font-medium tabular-nums",
        TONE_SOFT[tone],
        className,
      )}
    >
      {iconName ? <AppIcon name={iconName} size="sm" /> : null}
      {value > 0 ? "+" : value < 0 ? "−" : "±"}
      {new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Math.abs(value))}
      {unit === "pp" ? " pt" : " %"}
    </span>
  );
}

/* ------------------------------------------------------------------
   9. ERREUR — même géométrie que l'état vide, ton danger, 1 action.
   ------------------------------------------------------------------ */
export function ErrorState({
  title,
  hint,
  onRetry,
  retryLabel = "Réessayer",
}: {
  title: string;
  hint: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 rounded-ds-card border border-ds-danger-line bg-ds-danger-soft px-6 py-8 text-center">
      <span className="mb-1 flex size-8 items-center justify-center rounded-full bg-ds-surface text-ds-danger">
        <AppIcon name="danger" size="sm" />
      </span>
      <p className="text-ds-sm font-semibold text-ds-ink">{title}</p>
      <p className="max-w-[46ch] text-ds-xs leading-5 text-ds-text">{hint}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          <AppIcon name="refresh" size="sm" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   10. BARRE DE RÉPARTITION — une seule ligne, segments proportionnels.
   ------------------------------------------------------------------ */
/**
 * Barre empilée SÉMANTIQUE. Chaque segment porte la couleur de son
 * statut (loué = bleu, réservé = violet, disponible = vert,
 * maintenance = ambre, hors service = ardoise) — aplats pleins,
 * jamais de hachures. La couleur vient du `style` fourni par
 * l'appelant (mapping unique par identifiant de segment).
 */
export function StackedBar({
  segments,
  className,
  height = 10,
}: {
  segments: { id: string; label: string; count: number; style: React.CSSProperties }[];
  className?: string;
  height?: number;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0) || 1;
  return (
    <div
      className={cn("flex w-full overflow-hidden rounded-full bg-ck-sunken", className)}
      style={{ height }}
      role="img"
      aria-label={segments.map((s) => `${s.label} : ${s.count}`).join(", ")}
    >
      {segments.map((segment) =>
        segment.count > 0 ? (
          <span
            key={segment.id}
            className="h-full first:rounded-s-full last:rounded-e-full"
            style={{ width: `${(segment.count / total) * 100}%`, ...segment.style }}
          />
        ) : null,
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   11. LIGNE DE MÉTRIQUE — libellé / valeur alignés pour la répartition.
   ------------------------------------------------------------------ */
export function MetricRow({
  label,
  value,
  tone = "neutral",
  dot = true,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  tone?: Tone;
  dot?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="flex min-w-0 items-center gap-1.5 text-ck-meta text-ck-muted">
        {dot ? <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden="true" /> : null}
        <span className="truncate">{label}</span>
      </span>
      <span className="ck-num shrink-0 text-ck-meta font-medium text-ck-ink">{value}</span>
    </div>
  );
}

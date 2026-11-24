"use client";

/* ============================================================
   PRIMITIVES — les briques réutilisables du tableau de bord.
   ------------------------------------------------------------
   Un seul fichier pour garantir la cohérence : chaque primitive
   ne connaît que les tokens `ck-*`. Aucune couleur en dur, aucune
   valeur arbitraire, aucune variante « au cas où ».
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { CkIcon, type CkIconName } from "./ck-icon";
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
   1. STATUS BADGE — point + libellé. Jamais la couleur seule.
   ------------------------------------------------------------------ */
export function StatusBadge({
  tone,
  children,
  className,
  size = "md",
}: {
  tone: Tone;
  children: React.ReactNode;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-ck-sm font-medium whitespace-nowrap",
        size === "sm" ? "h-5 px-1.5 text-[13px]" : "h-6 px-2 text-ck-meta",
        TONE_SOFT[tone],
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone])} aria-hidden="true" />
      <span className="truncate">{children}</span>
    </span>
  );
}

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
        "ck-plate inline-flex shrink-0 items-stretch overflow-hidden rounded-ck-sm border border-ck-line-strong bg-ck-surface text-ck-text",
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
            compact ? "px-1 text-[12px]" : "px-1.5 text-[13px]",
            index === 1 && "min-w-[1.25rem] justify-center bg-ck-sunken font-semibold uppercase",
          )}
        >
          {part}
        </span>
      ))}
    </span>
  );
}

function splitPlate(plate: string): string[] {
  const classic = plate.trim().match(/^(\d+)\s*[-–]\s*([A-Za-zÀ-ÿ]{1,3})\s*[-–]\s*(\d+)$/);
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
      style={{ width: size, height: size, fontSize: size <= 24 ? 10 : 11 }}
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
   4. SECTION HEADER — titre 15 px + contexte + une action.
   ------------------------------------------------------------------ */
export function SectionHeader({
  id,
  title,
  hint,
  action,
  className,
}: {
  id?: string;
  title: React.ReactNode;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-8 items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 id={id} className="ck-h2 truncate">
          {title}
        </h2>
        {hint ? <p className="ck-meta mt-0.5 truncate">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   5. BOUTONS — 3 variantes, 2 tailles. Rien d'autre.
   ------------------------------------------------------------------ */
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "icon";
  icon?: CkIconName;
  iconEnd?: CkIconName;
};

export function CkButton({
  variant = "secondary",
  size = "md",
  icon,
  iconEnd,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-ck-md font-medium transition-colors duration-[var(--ck-dur-1)] disabled:pointer-events-none disabled:opacity-45",
        size === "md" && "h-9 px-3 text-ck-sm",
        size === "sm" && "h-7 gap-1 px-2 text-ck-meta",
        size === "icon" && "ck-tap-icon size-9 px-0",
        variant === "primary" && "ck-btn-brand shadow-ck-1",
        variant === "secondary" &&
          "border border-ck-line-strong bg-ck-surface text-ck-ink hover:bg-ck-hover active:bg-ck-selected",
        variant === "ghost" && "text-ck-muted hover:bg-ck-hover hover:text-ck-ink",
        variant === "danger" && "bg-ck-danger-solid text-ck-on-danger hover:opacity-90",
        className,
      )}
      {...props}
    >
      {icon ? <CkIcon name={icon} size={size === "sm" ? 14 : 16} /> : null}
      {children}
      {iconEnd ? <CkIcon name={iconEnd} size={size === "sm" ? 14 : 16} /> : null}
    </button>
  );
}

/* ------------------------------------------------------------------
   6. LIEN D'ACTION — « Voir tout », « Relancer ». Texte + chevron.
   ------------------------------------------------------------------ */
export function LinkAction({
  children,
  onClick,
  className,
  icon = "chevronRight",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  icon?: CkIconName;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group inline-flex items-center gap-0.5 rounded-ck-sm text-ck-meta font-medium text-ck-muted transition-colors hover:text-ck-ink",
        className,
      )}
    >
      {children}
      <CkIcon
        name={icon}
        size={14}
        className="transition-transform duration-[var(--ck-dur-1)] group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
      />
    </button>
  );
}

/* ------------------------------------------------------------------
   7. VALEUR DE MONTANT — tabulaire, devise alignée, jamais cassée.
   ------------------------------------------------------------------ */
export function Amount({
  value,
  tone = "neutral",
  size = "md",
  className,
}: {
  value: string;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [number, ...unit] = value.split("\u00A0MAD");
  const hasUnit = unit.length > 0;
  return (
    <span
      className={cn(
        "ck-num inline-flex items-baseline gap-1 whitespace-nowrap",
        size === "sm" && "text-ck-meta",
        size === "md" && "text-ck-body font-medium",
        size === "lg" && "text-ck-h2 font-semibold tracking-tight",
        TONE_TEXT[tone],
        className,
      )}
    >
      {number}
      {hasUnit ? <span className="text-[0.92em] font-normal text-ck-subtle">MAD</span> : null}
    </span>
  );
}

/* ------------------------------------------------------------------
   8. SPARKLINE — 12 points, pas d'axes, pas de grille, pas d'infobulle.
   Ce n'est pas un graphique : c'est une forme de tendance.
   ------------------------------------------------------------------ */
export function Sparkline({
  points,
  tone = "neutral",
  width = 96,
  height = 28,
  className,
}: {
  points: number[];
  tone?: Tone;
  width?: number;
  height?: number;
  className?: string;
}) {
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
  const stroke =
    tone === "danger"
      ? "var(--ck-danger)"
      : tone === "success"
        ? "var(--ck-success)"
        : tone === "info"
          ? "var(--ck-info)"
          : "var(--ck-subtle)";
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn("overflow-visible", className)}
      aria-hidden="true"
      focusable="false"
    >
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity="0.9"
      />
      <circle cx={coords[coords.length - 1].split(",")[0]} cy={coords[coords.length - 1].split(",")[1]} r="2" fill={stroke} />
    </svg>
  );
}

/* ------------------------------------------------------------------
   9. DELTA — « +8 % » toujours accompagné de sa période de référence.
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
/** Texte coloré du palier (ex. « N jours de retard »). */
export const AGING_TIER_TEXT: Record<AgingTier, string> = {
  warning: "text-ck-warning",
  orange: "text-ck-orange",
  danger: "text-ck-danger",
};
/** Aplat du palier (segments de la barre d'ancienneté, sans texte). */
export const AGING_TIER_BAR: Record<AgingTier, string> = {
  warning: "var(--ck-warning-500)",
  orange: "var(--ck-orange-500)",
  danger: "var(--ck-danger-500)",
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
  const Icon = flat ? null : value > 0 ? "trendUp" : "trendDown";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-ck-sm px-1.5 py-px text-[13px] font-medium tabular-nums",
        TONE_SOFT[tone],
        className,
      )}
    >
      {Icon ? <CkIcon name={Icon} size={13} /> : null}
      {value > 0 ? "+" : value < 0 ? "−" : "±"}
      {Math.abs(value)}
      {unit === "pp" ? " pt" : " %"}
    </span>
  );
}

/* ------------------------------------------------------------------
   10. ÉTAT VIDE — une phrase, une action. Pas d'illustration.
   ------------------------------------------------------------------ */
export function EmptyState({
  icon = "check",
  title,
  hint,
  action,
  compact = false,
}: {
  icon?: CkIconName;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-ck-md border border-dashed border-ck-line text-center",
        compact ? "gap-1 px-4 py-6" : "gap-1.5 px-6 py-10",
      )}
    >
      <span className="mb-1 flex size-8 items-center justify-center rounded-full bg-ck-sunken text-ck-subtle">
        <CkIcon name={icon} size={16} />
      </span>
      <p className="text-ck-sm font-medium text-ck-ink">{title}</p>
      {hint ? <p className="max-w-[42ch] text-ck-meta leading-5 text-ck-subtle">{hint}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   11. ERREUR — même géométrie que l'état vide, ton danger, 1 action.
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
    <div className="flex flex-col items-center justify-center gap-1.5 rounded-ck-md border border-ck-danger-line bg-ck-danger-soft px-6 py-8 text-center">
      <span className="mb-1 flex size-8 items-center justify-center rounded-full bg-ck-surface text-ck-danger">
        <CkIcon name="danger" size={16} />
      </span>
      <p className="text-ck-sm font-medium text-ck-ink">{title}</p>
      <p className="max-w-[46ch] text-ck-meta leading-5 text-ck-text">{hint}</p>
      {onRetry ? (
        <CkButton className="mt-2" icon="refresh" onClick={onRetry}>
          {retryLabel}
        </CkButton>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------
   12. SQUELETTE — une seule forme, animée par le CSS (pas de JS).
   ------------------------------------------------------------------ */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div className={cn("ck-skel", className)} style={style} aria-hidden="true" />;
}

/* ------------------------------------------------------------------
   13. BARRE DE RÉPARTITION — une seule ligne, segments proportionnels.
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
   14. LIGNE DE MÉTRIQUE — libellé / valeur alignés pour la répartition.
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

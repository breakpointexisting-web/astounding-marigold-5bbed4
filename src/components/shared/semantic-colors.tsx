import * as React from "react";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { cn } from "@/lib/utils";

/** Information roles are deliberately separate from operational statuses. */
export const INFORMATION_TYPES = [
  "vehicle",
  "client",
  "date",
  "money",
  "tool",
  "alert",
  "legal",
  "doc",
] as const;

export type InformationType = (typeof INFORMATION_TYPES)[number];

const TYPE_ICON: Record<InformationType, AppIconName> = {
  vehicle: "vehicle",
  client: "client",
  date: "calendar",
  money: "cash",
  tool: "maintenance",
  alert: "alert",
  legal: "infraction",
  doc: "document",
};

const TYPE_TILE_CLASS: Record<InformationType, string> = {
  vehicle: "bg-type-vehicle-bg text-type-vehicle-fg",
  client: "bg-type-client-bg text-type-client-fg",
  date: "bg-type-date-bg text-type-date-fg",
  money: "bg-type-money-bg text-type-money-fg",
  tool: "bg-type-tool-bg text-type-tool-fg",
  alert: "bg-type-alert-bg text-type-alert-fg",
  legal: "bg-type-legal-bg text-type-legal-fg",
  doc: "bg-type-doc-bg text-type-doc-fg",
};

/**
 * Page → information role reference. Only Dashboard, Reservations and Fleet
 * consume it in their mobile headers during this pilot; the rest is defined
 * up-front so later pages reuse the same role instead of inventing a color.
 */
export const PAGE_INFORMATION_TYPES = {
  dashboard: null,
  vehicles: "vehicle",
  reservations: "date",
  calendar: "date",
  clients: "client",
  blacklist: "alert",
  invoices: "money",
  maintenance: "tool",
  sinistres: "alert",
  infractions: "legal",
  tasrih: "legal", // Déclarations préalables
  declarations: "legal",
  settings: "doc",
  audit: "doc",
} as const satisfies Record<string, InformationType | null>;

export type PageInformationRole = Exclude<
  (typeof PAGE_INFORMATION_TYPES)[keyof typeof PAGE_INFORMATION_TYPES],
  null
>;

/** 32 px information tile; page headers use the 36 px size. */
export function TypeIcon({
  type,
  name,
  size = 32,
  label,
  className,
}: {
  type: InformationType;
  /** Optional pictogram override; the semantic color still follows `type`. */
  name?: AppIconName;
  size?: 32 | 36;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg",
        size === 36 ? "size-9" : "size-8",
        TYPE_TILE_CLASS[type],
        className,
      )}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      title={label}
    >
      <AppIcon
        name={name ?? TYPE_ICON[type]}
        size="md"
        style={{ width: 18, height: 18 }}
      />
    </span>
  );
}

export type AmountVariant = "neutral" | "positive" | "negative" | "muted";

const AMOUNT_CLASS: Record<AmountVariant, string> = {
  neutral: "text-ink",
  positive: "text-type-money-fg",
  negative: "text-type-alert-fg",
  muted: "text-faint",
};

/** Ton cockpit → classe de texte canonique (branche `value`, compatibilité). */
const AMOUNT_TONE_CLASS: Record<string, string> = {
  neutral: "text-ink",
  success: "text-success",
  danger: "text-danger",
  info: "text-info",
  warning: "text-warning",
  brand: "text-brand",
};

const AMOUNT_SIZE_CLASS: Record<"sm" | "md" | "lg", string> = {
  sm: "text-xs",
  md: "text-sm font-medium",
  lg: "text-lg font-semibold tracking-tight",
};

/**
 * Tabular financial value with a consistent semantic color.
 *
 * Composant unique (phase 3) : fusion de `shared/semantic-colors.tsx:
 * Amount` (API `variant` + enfants, utilisée par les vues) et de
 * `cockpit/ck-primitives.tsx: Amount` (API `value` + `tone` + `size`,
 * sans site d'appel — conservée pour compatibilité).
 */
export function Amount({
  variant = "neutral",
  value,
  tone = "neutral",
  size = "md",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: AmountVariant;
  /** Branche cockpit : valeur brute (« 32 544 MAD »), devise détachée. */
  value?: string;
  tone?: "neutral" | "info" | "success" | "warning" | "danger" | "brand";
  size?: "sm" | "md" | "lg";
}) {
  if (value !== undefined) {
    // Devise détachée : l'espace avant « MAD » peut être insécable
    // (U+00A0), fine insécable (U+202F, formatMAD) ou ordinaire.
    const match = value.match(/^(.*?)[\s\u00A0\u202F]*MAD$/);
    const number = match ? match[1] : value;
    const hasUnit = Boolean(match);
    return (
      <span
        className={cn(
          "inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums",
          AMOUNT_SIZE_CLASS[size],
          AMOUNT_TONE_CLASS[tone] ?? AMOUNT_TONE_CLASS.neutral,
          className,
        )}
        {...props}
      >
        {number}
        {hasUnit ? <span className="text-[length:var(--ds-currency-unit-size)] font-normal text-text-faint">MAD</span> : null}
      </span>
    );
  }
  return (
    <span
      className={cn("font-semibold tabular-nums", AMOUNT_CLASS[variant], className)}
      {...props}
    >
      {children}
    </span>
  );
}

export type CountdownState = "upcoming" | "soon" | "late";

const COUNTDOWN_CLASS: Record<CountdownState, string> = {
  upcoming: "bg-ck-success-soft text-ck-success",
  soon: "bg-ck-warning-soft text-ck-warning",
  late: "bg-ck-danger-soft text-ck-danger",
};

/** One shared presentation for future (>48 h), imminent (≤48 h) and late dates. */
export function CountdownPill({
  state,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  state: CountdownState;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold",
        COUNTDOWN_CLASS[state],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/**
 * A low-emphasis navigation action with the shared brand-link treatment.
 *
 * Composant unique (phase 3) : fusion de `shared/semantic-colors.tsx:
 * LinkAction` (API `expanded`, utilisée par les vues) et de
 * `cockpit/ck-primitives.tsx: LinkAction` (API `icon`, utilisée par le
 * cockpit) — même rendu (texte + chevron), icône paramétrable.
 */
export function LinkAction({
  children,
  className,
  expanded = false,
  icon = "chevron-right",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  expanded?: boolean;
  icon?: AppIconName;
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-brand-text transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50",
        className,
      )}
      {...props}
    >
      {children}
      <AppIcon
        name={icon}
        size="sm"
        className={cn("transition-transform", expanded && "rotate-90")}
      />
    </button>
  );
}

/* ============================================================
   <AppIcon /> — COMPOSANT UNIQUE D'ICÔNE
   ------------------------------------------------------------
   Encapsule la bibliothèque (Lucide, la plus utilisée du projet)
   derrière une API sémantique stable :

       <AppIcon name="maintenance" tone="warning" size="md" />

   Garanties du composant :
   - trait uniforme 1.75 (ICON_STROKE_WIDTH) ;
   - peinture en `currentColor` — aucune couleur dans le SVG ;
   - 4 tailles seulement : sm 16 · md 20 · lg 24 · xl 32 ;
   - ton par défaut `current` → l'icône hérite de la couleur du
     texte (boutons, liens, libellés) ;
   - `aria-hidden` par défaut : une icône est décorative tant
     qu'on ne lui donne pas de `label`.

   <AppIconPill /> ajoute la pastille arrondie 36–40 px au ton
   correspondant (cartes, statuts, listes).
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { getIconComponent, type AppIconName } from "@/components/shared/icon-registry";
import {
  ICON_SIZES,
  ICON_STROKE_WIDTH,
  PILL_SIZES,
  resolveTone,
  toneStyle,
  type IconSize,
  type IconTone,
  type PillSize,
} from "@/lib/icon-tokens";

export type { AppIconName } from "@/components/shared/icon-registry";
export type { IconTone, IconSize } from "@/lib/icon-tokens";

/**
 * Icônes directionnelles — retournées en RTL (phase 3, § 3 de la
 * spec : `chevron-left/right`, `arrow-left/right`, `arrow-up-right`,
 * `arrow-down-right`). `chevron-up/down`, `menu`, `panel` exclus ;
 * les icônes non directionnelles ne sont jamais retournées.
 * Le retournement est logique (`rtl:` = selon `dir` du document),
 * jamais appliqué à la main sur les sites d'appel.
 */
const DIRECTIONAL_ICONS: ReadonlySet<AppIconName> = new Set([
  "chevron-right",
  "chevron-left",
  "arrow-right",
  "arrow-left",
  "arrow-up-right",
  "arrow-down-right",
]);

export interface AppIconProps extends Omit<React.SVGProps<SVGSVGElement>, "ref" | "color" | "name"> {
  /** Nom sémantique du concept (cf. icon-registry.ts). */
  name: AppIconName;
  /** Ton sémantique. Par défaut `current` : hérite de la couleur du texte. */
  tone?: IconTone | string;
  /** sm 16 · md 20 · lg 24 · xl 32. */
  size?: IconSize;
  /**
   * Ton appliqué au survol / à l'activation du conteneur `.group`
   * (menu, lignes de liste cliquables). Géré en CSS, sans JS.
   */
  hoverTone?: IconTone | string;
  /**
   * Libellé accessible. S'il est absent, l'icône est décorative
   * (`aria-hidden="true"`), ce qui est le cas par défaut.
   */
  label?: string;
}

export function AppIcon({
  name,
  tone,
  hoverTone,
  size = "sm",
  label,
  className,
  style,
  ...props
}: AppIconProps) {
  const resolved = resolveTone(tone);
  const resolvedHover = hoverTone ? resolveTone(hoverTone) : undefined;
  const px = ICON_SIZES[size];

  // `createElement` (plutôt que <Icon />) : le pictogramme est une simple
  // entrée de table statique, pas un composant créé au rendu.
  return React.createElement(getIconComponent(name), {
    // Aucune couleur n'est écrite ici : `.app-icon` lit --ai-fg / --ai-fg-dark.
    // `app-icon-size-*` est un marqueur : il contient « size- », ce qui
    // neutralise le `[&_svg:not([class*='size-'])]:size-4` des boutons
    // shadcn — la taille reste pilotée par icon-tokens.ts.
    className: cn(
      "app-icon shrink-0",
      `app-icon-size-${size}`,
      DIRECTIONAL_ICONS.has(name) && "rtl:-scale-x-100",
      resolvedHover && "app-icon-hoverable",
      className,
    ),
    style: { width: px, height: px, ...toneStyle(resolved, resolvedHover), ...style },
    width: px,
    height: px,
    strokeWidth: ICON_STROKE_WIDTH,
    "aria-hidden": label ? undefined : true,
    role: label ? "img" : undefined,
    "aria-label": label,
    focusable: "false",
    ...props,
  });
}

export interface AppIconPillProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "color"> {
  name: AppIconName;
  tone?: IconTone | string;
  /** Diamètre de la pastille : sm 36 · md 38 · lg 40 px. */
  pill?: PillSize;
  /** Taille du pictogramme dans la pastille (md 20 par défaut). */
  size?: IconSize;
  label?: string;
}

/**
 * Pastille arrondie (36–40 px) portant une icône au ton du statut.
 * Usage : en-têtes de cartes, lignes de liste, statuts (flotte,
 * maintenance, réservations, factures).
 */
export function AppIconPill({
  name,
  tone = "neutral",
  pill = "md",
  size = "md",
  label,
  className,
  style,
  ...props
}: AppIconPillProps) {
  const resolved = resolveTone(tone);
  const px = PILL_SIZES[pill];

  return (
    <span
      className={cn("app-icon-pill", className)}
      style={{ ...toneStyle(resolved), width: px, height: px, ...style }}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      title={label}
      {...props}
    >
      {/* L'icône hérite de la couleur de la pastille (currentColor). */}
      <AppIcon name={name} size={size} tone="current" />
    </span>
  );
}

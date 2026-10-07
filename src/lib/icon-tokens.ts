/* ============================================================
   ICON TOKENS — SOURCE UNIQUE DE VÉRITÉ DES ICÔNES
   ------------------------------------------------------------
   Ce fichier est le SEUL endroit du projet où une couleur, une
   taille ou une épaisseur de trait d'icône est définie.

   Règles :
   - Aucune couleur d'icône n'est écrite ailleurs (ni `text-*`,
     ni `stroke="#..."`, ni `fill="#..."`).
   - Le SVG lui-même est toujours peint en `currentColor` ; la
     couleur vient du conteneur (`--ai-fg`) ou, pour le ton
     `current`, du texte parent.
   - Thème sombre : chaque ton porte une valeur `fgDark` / `bgDark`
     qui réutilise les tokens sémantiques EXISTANTS du design
     system (globals.css). Le rendu sombre est donc inchangé.
   ============================================================ */

/** Épaisseur de trait unique pour TOUTES les icônes de l'application. */
export const ICON_STROKE_WIDTH = 1.75;

/** Échelle de tailles — 4 paliers, aucun autre diamètre autorisé. */
export const ICON_SIZES = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

export type IconSize = keyof typeof ICON_SIZES;

/** Diamètres de pastille (zone tactile / surface colorée), 36 → 40 px. */
export const PILL_SIZES = {
  sm: 36,
  md: 38,
  lg: 40,
} as const;

export type PillSize = keyof typeof PILL_SIZES;

export interface IconToneTokens {
  /** Couleur de l'icône (thème clair). */
  fg: string;
  /** Fond de la pastille (thème clair). `null` = aucune pastille colorée. */
  bg: string | null;
  /** Couleur de l'icône en thème sombre — token existant, non modifié. */
  fgDark: string;
  /** Fond de pastille en thème sombre — token existant, non modifié. */
  bgDark: string | null;
}

/* ------------------------------------------------------------
   LES 6 TONS SÉMANTIQUES (couleur d'icône / fond de pastille)
   ------------------------------------------------------------ */
export const ICON_TONES = {
  /** Hérite de la couleur du texte parent — boutons, liens, libellés. */
  current: {
    fg: "currentColor",
    bg: null,
    fgDark: "currentColor",
    bgDark: null,
  },
  /** Menu au repos, icônes secondaires, métadonnées. */
  neutral: {
    fg: "#78716C",
    bg: null,
    fgDark: "var(--text-faint)",
    bgDark: null,
  },
  /** Menu actif, survol, actions principales, identité. */
  brand: {
    fg: "#0F2342",
    bg: "#EFF6FF",
    fgDark: "var(--brand-text)",
    bgDark: "var(--brand-bg)",
  },
  /** Terminé, disponible, payé, signé. */
  success: {
    fg: "#1E8E5A",
    bg: "#E8F7EF",
    fgDark: "var(--success-text)",
    bgDark: "var(--success-bg)",
  },
  /** En attente, échéance proche, en cours. */
  warning: {
    fg: "#8A5A00",
    bg: "#FFF8E1",
    fgDark: "var(--warning-strong)",
    bgDark: "var(--warning-bg)",
  },
  /** Planifié, loué, information. */
  info: {
    fg: "#2563EB",
    bg: "#EAF2FF",
    fgDark: "var(--info-text)",
    bgDark: "var(--info-bg)",
  },
  /** Erreur, retard, réparation, impayé, blacklist. */
  danger: {
    fg: "#C62828",
    bg: "#FDECEC",
    fgDark: "var(--danger-text)",
    bgDark: "var(--danger-bg)",
  },
} as const satisfies Record<string, IconToneTokens>;

export type IconTone = keyof typeof ICON_TONES;

/* ------------------------------------------------------------
   Alias historiques → les 6 tons officiels.
   Les vues n'ont plus le droit d'inventer un ton : tout passe par
   cette table (amber, teal, violet, admin… disparaissent).
   ------------------------------------------------------------ */
export const TONE_ALIASES: Record<string, IconTone> = {
  default: "neutral",
  muted: "neutral",
  secondary: "neutral",
  amber: "warning",
  pending: "warning",
  teal: "info",
  violet: "info",
  scheduled: "info",
  rented: "info",
  admin: "brand",
  primary: "brand",
  destructive: "danger",
  error: "danger",
  overdue: "danger",
  done: "success",
  available: "success",
};

/** Normalise n'importe quel nom de ton vers l'un des 6 tons officiels. */
export function resolveTone(tone?: string | null): IconTone {
  if (!tone) return "current";
  if (tone in ICON_TONES) return tone as IconTone;
  return TONE_ALIASES[tone] ?? "neutral";
}

/**
 * Variables CSS d'un ton, à poser sur l'élément.
 * `.app-icon` / `.app-icon-pill` (globals.css) les consomment ; aucune
 * couleur n'est donc écrite dans la feuille de style.
 */
export function toneStyle(tone: IconTone, hoverTone?: IconTone): React.CSSProperties {
  const t = ICON_TONES[tone];
  const style: Record<string, string> = {
    "--ai-fg": t.fg,
    "--ai-fg-dark": t.fgDark,
    "--ai-bg": t.bg ?? "transparent",
    "--ai-bg-dark": t.bgDark ?? "transparent",
  };
  if (hoverTone) {
    const h = ICON_TONES[hoverTone];
    style["--ai-fg-hover"] = h.fg;
    style["--ai-fg-hover-dark"] = h.fgDark;
  }
  return style as React.CSSProperties;
}

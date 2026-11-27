/* Central icon tokens for the Ahmed Red Cars design system. */
import type React from "react";

export const ICON_STROKE_WIDTH = 1.75;
export const ICON_SIZES = { sm: 16, md: 20, lg: 24, xl: 32 } as const;
export type IconSize = keyof typeof ICON_SIZES;
export const PILL_SIZES = { sm: 36, md: 38, lg: 40 } as const;
export type PillSize = keyof typeof PILL_SIZES;

export interface IconToneTokens { fg: string; bg: string | null; fgDark: string; bgDark: string | null; }
export const ICON_TONES = {
  // Une tuile d'icône porte le TON de l'information, jamais une couleur
  // décorative : neutre = gris, et seuls les quatre états sémantiques
  // (succès, avertissement, information, erreur) reçoivent une teinte.
  current: { fg: "currentColor", bg: null, fgDark: "currentColor", bgDark: null },
  neutral: { fg: "var(--text-subtitle)", bg: "var(--surface-subtle)", fgDark: "var(--ck-muted)", bgDark: "var(--ck-raised)" },
  brand: { fg: "var(--brand-text)", bg: "var(--brand-soft)", fgDark: "var(--ck-brand-ink)", bgDark: "var(--ck-brand-soft)" },
  success: { fg: "var(--success-text)", bg: "var(--success-bg)", fgDark: "var(--ck-success)", bgDark: "var(--ck-success-soft)" },
  warning: { fg: "var(--warning-text)", bg: "var(--warning-bg)", fgDark: "var(--ck-warning)", bgDark: "var(--ck-warning-soft)" },
  info: { fg: "var(--info-text)", bg: "var(--info-bg)", fgDark: "var(--ck-info)", bgDark: "var(--ck-info-soft)" },
  danger: { fg: "var(--danger-text)", bg: "var(--danger-bg)", fgDark: "var(--ck-danger)", bgDark: "var(--ck-danger-soft)" },
} as const satisfies Record<string, IconToneTokens>;
export type IconTone = keyof typeof ICON_TONES;
export const TONE_ALIASES: Record<string, IconTone> = {
  default: "neutral", muted: "neutral", secondary: "neutral", amber: "warning", pending: "warning", teal: "info", violet: "info", scheduled: "info", rented: "info", admin: "brand", primary: "brand", destructive: "danger", error: "danger", overdue: "danger", done: "success", available: "success",
};

/* Resolve a tone string to an IconTone key, using aliases as fallback. */
export function resolveTone(tone?: string | null): IconTone {
  if (!tone) return "current";
  if (tone in ICON_TONES) return tone as IconTone;
  return TONE_ALIASES[tone] ?? "neutral";
}

/* Derive CSS custom properties from a resolved tone. */
export function toneStyle(tone: IconTone, hoverTone?: IconTone): React.CSSProperties {
  const t = ICON_TONES[tone];
  const style: Record<string, string> = { "--ai-fg": t.fg, "--ai-fg-dark": t.fgDark, "--ai-bg": t.bg ?? "transparent", "--ai-bg-dark": t.bgDark ?? "transparent" };
  if (hoverTone) { const h = ICON_TONES[hoverTone]; style["--ai-fg-hover"] = h.fg; style["--ai-fg-hover-dark"] = h.fgDark; }
  return style as React.CSSProperties;
}

/* --- NEW: Safe tone helpers that never throw at build time --- */

/* Read the BG value from the tone, falling back to surface-subtle. */
function safeToneBg(tone: string): string {
  try {
    const resolved = resolveTone(tone);
    const bg = ICON_TONES[resolved].bg;
    return bg ?? "var(--surface-subtle)";
  } catch {
    return "var(--surface-subtle)";
  }
}

/* Read the FG value from the tone, falling back to text-subtle. */
function safeToneFg(tone: string): string {
  try {
    const resolved = resolveTone(tone);
    const fg = ICON_TONES[resolved].fg;
    return fg ?? "var(--text-subtitle)";
  } catch {
    return "var(--text-subtitle)";
  }
}

/* Bar background CSS value for a tone name. */
export function toneBarBg(tone: string): string {
  return safeToneBg(tone);
}

/* Dot background CSS value for a tone name. */
export function toneDotBg(tone: string): string {
  return safeToneBg(tone);
}

/* Text color CSS value for a tone name. */
export function toneFg(tone: string): string {
  return safeToneFg(tone);
}

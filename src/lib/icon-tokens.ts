/* Central icon tokens for the Ahmed Red Cars design system. */
import type React from "react";

export const ICON_STROKE_WIDTH = 1.75;
export const ICON_SIZES = { sm: 16, md: 20, lg: 24, xl: 32 } as const;
export type IconSize = keyof typeof ICON_SIZES;
export const PILL_SIZES = { sm: 36, md: 38, lg: 40 } as const;
export type PillSize = keyof typeof PILL_SIZES;

export interface IconToneTokens { fg: string; bg: string | null; fgDark: string; bgDark: string | null; }
export const ICON_TONES = {
  current: { fg: "currentColor", bg: null, fgDark: "currentColor", bgDark: null },
  neutral: { fg: "#94A3B8", bg: null, fgDark: "#94A3B8", bgDark: null },
  brand: { fg: "#2563EB", bg: "#EFF6FF", fgDark: "#FFFFFF", bgDark: "#1E3A8A" },
  success: { fg: "#2563EB", bg: "#EFF6FF", fgDark: "#2563EB", bgDark: "#EFF6FF" },
  warning: { fg: "#2563EB", bg: "#EFF6FF", fgDark: "#2563EB", bgDark: "#EFF6FF" },
  info: { fg: "#2563EB", bg: "#EFF6FF", fgDark: "#2563EB", bgDark: "#EFF6FF" },
  danger: { fg: "#0F172A", bg: "#F1F5F9", fgDark: "#0F172A", bgDark: "#F1F5F9" },
} as const satisfies Record<string, IconToneTokens>;
export type IconTone = keyof typeof ICON_TONES;
export const TONE_ALIASES: Record<string, IconTone> = {
  default: "neutral", muted: "neutral", secondary: "neutral", amber: "warning", pending: "warning", teal: "info", violet: "info", scheduled: "info", rented: "info", admin: "brand", primary: "brand", destructive: "danger", error: "danger", overdue: "danger", done: "success", available: "success",
};
export function resolveTone(tone?: string | null): IconTone {
  if (!tone) return "current";
  if (tone in ICON_TONES) return tone as IconTone;
  return TONE_ALIASES[tone] ?? "neutral";
}
export function toneStyle(tone: IconTone, hoverTone?: IconTone): React.CSSProperties {
  const t = ICON_TONES[tone];
  const style: Record<string, string> = { "--ai-fg": t.fg, "--ai-fg-dark": t.fgDark, "--ai-bg": t.bg ?? "transparent", "--ai-bg-dark": t.bgDark ?? "transparent" };
  if (hoverTone) { const h = ICON_TONES[hoverTone]; style["--ai-fg-hover"] = h.fg; style["--ai-fg-hover-dark"] = h.fgDark; }
  return style as React.CSSProperties;
}

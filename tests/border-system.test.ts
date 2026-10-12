import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const component = (file: string) =>
  readFileSync(resolve(process.cwd(), `src/components/ui/${file}`), "utf8");

type RGB = [number, number, number];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = [r, g, b].map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  ) as RGB;
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("tokens et application globale des bordures", () => {
  it("centralise les valeurs demandées et leurs alias historiques", () => {
    for (const token of [
      "--border-default: #CBD5E1",
      "--border-strong: #94A3B8",
      "--border-focus: #2563EB",
      "--border-on-brand: rgba(255, 255, 255, 0.55)",
      "--border-error: #DC2626",
      "--border-hover: var(--border-strong)",
      "--focus-ring: 0 0 0 3px rgba(37, 99, 235, 0.15)",
      "--shadow-field: 0 1px 2px rgba(15, 23, 42, 0.06)",
      "--page-bg: #F8FAFC",
      "--border-width: 1.5px",
      "--surface-disabled: #F1F5F9",
      "--border-disabled: #E2E8F0",
    ]) {
      expect(css).toContain(token);
    }
    expect(css).toContain("--th-app: var(--page-bg)");
    expect(css).toContain("--th-line: var(--border-default)");
    expect(css).toContain("--th-line-strong: var(--border-strong)");
    expect(css).toContain("--separator: var(--border-default)");
    expect(css).toContain("--ring: var(--border-focus)");
    expect(css).toContain("--border-default: #334155");
    expect(css).toContain("--border-strong: #475569");
  });

  it("branche les composants partagés Input, Textarea, Select, Button, Card et Badge", () => {
    expect(component("input.tsx")).toContain("border-border-strong");
    expect(component("input.tsx")).toContain("shadow-(--shadow-field)");
    expect(component("textarea.tsx")).toContain("border-border-strong");
    expect(component("select.tsx")).toContain("border-border-strong");
    expect(component("button.tsx")).toContain("border border-border-default");
    expect(component("card.tsx")).toContain("border border-border-default");
    expect(component("card.tsx")).toContain("shadow-(--shadow-field)");
    expect(component("badge.tsx")).toContain("border border-border-default");
    expect(component("checkbox.tsx")).toContain("border-border-strong");
    expect(component("checkbox.tsx")).toContain("aria-invalid:border-border-error");
    expect(component("radio-group.tsx")).toContain("border-border-strong");
    expect(component("radio-group.tsx")).toContain("aria-invalid:border-border-error");
    expect(css).toContain('[data-slot="checkbox"], [data-slot="radio-group-item"])[aria-invalid="true"]');
  });

  it("pose des filets sur les surfaces partagées et garde 1,5 px sur mobile", () => {
    for (const slot of [
      "dialog-content",
      "alert-dialog-content",
      "sheet-content",
      "drawer-content",
      "popover-content",
      "hover-card-content",
      "dropdown-menu-content",
      "context-menu-content",
      "menubar-content",
      "select-content",
      "table-container",
    ]) {
      expect(css).toContain(`[data-slot=\"${slot}\"]`);
    }
    expect(css).toMatch(/:where\(\.border:not\(\.border-0\):not\(\.border-2\)/);
    expect(css).toContain('[data-slot="sheet-content"][data-side="bottom"]');
    expect(css).toContain('[data-slot="drawer-content"][data-vaul-drawer-direction="bottom"]');
    expect(component("sheet.tsx")).toContain("data-side={side}");
    expect(css).toContain("border-block-start: var(--border-width) solid var(--separator)");
    expect(css).toContain(".status-chip[data-active]");
    expect(css).toContain("[data-slot=\"card\"][data-selected=\"true\"]");
  });

  it("documente la limite WCAG des hex demandés et fournit une variante à contraste renforcé", () => {
    // Les valeurs exactes demandées ne peuvent pas atteindre 3:1 sur blanc.
    // Le focus, lui, atteint le seuil ; le mode prefers-contrast: more
    // augmente les contours neutres pour les personnes qui le demandent.
    expect(contrast("#CBD5E1", "#FFFFFF")).toBeCloseTo(1.48, 1);
    expect(contrast("#94A3B8", "#FFFFFF")).toBeCloseTo(2.56, 1);
    expect(contrast("#2563EB", "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(css).toContain("@media (prefers-contrast: more)");
    for (const surface of ["#FFFFFF", "#F8FAFC", "#F5F5F5"]) {
      expect(contrast("#64748B", surface)).toBeGreaterThanOrEqual(3);
      expect(contrast("#475569", surface)).toBeGreaterThanOrEqual(3);
    }
    for (const surface of ["#0B0F19", "#121826", "#1A2233", "#222B3F"]) {
      expect(contrast("#94A3B8", surface)).toBeGreaterThanOrEqual(3);
      expect(contrast("#CBD5E1", surface)).toBeGreaterThanOrEqual(3);
    }
  });
});

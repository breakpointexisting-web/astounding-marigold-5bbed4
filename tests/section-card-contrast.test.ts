import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const sections = read("src/app/section-palettes.css");
const shell = read("src/app/command-shell.css");
const signature = read("src/app/signature-atelier.css");
const registers = read("src/app/register-harmonization.css");

type RGB = [number, number, number];
function rgb(hex: string): RGB {
  const value = hex.slice(1);
  const expanded = value.length === 3 ? [...value].map(c => c + c).join("") : value;
  return [0, 2, 4].map(i => parseInt(expanded.slice(i, i + 2), 16)) as RGB;
}
function mix(base: RGB, overlay: RGB, opacity: number): RGB {
  return base.map((value, i) => value * (1 - opacity) + overlay[i] * opacity) as RGB;
}
function luminance(color: RGB) {
  const values = color.map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a: RGB, b: RGB) {
  const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (values[1] + 0.05) / (values[0] + 0.05);
}
function variable(source: string, name: string): string {
  const match = source.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{3,6})\\b`, "i"));
  if (!match) throw new Error(`Missing hex value for --${name}`);
  return match[1];
}
function pixels(file: string) {
  const matches = [...read(file).matchAll(/fill="(#[0-9a-f]{6})" opacity="([\d.]+)"/gi)];
  if (!matches.length) throw new Error(`No pixels in ${file}`);
  return matches.map(match => ({ color: rgb(match[1]), opacity: Number(match[2]) }));
}
function metricColors(dark: boolean) {
  return registers.split("\n")
    .filter(line => line.includes(".workspace-metric[data-tone=") && line.includes(".workspace-metric-value") && line.startsWith(dark ? ":is(.midnight,.dark)" : ".workspace-metric"))
    .map(line => line.match(/color:\s*(#[0-9a-f]{6})/i)?.[1])
    .filter((value): value is string => !!value);
}

describe("contraste des cartes de section", () => {
  const accents = [...sections.matchAll(/--section-effect-accent:\s*(#[0-9a-f]{6})/gi)].map(match => rgb(match[1]));
  const paperShares = [...sections.matchAll(/--section-card-surface:color-mix\(in srgb,var\(--dispatch-paper\)\s+(\d+)%/g)].map(match => Number(match[1]) / 100);
  for (const theme of ["light", "dark"] as const) {
    it(`maintient 4,5:1 pour les libellés et statuts sur chaque motif en ${theme}`, () => {
      const dark = theme === "dark";
      const paper = rgb(variable(dark ? shell : signature, "dispatch-paper"));
      const muted = variable(dark ? shell : sections, "dispatch-muted");
      const ink = variable(dark ? shell : signature, "dispatch-ink");
      const colors = [muted, ink, ...metricColors(dark)];
      if (dark) colors.push(variable(sections, "danger"), variable(sections, "warning-text"));
      expect(variable(dark ? shell : sections, "text-subtitle")).toBe(muted);
      expect(sections).toContain(`/studio/workspace-pixels-${dark ? "dark" : "light"}.svg`);
      expect(accents).toHaveLength(3);
      expect(paperShares).toHaveLength(2);
      expect(metricColors(dark)).toHaveLength(4);
      for (const accent of accents) for (const paperShare of paperShares) {
        const surface = mix(paper, accent, 1 - paperShare);
        for (const pixel of pixels(`public/studio/workspace-pixels${dark ? "-dark" : "-light"}.svg`)) {
          const background = mix(surface, pixel.color, pixel.opacity);
          for (const color of colors) {
            expect(contrast(rgb(color), background), `${theme}: ${color} on ${background.map(Math.round).join(",")}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });
  }
});

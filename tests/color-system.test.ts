import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MAINTENANCE_STATUS, RESERVATION_STATUS, VEHICLE_STATUS } from "@/lib/constants";
import { urgencyClass } from "@/lib/format";
import { INFORMATION_TYPES, PAGE_INFORMATION_TYPES } from "@/components/shared/semantic-colors";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const css = read("src/app/globals.css");
const values = css.replace(/\/\*[\s\S]*?\*\//g, "");
const darkAt = values.search(/^\.dark \{/m);
const lightCss = values.slice(0, darkAt);
const darkCss = values.slice(darkAt);
const tokenCss = read("src/app/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
function oklchToHex(l: number, c: number, h: number): string {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.2914855480 * b;
  const L3 = l_ ** 3, M3 = m_ ** 3, S3 = s_ ** 3;
  const lin = [
    +4.0767416621 * L3 - 3.3077115913 * M3 + 0.2309699292 * S3,
    -1.2684380046 * L3 + 2.6097574011 * M3 - 0.3413193965 * S3,
    -0.0041960863 * L3 - 0.7034186147 * M3 + 1.7076147010 * S3,
  ];
  const srgb = lin.map((v) => {
    const clamped = Math.max(0, Math.min(1, v));
    const gamma = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.round(gamma * 255).toString(16).padStart(2, "0");
  });
  return `#${srgb.join("")}`.toUpperCase();
}

function token(scope: string, name: string, depth = 0): string {
  if (depth > 8) throw new Error(`Cycle de résolution pour --${name}`);
  const re = new RegExp(`--${name}:\\s*([^;]+);`, "i");
  const match = scope.match(re) ?? tokenCss.match(re);
  if (!match) throw new Error(`Token --${name} introuvable`);
  const raw = match[1].trim();
  const hex = raw.match(/^(#[0-9a-f]{6})\b/i);
  if (hex) return hex[1].toUpperCase();
  const varRef = raw.match(/^var\(--([a-z0-9-]+)\)/i);
  if (varRef) return token(scope, varRef[1], depth + 1);
  const oklch = raw.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/i);
  if (oklch) return oklchToHex(Number(oklch[1]), Number(oklch[2]), Number(oklch[3]));
  throw new Error(`Format non supporté pour --${name}: ${raw}`);
}
const L = (name: string) => token(lightCss, name);
const D = (name: string) => {
  expect(darkCss).toMatch(new RegExp(`--${name}:\\s*var\\(--dark-role-${name}\\)`));
  return token(tokenCss, `dark-role-${name}`);
};

type RGB = [number, number, number];
function rgb(hex: string): RGB {
  const s = hex.slice(1);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
}
function luminance(hex: string) {
  const c = rgb(hex).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(fg: string, bg: string) {
  const a = luminance(fg), b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const types = ["vehicle", "client", "date", "money", "tool", "alert", "legal", "doc"] as const;
function sources() {
  const root = resolve(process.cwd(), "src");
  return readdirSync(root, { recursive: true }).map(String).filter((p) => /\.(tsx|ts|css)$/.test(p))
    .map((p) => ({ file: `src/${p}`, content: readFileSync(resolve(root, p), "utf8") }));
}

describe("système de couleurs sémantique", () => {
  it("reflète la palette Premium Clarity réellement utilisée", () => {
    expect(L("brand")).toBe("#8E1B2B");
    expect(L("brand-hover")).toBe("#7A1624");
    expect(L("primary")).toBe(L("brand"));
    expect(L("th-brand")).toBe(L("brand"));
    expect(L("th-danger")).toBe("#B42318");
    expect(L("th-danger")).not.toBe(L("brand"));
    expect(L("surface-card")).toBe("#FFFFFF");
    expect(L("surface-canvas")).toBe("#F7F6F2");
    expect(L("surface-subtle")).toBe("#F1F3F6");
    expect(L("border")).toBe(L("th-line"));
    expect(L("line-strong")).toBe(L("th-line-strong"));
    expect(L("text-title")).toBe(L("ink"));
    expect(L("th-success")).toBe("#067647");
    expect(L("th-warning")).toBe("#B54708");
    expect(L("th-info")).toBe("#175CD3");
    expect(L("success-bg")).toBe(L("th-success-soft"));
    expect(L("warning-bg")).toBe(L("th-warning-soft"));
    expect(L("danger-bg")).toBe(L("th-danger-soft"));
    expect(L("info-bg")).toBe(L("th-info-soft"));
    expect(css).toContain("--text-page: var(--type-h3);");
    expect(css).toContain("--text-section: var(--type-h4);");
    expect(css).toContain("--text-card: var(--type-h5);");
    expect(css).toMatch(/--control-h:\s*44px/);
    expect(css).toMatch(/--button-h:\s*44px/);
    expect(css).toMatch(/--radius-card:\s*1rem/);
    expect(css).toMatch(/--radius-modal:\s*1rem/);
    expect(D("th-app")).toBe("#0C0E12");
    expect(luminance(D("th-app"))).toBeLessThan(luminance(D("th-surface")));
    expect(luminance(D("th-surface"))).toBeLessThan(luminance(D("th-raised")));
  });

  it("garde un contraste AA sur les paires texte / surface claires", () => {
    const pairs: [string, string, string][] = [
      ["encre / carte", L("ink"), L("surface-card")], ["encre / canevas", L("ink"), L("surface-canvas")],
      ["encre / zone creusée", L("ink"), L("surface-subtle")], ["texte / carte", L("text-body"), L("surface-card")],
      ["sous-titre / carte", L("text-subtitle"), L("surface-card")], ["métadonnées / carte", L("text-meta"), L("surface-card")],
      ["métadonnées / canevas", L("text-meta"), L("surface-canvas")], ["brand-text / carte", L("brand-text"), L("surface-card")],
      ["brand-text / lavis", L("brand-text"), L("brand-soft")], ["blanc / marque", L("brand-foreground"), L("brand")],
      ["blanc / survol marque", L("brand-foreground"), L("brand-hover")], ["succès / fond", L("th-success"), L("th-success-soft")],
      ["alerte / fond", L("th-warning"), L("th-warning-soft")], ["danger / fond", L("th-danger"), L("th-danger-soft")],
      ["info / fond", L("th-info"), L("th-info-soft")], ["plaque neutre", L("th-plate-text"), L("th-plate-bg")],
    ];
    for (const [label, fg, bg] of pairs) expect(contrast(fg, bg), label).toBeGreaterThanOrEqual(4.5);
  });

  it("garde un contraste AA sur les paires sémantiques du thème sombre", () => {
    const pairs = [["encre", "th-ink", "th-surface"], ["encre / canevas", "th-ink", "th-app"],
      ["encre / élevé", "th-ink", "th-raised"], ["secondaire", "th-muted", "th-surface"],
      ["marque", "th-brand-text", "th-surface"], ["succès", "th-success", "th-success-soft"],
      ["alerte", "th-warning", "th-warning-soft"], ["danger", "th-danger", "th-danger-soft"],
      ["info", "th-info", "th-info-soft"]] as const;
    for (const [label, fg, bg] of pairs) expect(contrast(D(fg), D(bg)), label).toBeGreaterThanOrEqual(4.5);
  });

  it("déclare les huit rôles d'information et leurs tokens clair / sombre", () => {
    expect(INFORMATION_TYPES).toEqual(types);
    for (const type of types) {
      for (const mode of [L, D]) { mode(`type-${type}-fg`); mode(`type-${type}-bg`); }
      expect(css).toContain(`--color-type-${type}-fg: var(--type-${type}-fg)`);
      expect(css).toContain(`--color-type-${type}-bg: var(--type-${type}-bg)`);
      expect(contrast(L(`type-${type}-fg`), L(`type-${type}-bg`))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(D(`type-${type}-fg`), D(`type-${type}-bg`))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("exclut les anciennes palettes et les effets de verre du thème", () => {
    // Exception : ancienne couleur dans une règle CSS obsolète, écrasée par
    // une règle plus récente de l'en-tête de connexion.
    const painted = values.replace(/\.login-hero-eyebrow span \{[^}]*#D52832[^}]*\}/, "");
    expect(painted).not.toMatch(/#D52832|#B91F29|#2563EB|#1D4ED8|#E8F0FE|#D90429|#B8001F/i);
    expect(values).not.toMatch(/backdrop-filter/i);
    const cold = /(?<![\w-])(bg|text|border|ring|divide|from|via|to|fill|stroke|placeholder|shadow|decoration|outline)-(slate|gray|zinc)-\d{2,3}/;
    expect(sources().filter(({ content }) => cold.test(content))).toEqual([]);
    const warm = /#F9F8F6|#FAFAF9|#F5F5F4|#EFEEEA|#E7E5E4|#D6D3D1|#A8A29E|#78716C|#57534E|#44403C|#1C1917|#0F2342/i;
    const ui = sources().filter(({ file }) => !file.startsWith("src/app/api/") && file !== "src/lib/sinistres/pdf-base.ts");
    expect(ui.filter(({ file, content }) => file.endsWith("globals.css") ? false : warm.test(content.replace(/dark:[^\s"']+/g, "")))).toEqual([]);
    expect(sources().filter(({ content }) => /#b5122b|#c41230|#a40f27|#981024|#7f0d1e|#d85062|#c23346|#fdf0f0|#f3c9cf/i.test(content))).toEqual([]);
  });

  it("conserve la hiérarchie des surfaces et des états", () => {
    const card = read("src/components/ui/card.tsx"), tabs = read("src/components/ui/tabs.tsx");
    const header = read("src/components/shared/app-header.tsx"), reservations = read("src/components/views/reservations-view.tsx");
    expect(card).toContain("border border-border"); expect(card).toContain("rounded-card");
    expect(tabs).toContain("bg-surface-hover"); expect(tabs).toMatch(/data-\[state=active\]:bg-surface-card/);
    expect(tabs).toMatch(/data-\[state=active\]:text-text-title/); expect(tabs).toMatch(/data-\[state=active\]:shadow/);
    expect(reservations).toContain('useState<string>("all")');
    expect(reservations).toContain("selected: statusFilter === key");
    expect(header).toContain("<WorkspacePageHeader");
    expect(read("src/app/register-harmonization.css")).toMatch(/\.workspace-page-header\s*\{[^}]*border-block-end: 1px solid var\(--dispatch-line\)/);
    expect(header).not.toMatch(/backdrop-blur|bg-gradient-to-/);
    expect(read("src/components/ui/button.tsx")).toContain("border-line-strong");
  });

  it("conserve les rôles visuels des pages et les tuiles mobiles", () => {
    expect(PAGE_INFORMATION_TYPES).toEqual({ dashboard: null, vehicles: "vehicle", reservations: "date", calendar: "date", clients: "client", blacklist: "alert", invoices: "money", maintenance: "tool", sinistres: "alert", infractions: "legal", tasrih: "legal", declarations: "legal", settings: "doc", audit: "doc" });
    for (const [view, category] of [["fleet-management", "fleet"], ["reservations", "reservations"], ["clients", "clients"]]) {
      const workspace = read(`src/components/views/${view}-view.tsx`);
      expect(workspace).toContain("<WorkspacePageHeader");
      expect(workspace).toContain(`workspace.category.${category}`);
      expect(workspace).toContain("<WorkspaceMetricStrip");
    }
    expect(read("src/components/views/dashboard-view.tsx")).not.toContain("typeIcon=");
  });

  it("garde le sens des statuts et des couleurs de la flotte", () => {
    expect(VEHICLE_STATUS.available.color).toBe("tone-available"); expect(VEHICLE_STATUS.rented.color).toBe("tone-info");
    expect(VEHICLE_STATUS.maintenance.color).toBe("tone-warning"); expect(VEHICLE_STATUS.reserved.color).toBe("tone-violet");
    expect(VEHICLE_STATUS.out_of_service.color).toBe("tone-slate");
    expect(RESERVATION_STATUS.confirmed.color).toBe("tone-violet"); expect(RESERVATION_STATUS.pending.color).toBe("tone-warning");
    expect(RESERVATION_STATUS.active.color).toBe("tone-info"); expect(RESERVATION_STATUS.completed.color).toBe("tone-success");
    expect(RESERVATION_STATUS.cancelled.color).toBe("tone-neutral"); expect(RESERVATION_STATUS.no_show.color).toBe("tone-danger");
    expect(MAINTENANCE_STATUS.scheduled.color).toBe("tone-warning"); expect(MAINTENANCE_STATUS.in_progress.color).toBe("tone-info");
    expect(MAINTENANCE_STATUS.completed.color).toBe("tone-success"); expect(MAINTENANCE_STATUS.cancelled.color).toBe("tone-neutral");
    expect(urgencyClass(-1)).toBe("tone-danger"); expect(urgencyClass(0)).toBe("tone-warning");
    expect(urgencyClass(7)).toBe("tone-warning"); expect(urgencyClass(8)).toBe("tone-info");
    expect(urgencyClass(30)).toBe("tone-info"); expect(urgencyClass(31)).toBe("tone-neutral"); expect(urgencyClass(null)).toBe("tone-neutral");
  });
});

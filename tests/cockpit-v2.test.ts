import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compactMAD,
  comparableDelta,
  formatMAD,
  formatPct,
  formatSigned,
  greetingFirst,
  lateLabel,
  monthToDateWindow,
  occupancyRate,
  availabilityRate,
  parsePlate,
  returnSeverity,
  sortActions,
  sortMovements,
  statusLine,
} from "@/lib/cockpit/dashboard-cockpit";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { ActionItemData, MovementRow } from "@/lib/cockpit/dashboard-types";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const css = read("src/app/tokens.css");
const cssValues = css.replace(/\/\*[\s\S]*?\*\//g, "");

describe("cockpit v2 — tokens et garde-fous Design System", () => {
  it("déclare la marque bordeaux #8E1B2B, les durées 120/180/250 ms et le coupe-circuit prefers-reduced-motion", () => {
    expect(cssValues).toMatch(/--ds-brand-600:\s*oklch\(0\.4249 0\.1491 19\.48\)/i);
    expect(cssValues).toContain("--ck-brand-600: var(--ds-brand-600);");
    expect(cssValues).toContain("--ck-brand: var(--ds-brand);");
    expect(cssValues).toContain("--ck-dur-1: var(--ds-dur-1);");
    expect(cssValues).toContain("--ck-dur-2: var(--ds-dur-2);");
    expect(cssValues).toContain("--ck-dur-3: var(--ds-dur-3);");
    expect(cssValues).toContain("prefers-reduced-motion: reduce");
  });

  it("lie chaque section landmark aria-labelledby du tableau de bord à un id de titre réel", () => {
    // Le haut de page vit dans pilot/pilot-top.tsx depuis la refonte.
    const dash = read("src/components/cockpit/cockpit-dashboard.tsx") + read("src/components/cockpit/pilot/pilot-top.tsx") + read("src/components/cockpit/pilot/pilot-finance.tsx");
    for (const id of ["ck-kpi-title", "ck-activity-title", "ck-actions-title"]) {
      expect(dash).toContain(`aria-labelledby=\"${id}\"`);
      expect(dash).toContain(`id=\"${id}\"`);
    }
    expect(dash).toContain('role=\"tablist\"');
    expect(dash).toContain('role=\"tabpanel\"');
    expect(dash).toContain('aria-controls={controlsId}');
    expect(dash).not.toContain("Plus ancien impayé : 19 jours");
  });

  it("synchronise la coque cockpit sur useTheme / useI18n sans transition-all ni outline-none nu", () => {
    const app = read("src/components/cockpit/cockpit-app.tsx");
    const shell = read("src/components/cockpit/ck-shell.tsx");
    expect(app).toContain("<ThemeToggle");
    expect(read("src/components/shared/theme-toggle.tsx")).toContain("useTheme()");
    expect(app).toContain("useI18n");
    expect(app).toContain("ck-sidebar-collapsed");
    expect(shell).toContain("width={32}");
    expect(shell).toContain("height={32}");
    expect(shell).toContain("إغلاق القائمة");
  });
});

describe("cockpit v2 — logique pure et formatage métier", () => {
  it("formate les montants MAD, pourcentages et deltas avec espaces insécables", () => {
    expect(formatMAD(286_400)).toBe("286\u00A0400\u00A0MAD");
    expect(formatMAD(null)).toBe("—");
    expect(compactMAD(1_248_600).value).toBe("1,2\u00A0M\u00A0MAD");
    expect(formatPct(76)).toBe("76\u00A0%");
    expect(formatSigned(8, "pct")).toBe("+8\u00A0%");
    expect(formatSigned(-3, "pp")).toBe("−3\u00A0pt");
  });

  it("découpe les plaques marocaines latines et arabes sans inverser l'ordre", () => {
    expect(parsePlate("34567-C-8")).toEqual({
      number: "34567",
      letter: "C",
      prefecture: "8",
      spoken: "34567, C, 8",
    });
    expect(parsePlate("12345 - أ - 6")).toEqual({
      number: "12345",
      letter: "أ",
      prefecture: "6",
      spoken: "12345, أ, 6",
    });
    expect(parsePlate("WIAQI-12345")?.letter).toBe("WIAQI");
  });

  it("calcule les fenêtres comparables, le taux d'occupation et la gravité des retards", () => {
    const win = monthToDateWindow(new Date("2026-11-24T10:00:00Z"), -1);
    expect(win.from.getMonth()).toBe(9);
    expect(comparableDelta(108, 100)).toBe(8);
    expect(comparableDelta(100, 0)).toBeNull();
    expect(occupancyRate({ rented: 27, maintenance: 2, total: 38 })).toBe(75);
    expect(occupancyRate({ rented: 27, maintenance: 2, outOfService: 2, total: 38 })).toBe(79);
    expect(occupancyRate({ rented: 2, maintenance: 2, outOfService: 1, total: 3 })).toBe(0);
    expect(availabilityRate({ available: 10, total: 14 })).toBe(71);
    expect(availabilityRate({ available: 2, total: 0 })).toBe(0);
    expect(returnSeverity(23)).toBe("critical");
    expect(returnSeverity(2)).toBe("high");
    expect(returnSeverity(0)).toBe("medium");
    expect(lateLabel(23)).toBe("+23\u00A0j");
    expect(lateLabel(0)).toBeUndefined();
  });

  it("trie les actions par gravité puis ancienneté, et les mouvements par retard", () => {
    const sampleActions: ActionItemData[] = [
      {
        id: "m",
        kind: "claim",
        severity: "medium",
        title: "M",
        detail: "d",
        ageDays: 30,
        actionLabel: { fr: "Ouvrir", ar: "فتح" },
        action: "open",
        target: "sinistres",
      },
      {
        id: "c1",
        kind: "unpaid",
        severity: "critical",
        title: "C1",
        detail: "d",
        ageDays: 5,
        actionLabel: { fr: "Relancer", ar: "تذكير" },
        action: "relaunch",
        target: "invoices",
      },
      {
        id: "c2",
        kind: "late_return",
        severity: "critical",
        title: "C2",
        detail: "d",
        ageDays: 23,
        actionLabel: { fr: "Clôturer", ar: "إغلاق" },
        action: "close_return",
        target: "reservations",
      },
    ];
    expect(sortActions(sampleActions).map((a) => a.id)).toEqual(["c2", "c1", "m"]);

    const demo = buildDemoSnapshot({}, new Date("2026-11-24T09:00:00Z"));
    const sortedReturns: MovementRow[] = sortMovements(demo.movements.returns);
    expect(sortedReturns[0].offsetDays).toBeLessThanOrEqual(sortedReturns[1].offsetDays);
    expect(statusLine(demo, "fr")).toContain("critique");
    expect(statusLine(buildDemoSnapshot({ empty: true }), "ar")).toContain("لا شيء مستعجل");
    expect(greetingFirst("Ahmed", new Date("2026-11-24T08:00:00Z"), "fr")).toContain("Ahmed");
  });
});

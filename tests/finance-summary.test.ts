import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CockpitDashboard } from "@/components/cockpit/cockpit-dashboard";
import { dateTickIndexes, FinanceSummary } from "@/components/cockpit/finance-summary";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import { comparableDelta, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { KpiData } from "@/lib/cockpit/dashboard-types";

// Render the dashboard tree in Node without running the Next CSS pipeline.
vi.mock("@/components/cockpit/workspace.css", () => ({}));
vi.mock("@/components/cockpit/pilot/pilot.css", () => ({}));
vi.mock("@/components/cockpit/operational-panels.css", () => ({}));
vi.mock("@/components/cockpit/premium.css", () => ({}));
vi.mock("@/components/cockpit/aurora.css", () => ({}));

function render(overrides: Partial<KpiData>, source: "demo" | "live" = "demo", mobile = false) {
  const snapshot = buildDemoSnapshot({}, "month", new Date("2026-12-03T14:00:00Z"));
  snapshot.source = source;
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue")!;
  Object.assign(revenue, { value: 1500, spark: [100, 1100, 300], prevSpark: undefined, prevTotal: undefined, delta: undefined }, overrides);
  if (revenue.prevTotal != null) revenue.delta = comparableDelta(revenue.value, revenue.prevTotal) ?? undefined;
  return renderToStaticMarkup(createElement(FinanceSummary, { snapshot, lang: "fr", mobile, onOpen() {} }));
}

describe("dashboard financial analysis", () => {
  it("keeps the mobile financial summary visible and hides details until requested", () => {
    const mobile = render({ prevTotal: 1200 }, "demo", true);
    expect(mobile).toContain("1\u00a0500<small> MAD</small>");
    expect(mobile).toMatch(/class="finance-mobile-disclosure" aria-expanded="false"/);
    expect(mobile).toMatch(/class="finance-details" hidden=""/);
    expect(mobile).toMatch(/class="finance-analysis"[^>]*hidden=""/);
    const desktop = render({ prevTotal: 1200 });
    expect(desktop).not.toContain("finance-mobile-disclosure");
    expect(desktop).not.toMatch(/class="finance-details" hidden/);
  });

  it("uses elapsed calendar days and finds the peak from daily values, not the cumulative amount", () => {
    const html = render({ prevTotal: 1200, prevSpark: [300, 400, 500] });
    expect(html).toContain("Sur 3 jours calendaires");
    expect(html).toContain(formatMAD(500));
    expect(html).toContain(formatMAD(1100));
    expect(html).toContain("2 déc.");
    expect(html).toContain(`+${formatMAD(300)}`);
    expect(html).toContain("+25\u00a0%");
    expect(html).toContain("selon le statut actuel");
  });

  it("shows a negative change with a real reference and no percentage when the reference is zero", () => {
    expect(render({ prevTotal: 2000 })).toContain("−25\u00a0%");
    const zero = render({ prevTotal: 0, prevSpark: [0, 0, 0] });
    expect(zero).not.toContain("finance-change");
    expect(zero).toContain(`+${formatMAD(1500)}`);
    expect(zero).toContain(formatMAD(0));
  });

  it("distinguishes an empty successful live aggregate from an unavailable comparison", () => {
    const empty = render({}, "live");
    expect(empty).toContain(`+${formatMAD(1500)}`);
    expect(empty).toContain(formatMAD(0));
    expect(empty).not.toContain("finance-change");
    const missing = render({ compareLabel: undefined }, "live");
    expect(missing).not.toContain(`+${formatMAD(1500)}`);
    expect(missing).toContain("Période précédente</dt><dd><bdi>—");
  });

  it("does not invent a comparison, chart, or peak when the series are missing", () => {
    const html = render({ value: 0, spark: null });
    expect(html).toContain("Aucune série journalière");
    expect(html).not.toContain('role="slider"');
    expect(html).not.toContain("finance-change");
    expect(html).toContain("Meilleure journée</dt><dd><bdi>—");
    expect(html).toContain("Période précédente</dt><dd><bdi>—");
  });

  it("renders an all-zero series on a finite scale without inventing a peak or variation", () => {
    const html = render({ value: 0, spark: [0, 0, 0], prevTotal: 0, prevSpark: [0, 0, 0] });
    expect(html).toContain('role="slider"');
    expect(html).toContain("Meilleure journée</dt><dd><bdi>—");
    expect(html).not.toMatch(/NaN|Infinity|finance-change/);
  });

  it("retains centimes in amounts and signed differences across corrections", () => {
    const html = render({ value: 10.25, spark: [12.5, -3, 0.75], prevTotal: 10 });
    expect(html).toContain("10,25<small> MAD");
    expect(html).toContain("+0,25\u00a0MAD");
    expect(html).toContain("12,50\u00a0MAD");
  });

  it("keeps full MAD amounts for the headline, peak and comparison when chart axes are compact", () => {
    const html = render({ value: 12_000_000, spark: [5_000_000, 6_000_000, 1_000_000], prevTotal: 10_000_000 });
    expect(html).toContain('12\u00a0000\u00a0000<small> MAD</small>');
    expect(html).toContain(formatMAD(6_000_000));
    expect(html).toContain(formatMAD(10_000_000));
    expect(html).toContain("+20\u00a0%");
  });

  it("shows chronological activity only for a complete actual daily series", () => {
    const complete = render({ value: 1100, spark: [100, 0, 1000] }, "demo", true);
    expect(complete).toContain('class="finance-activity"');
    expect(complete.match(/data-value="positive"/g)).toHaveLength(2);
    expect(complete.match(/data-value="zero"/g)).toHaveLength(1);
    const correction = render({ value: 1090, spark: [100, -10, 1000] }, "demo", true);
    expect(correction.match(/data-value="negative"/g)).toHaveLength(1);
    expect(correction).toContain("1 jour à montant négatif");
    const incomplete = render({ value: 1500, spark: [100, 200] }, "demo", true);
    expect(incomplete).toContain("Série journalière incomplète");
    expect(incomplete).not.toContain('class="finance-activity"');
    expect(incomplete).toContain("Meilleure journée</dt><dd><bdi>—");
  });

  it("does not create a comparison curve from a previous aggregate alone on mobile", () => {
    const html = render({ prevTotal: 1200, prevSpark: undefined }, "demo", true);
    expect(html).toContain(formatMAD(1200));
    expect(html).toContain("Historique comparatif indisponible");
    expect(html).not.toContain('class="finance-line-previous"');
  });

  it("keeps an aggregate without inventing a mobile chart or daily activity", () => {
    const html = render({ value: 1500, spark: null }, "demo", true);
    expect(html).toContain("1\u00a0500<small> MAD</small>");
    expect(html).toContain("Aucune série journalière");
    expect(html).not.toContain('role="slider"');
    expect(html).not.toContain('class="finance-activity"');
    expect(html).not.toContain("finance-table-toggle");
  });
});

describe("dashboard financial workspace", () => {
  const noop = () => {};
  function dashboard(financeDetail: boolean, invoices: boolean) {
    const snapshot = buildDemoSnapshot({}, "month", new Date("2026-12-19T14:00:00Z"));
    return renderToStaticMarkup(createElement(CockpitDashboard, {
      snapshot, lang: "fr", financeDetail, canNavigate: tab => invoices || tab !== "invoices",
      onNavigate: noop, onSummary: noop, onFinances: noop, onAction: noop,
      onFleetStatus: noop, onMovementAction: noop, onOpenReservation: noop,
    }));
  }

  it("renders a single summary and keeps the journal and collections behind finance navigation", () => {
    const overview = dashboard(false, true);
    const details = dashboard(true, true);
    for (const view of [overview, details]) {
      expect(view.match(/id="finance-mini-title"/g)).toHaveLength(1);
      expect(view).not.toContain("Performance &amp; Finances");
    }
    expect(overview).toContain("Voir les finances");
    expect(overview).not.toContain("daily-reading");
    expect(details).toContain("daily-reading");
    expect(details).toContain("period-comparison");
    expect(details).toContain("Locations en cours");
    expect(details).toContain("ck-collections-title");
    expect(dashboard(true, false)).not.toContain("ck-collections-title");
  });
});


describe("présentation selon les droits", () => {
  it("ne montre ni la flotte ni les réservations d’un instantané ancien à un profil factures", () => {
    const snapshot = buildDemoSnapshot({}, "month", new Date("2026-12-19T14:00:00Z"));
    const noop = () => {};
    const html = renderToStaticMarkup(createElement(CockpitDashboard, {
      snapshot, lang: "fr", financeDetail: true, canNavigate: tab => ["dashboard", "invoices", "clients"].includes(tab),
      onNavigate: noop, onSummary: noop, onFinances: noop, onAction: noop,
      onFleetStatus: noop, onMovementAction: noop, onOpenReservation: noop,
    }));
    expect(html).toContain("ck-collections-title");
    expect(html).not.toContain('id="finance-mini-title"');
    expect(html).not.toContain("daily-reading");
    expect(html).not.toContain("period-comparison");
    expect(html).not.toContain("Locations en cours");
    expect(html).not.toContain("pilot-kpi-unbilled");
    expect(html).not.toContain("véhicules disponibles");
  });
});


it("aligne les totaux, les dates et les graduations sur sept jours civils", () => {
  const snapshot = buildDemoSnapshot({}, "week", new Date("2026-12-19T14:00:00Z"));
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue")!;
  Object.assign(revenue, { value: 700, spark: [100, 0, 100, 100, 0, 200, 200], prevTotal: 0 });
  const html = renderToStaticMarkup(createElement(FinanceSummary, { snapshot, lang: "fr" }));
  expect(html).toContain("5 / 7");
  expect(html).toContain(formatMAD(100));
  expect(html).toContain("13 déc.");
  expect(html).toContain("19 déc.");
  expect(html).not.toMatch(/2026,? 1[0-9]:00/);
  // Une graduation par date, à intervalles réguliers, la dernière étant le jour courant.
  const ticks = [...html.matchAll(/data-tick="" style="left:([\d.]+)%/g)].map(match => Number(match[1]));
  expect(ticks).toHaveLength(7);
  const gaps = ticks.slice(1).map((value, i) => value - ticks[i]);
  for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0], 3);
  // Le repère final partage l'abscisse de la dernière graduation, donc de la courbe.
  expect(Number(html.match(/data-kind="terminal"[^>]*left:([\d.]+)%/)![1])).toBeCloseTo(ticks[6], 3);
  expect(html).toContain('class="finance-canvas"');
  expect(html).toContain('data-kind="terminal"');
});

it("garde des graduations régulières finissant sur le dernier jour, quelle que soit la durée", () => {
  for (const terminal of [1, 2, 6, 8, 18, 29, 30]) for (const max of [4, 7]) {
    const ticks = dateTickIndexes(terminal, max);
    expect(ticks.at(-1)).toBe(terminal);
    expect(ticks.length).toBeLessThanOrEqual(max);
    expect(new Set(ticks.slice(1).map((value, i) => value - ticks[i])).size).toBeLessThanOrEqual(1);
  }
  expect(dateTickIndexes(0, 7)).toEqual([0]);
});

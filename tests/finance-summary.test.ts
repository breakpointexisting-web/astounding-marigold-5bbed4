import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CockpitDashboard } from "@/components/cockpit/cockpit-dashboard";
import { FinanceSummary } from "@/components/cockpit/finance-summary";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import { comparableDelta, formatMAD } from "@/lib/cockpit/dashboard-cockpit";
import type { KpiData } from "@/lib/cockpit/dashboard-types";

// Render the dashboard tree in Node without running the Next CSS pipeline.
vi.mock("@/components/cockpit/workspace.css", () => ({}));
vi.mock("@/components/cockpit/pilot/pilot.css", () => ({}));
vi.mock("@/components/cockpit/operational-panels.css", () => ({}));

function render(overrides: Partial<KpiData>, source: "demo" | "live" = "demo") {
  const snapshot = buildDemoSnapshot({}, "month", new Date("2026-12-03T14:00:00Z"));
  snapshot.source = source;
  const revenue = snapshot.kpis.find(kpi => kpi.id === "revenue")!;
  Object.assign(revenue, { value: 1500, spark: [100, 1100, 300], prevSpark: undefined, prevTotal: undefined, delta: undefined }, overrides);
  if (revenue.prevTotal != null) revenue.delta = comparableDelta(revenue.value, revenue.prevTotal) ?? undefined;
  return renderToStaticMarkup(createElement(FinanceSummary, { snapshot, lang: "fr", onOpen() {} }));
}

describe("dashboard financial analysis", () => {
  it("uses elapsed calendar days and finds the peak from daily values, not the cumulative amount", () => {
    const html = render({ prevTotal: 1200, prevSpark: [300, 400, 500] });
    expect(html).toContain("Sur 3 jours calendaires");
    expect(html).toContain(formatMAD(500));
    expect(html).toContain(formatMAD(1100));
    expect(html).toContain("2 déc.");
    expect(html).toContain(`+${formatMAD(300)}`);
    expect(html).toContain("+25\u00a0%");
    expect(html).toContain("hors encaissements");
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

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CockpitDashboard } from "@/components/cockpit/cockpit-dashboard";
import { FleetPlanning, planningResponseState } from "@/components/cockpit/fleet-planning";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";

vi.mock("@/components/cockpit/workspace.css", () => ({}));
vi.mock("@/components/cockpit/pilot/pilot.css", () => ({}));
vi.mock("@/components/cockpit/operational-panels.css", () => ({}));
vi.mock("@/components/cockpit/premium.css", () => ({}));
vi.mock("@/components/cockpit/aurora.css", () => ({}));
const snapshot = buildDemoSnapshot({}, new Date("2026-12-07T12:00:00Z"));
const noop = () => {};
function dashboard(options: { loading?: boolean; error?: boolean; lang?: "fr" | "ar"; canNavigate?: (tab: string) => boolean } = {}) {
  return renderToStaticMarkup(createElement(CockpitDashboard, {
    snapshot, lang: options.lang ?? "fr", onFinances: noop, onSummary: noop, onNavigate: noop,
    onAction: noop, onFleetStatus: noop, onMovementAction: noop, onOpenReservation: noop,
    loading: options.loading, error: options.error, canNavigate: options.canNavigate ?? (() => true),
  }));
}

describe("retour du cockpit pendant le chargement", () => {
  it("garde les régions et masque les données non confirmées", () => {
    const html = dashboard({ loading: true });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Chargement du tableau de bord");
    expect(html).toContain("Planning de la flotte");
    expect(html).toContain("disponibilités non confirmées");
    expect(html).toContain("Performance financière");
    expect(html).not.toContain(snapshot.user.firstName);
    expect(html).not.toContain("Aucune facture impayée");
    expect(html).not.toContain("10 véhicules disponibles");
    expect(html).not.toContain('data-action-id=');
    expect(html).not.toContain('role="grid"');
  });

  it("ne montre pas les titres financiers ou de planning interdits", () => {
    const html = dashboard({ loading: true, canNavigate: tab => tab === "dashboard" });
    expect(html).not.toContain("Performance financière");
    expect(html).not.toContain("Planning de la flotte");
    expect(html).not.toContain("Réservations TTC");
    expect(dashboard({ loading: true, canNavigate: tab => tab === "reservations" })).not.toContain('data-kpi="collect"');
  });

  it("distingue erreur, état chargé et chargement en arabe", () => {
    expect(dashboard({ error: true })).toContain("Le tableau de bord n’a pas pu se charger");
    expect(dashboard({ error: true })).not.toContain('class="feedback-skeleton"');
    expect(dashboard()).toContain("10 véhicules disponibles");
    expect(dashboard({ loading: true, lang: "ar" })).toContain("جارٍ تحميل لوحة التحكم");
  });

  it("place le planning après la finance, y compris pendant le chargement", () => {
    for (const html of [dashboard(), dashboard({ loading: true })]) {
      const finance = html.indexOf("Performance financière");
      const planning = html.indexOf("Planning de la flotte");
      expect(finance).toBeGreaterThanOrEqual(0);
      expect(planning).toBeGreaterThan(finance);
    }
  });

  it("ne présente pas les cellules inconnues comme libres pendant le chargement du planning", () => {
    const html = renderToStaticMarkup(createElement(FleetPlanning, {
      now: snapshot.now, lang: "fr", live: true, allowed: true, preview: [], onOpen: noop,
    }));
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disponibilités non confirmées");
    expect(html).not.toContain('role="grid"');
    expect(html).not.toContain("Aucun véhicule à afficher");
  });

  it("ne réutilise un planning précédent que dans la même période et le même droit", () => {
    const data = { vehicles: [], calendar: { events: [], blocks: [] } };
    const response = { query: "period-a", asOf: "before", payload: data };
    expect(planningResponseState(response, "period-a", "before", true, true)).toEqual({ payload: data, revalidating: false });
    expect(planningResponseState(response, "period-a", "after", true, true)).toEqual({ payload: data, revalidating: true });
    expect(planningResponseState(response, "period-b", "before", true, true).payload).toBeUndefined();
    expect(planningResponseState(response, "period-a", "before", false, true).payload).toBeUndefined();
    expect(planningResponseState({ ...response, payload: null }, "period-a", "before", true, true)).toEqual({ payload: null, revalidating: false });
  });

  it("distingue une erreur de lecture financière d’une période vide ou restreinte", () => {
    const partial = { ...snapshot, warnings: ["kpis.revenue"], kpis: snapshot.kpis.filter(kpi => kpi.id !== "revenue") };
    const props = { snapshot: partial, lang: "fr" as const, onFinances: noop, onSummary: noop, onNavigate: noop,
      onAction: noop, onFleetStatus: noop, onMovementAction: noop, onOpenReservation: noop, onRefresh: noop };
    const html = renderToStaticMarkup(createElement(CockpitDashboard, { ...props, canNavigate: () => true }));
    expect(html).toContain("Impossible de charger le montant des réservations.");
    expect(html).toContain("Réessayer");
    const restricted = renderToStaticMarkup(createElement(CockpitDashboard, { ...props, canNavigate: () => false }));
    expect(restricted).not.toContain("Impossible de charger le montant des réservations.");
  });
});

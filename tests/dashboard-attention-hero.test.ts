import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CockpitDashboard } from "@/components/cockpit/cockpit-dashboard";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { DashboardSnapshot } from "@/lib/cockpit/dashboard-types";

vi.mock("@/components/cockpit/workspace.css", () => ({}));
vi.mock("@/components/cockpit/pilot/pilot.css", () => ({}));
vi.mock("@/components/cockpit/operational-panels.css", () => ({}));

const now = new Date("2026-12-07T10:00:00Z");
const snapshot = buildDemoSnapshot({}, now);
const noop = () => {};
const render = (data: DashboardSnapshot, options: { loading?: boolean; error?: boolean; canNavigate?: (target: string) => boolean } = {}) => renderToStaticMarkup(
  createElement(CockpitDashboard, {
    snapshot: data, lang: "fr", onFinances: noop, onSummary: noop, onNavigate: noop, onAction: noop,
    canNavigate: options.canNavigate ?? (() => true), onFleetStatus: noop, onMovementAction: noop,
    onOpenReservation: noop, loading: options.loading, error: options.error,
  }),
);
const hero = (html: string) => html.match(/<header class="command-hero">[\s\S]*?<\/header>/)?.[0] ?? "";

describe("signal intégré au héros", () => {
  it("conserve le dossier critique et son accès dans le héros", () => {
    const html = render(snapshot);
    const header = hero(html);
    expect(header).toContain('data-attention="critical"');
    expect(header).toContain("Retour de véhicule en retard");
    expect(header).toContain("Voir le dossier");
    expect(html.match(/id="attention-title"/g)).toHaveLength(1);
  });

  it("conserve les signaux urgents et les prochains mouvements", () => {
    const urgent = snapshot.actions.find(item => item.severity === "high")!;
    expect(hero(render({ ...snapshot, actions: [urgent] }))).toContain('data-attention="high"');
    const row = { ...snapshot.movements.returns[0], kind: "return" as const, offsetDays: 0, at: "2026-12-07T16:00:00Z" };
    const header = hero(render({ ...snapshot, actions: [], movements: { departures: [], returns: [row] } }));
    expect(header).toContain('data-attention="movement"');
    expect(header).toContain("Ouvrir la réservation");
  });

  it("ne propose pas de navigation interdite ni de signal pendant le chargement ou l’erreur", () => {
    const header = hero(render(snapshot, { canNavigate: () => false }));
    expect(header).toContain('data-attention="critical"');
    expect(header).not.toContain("Voir le dossier");
    expect(hero(render(snapshot, { loading: true }))).not.toContain('data-attention=');
    expect(hero(render(snapshot, { error: true }))).not.toContain('data-attention=');
  });
});

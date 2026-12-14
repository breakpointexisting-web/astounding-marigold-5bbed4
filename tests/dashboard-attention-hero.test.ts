import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CockpitDashboard } from "@/components/cockpit/cockpit-dashboard";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { DashboardSnapshot } from "@/lib/cockpit/dashboard-types";

vi.mock("@/components/cockpit/agency-desk.css", () => ({}));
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


describe("liste compacte des actions prioritaires", () => {
  it("affiche deux actions et annonce les autres dans un bouton de dépliage", () => {
    const html = render(snapshot);
    expect(html.match(/data-action-id=/g)).toHaveLength(2);
    expect(html).toContain(`Voir les ${snapshot.actions.length - 2} autres actions`);
    expect(html).toMatch(/aria-expanded="false"[^>]*aria-controls="ck-queue-items"/);
  });

  it("n’affiche pas le bouton lorsque toutes les actions tiennent dans la liste", () => {
    const html = render({ ...snapshot, actions: snapshot.actions.slice(0, 2) });
    expect(html.match(/data-action-id=/g)).toHaveLength(2);
    expect(html).not.toContain('aria-controls="ck-queue-items"');
  });
});

describe("bureau de l’agence", () => {
  it("place les indicateurs avant le planning et présente une seule synthèse financière", () => {
    const html = render(snapshot);
    expect(html.match(/class="desk-stat"/g)).toHaveLength(4);
    expect(html.match(/id="fleet-planning-title"/g)).toHaveLength(1);
    expect(html.indexOf('class="desk-stats"')).toBeLessThan(html.indexOf('id="fleet-planning-title"'));
    expect(html.match(/id="finance-mini-title"/g)).toHaveLength(1);
    expect(html).toContain("Par réservation");
    expect(html).toContain("Par jour");
  });

  it("permet la lecture seule sans proposer de création et respecte les accès aux modules", () => {
    const html = render(snapshot);
    expect(html).toContain('role="gridcell"');
    expect(html).not.toContain('data-free="true"');
    expect(html).not.toContain('class="hero-create"');
    for (const denied of ["calendar", "vehicles", "clients", "reservations"]) {
      expect(render(snapshot, { canNavigate: target => target !== denied })).not.toContain('id="fleet-planning-title"');
    }
  });

  it("ne remplace pas le chargement du planning réel par des véhicules de démo", () => {
    const html = render({ ...snapshot, source: "live" });
    expect(html).toContain("Chargement du planning");
    expect(html).not.toContain('role="gridcell"');
  });

  it("allège une journée vide et conserve les filtres si les mouvements sont incomplets", () => {
    const empty = buildDemoSnapshot({ empty: true }, now);
    const html = render(empty);
    expect(html).toContain("Aucun départ ni retour prévu aujourd’hui");
    expect(html).not.toContain('id="ck-tab-timeline"');
    expect(render({ ...empty, warnings: ["movements.returns"] })).toContain('id="ck-tab-timeline"');
  });
});

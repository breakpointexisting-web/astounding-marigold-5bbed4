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


describe("liste compacte des actions prioritaires", () => {
  it("affiche quatre actions et annonce les autres dans un bouton de dépliage", () => {
    const html = render(snapshot);
    expect(html.match(/data-action-id=/g)).toHaveLength(4);
    expect(html).toContain(`Voir les ${snapshot.actions.length - 4} autres actions`);
    expect(html).toMatch(/aria-expanded="false"[^>]*aria-controls="ck-queue-items"/);
  });

  it("annonce la seule action restante au singulier", () => {
    const html = render({ ...snapshot, actions: snapshot.actions.slice(0, 5) });
    expect(html.match(/data-action-id=/g)).toHaveLength(4);
    expect(html).toContain("Voir l’autre action");
  });

  it("n’affiche pas le bouton lorsque toutes les actions tiennent dans la liste", () => {
    const html = render({ ...snapshot, actions: snapshot.actions.slice(0, 2) });
    expect(html.match(/data-action-id=/g)).toHaveLength(2);
    expect(html).not.toContain('aria-controls="ck-queue-items"');
  });
});

describe("identité de l’alerte mobile", () => {
  it("préserve la référence et présente le véhicule et la plaque d’un départ en retard", () => {
    const action = { ...snapshot.actions[0], id: "dep-test", kind: "late_departure" as const, severity: "high" as const,
      title: "RES-TEST · Peugeot 208 · 00123-ط-1" };
    const header = hero(render({ ...snapshot, actions: [action] }));
    expect(header).toContain("attention-mobile-subject");
    expect(header).toContain("Peugeot 208");
    expect(header).toContain("RES-TEST");
    expect(header).toContain("00123");
    expect(header).toContain("ط");
  });

  it("conserve le titre original lorsqu’aucun véhicule n’est disponible", () => {
    const action = { ...snapshot.actions[0], id: "dep-test", kind: "late_departure" as const, severity: "high" as const, title: "RES-TEST" };
    const header = hero(render({ ...snapshot, actions: [action] }));
    expect(header).toContain("RES-TEST");
    expect(header).not.toContain("attention-mobile-subject");
  });
});

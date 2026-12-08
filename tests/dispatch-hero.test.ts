import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DispatchHero } from "@/components/cockpit/dispatch-hero";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";

const snapshot = buildDemoSnapshot({}, new Date("2026-12-07T12:00:00Z"));
const render = (props: Partial<Parameters<typeof DispatchHero>[0]>) => renderToStaticMarkup(
  createElement(DispatchHero, { snapshot, lang: "fr", showMovements: true, onMovement: () => {}, ...props }),
);

describe("indicateurs de mouvements du hero", () => {
  it("affiche les compteurs complets, y compris zéro et une valeur inconnue", () => {
    const html = render({ snapshot: { ...snapshot, todayCounts: { departures: 0, returns: null } } });
    expect(html).toContain("Départs · aujourd’hui : 0");
    expect(html).toContain("Retours · aujourd’hui : indisponible");
    expect(html).toContain('aria-controls="ck-activity"');
    const large = render({ snapshot: { ...snapshot, todayCounts: { departures: 24, returns: 19 } } });
    expect(large).toContain("Départs · aujourd’hui : 24");
    expect(large).toContain("Retours · aujourd’hui : 19");
  });

  it("masque les mouvements sans accès et ne présente pas de données périmées au chargement", () => {
    expect(render({ showMovements: false })).not.toContain("hero-movement\"");
    const html = render({ loading: true });
    expect(html).toContain("Départs · aujourd’hui : indisponible");
    expect(html).toContain("disabled");
    expect(html).not.toContain('aria-controls="ck-activity"');
    expect(render({ error: true })).toContain("Retours · aujourd’hui : indisponible");
  });

  it("traduit les indicateurs en arabe", () => {
    const html = render({ lang: "ar", snapshot: { ...snapshot, todayCounts: { departures: 0, returns: 2 } } });
    expect(html).toContain("المغادرات · اليوم : 0");
    expect(html).toContain("الإرجاعات · اليوم : 2");
  });

  it("garde les informations et présente seulement les accès disponibles", () => {
    const html = render({ onNew: () => {}, onRefresh: () => {}, onQuickFleet: () => {}, onQuickFinance: () => {} });
    expect(html).toContain("Centre de pilotage");
    expect(html).toContain("Nouvelle réservation");
    expect(html).toContain("Actualiser");
    expect(html).toContain("Accès directs");
    expect(html).toContain("Mouvements");
    expect(html).toContain("Flotte");
    expect(html).toContain("Finances");
    const restricted = render({ showMovements: false });
    expect(restricted).not.toContain(">Mouvements<");
    expect(restricted).not.toContain(">Flotte<");
    expect(restricted).not.toContain(">Finances<");
    expect(render({ loading: true })).not.toContain("Accès directs");
    expect(render({ error: true })).not.toContain("Accès directs");
  });
});

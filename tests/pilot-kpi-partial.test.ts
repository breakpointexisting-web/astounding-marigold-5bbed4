import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PilotKpis } from "@/components/cockpit/pilot/pilot-top";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";

it("ne remplace pas des totaux financiers ou de flotte indisponibles par des zéros", () => {
  const demo = buildDemoSnapshot();
  const snapshot = { ...demo, source: "live" as const, warnings: ["fleet"], fleet: [],
    kpis: demo.kpis.filter(kpi => kpi.id !== "unpaid"), unbilledReservations: undefined };
  const html = renderToStaticMarkup(createElement(PilotKpis, { snapshot, lang: "fr" }));
  expect(html).not.toContain("aucune facture impayée");
  expect(html).not.toContain('aria-label="Louée : 0"');
  expect(html).toContain('data-kpi="collect"');
  expect(html).toContain("—");
});


it("annonce que le bouton ouvre les dossiers à facturer", () => {
  const html = renderToStaticMarkup(createElement(PilotKpis, { snapshot: buildDemoSnapshot(), lang: "fr", onBill: () => {} }));
  expect(html).toContain("Voir les 25 dossiers à facturer");
  expect(html).toContain("Répartition du parc");
});

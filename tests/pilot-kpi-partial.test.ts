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

it("sépare le solde des factures émises du montant des dossiers à facturer", () => {
  const html = renderToStaticMarkup(createElement(PilotKpis, { snapshot: buildDemoSnapshot(), lang: "fr" }));
  const card = html.split('data-kpi="collect"')[1];
  const [headline, details] = card.split('class="pilot-kpi-details"');
  expect(headline).toContain("Factures impayées");
  expect(headline).toContain("0 <small>MAD</small>");
  expect(headline).not.toContain("148");
  expect(details).toContain("25 dossiers à facturer");
  expect(details).toMatch(/148(?:&nbsp;|\s)367/);
});

it.each([0, 1, 14, 50, 200])("affiche le fonds de flotte pour %s véhicules avec un DOM borné", count => {
  const demo = buildDemoSnapshot();
  const snapshot = { ...demo, fleet: demo.fleet.map(slice => ({
    ...slice, count: slice.id === "available" ? count : 0,
  })), kpis: demo.kpis.map(kpi => kpi.id === "available" ? { ...kpi, value: count } : kpi) };
  const html = renderToStaticMarkup(createElement(PilotKpis, { snapshot, lang: "fr" }));
  expect(html).toContain(`/ ${count} véhicules`);
  const visual = html.split('class="pilot-fleet-visual"')[1].split('class="pilot-fleet-summary"')[0];
  expect(visual.match(/flex-grow:/g) ?? []).toHaveLength(count > 0 ? 1 : 0);
});

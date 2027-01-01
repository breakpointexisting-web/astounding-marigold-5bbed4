import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionItem } from "@/components/cockpit/dashboard-components";
import type { ActionItemData, Locale } from "@/lib/cockpit/dashboard-types";

const action: ActionItemData = {
  id: "a", kind: "infraction", severity: "medium", title: "INF-42 · Kia · 12345-ج-8",
  detail: "Dossier ouvert", ageDays: 4, actionLabel: { fr: "Ouvrir", ar: "فتح" },
  action: "open", target: "infractions",
};
const render = (values: Partial<ActionItemData> = {}, lang: Locale = "fr",
  extras: Partial<React.ComponentProps<typeof ActionItem>> = {}) =>
  renderToStaticMarkup(createElement(ActionItem, { item: { ...action, ...values }, lang, onAction: () => {}, ...extras }));

describe("présentation de la boîte d’actions", () => {
  it.each(["fr", "ar"] as const)("isole les trois parties de la plaque en %s", lang => {
    const html = render({}, lang);
    expect(html).toMatch(/class="ck-plate [^"]+" dir="ltr" title="12345-ج-8"/);
    expect(html).toMatch(/>12345<\/span>.*>ج<\/span>.*>8<\/span>/);
    expect(render({}, lang)).toContain('<bdi class="inbox-reference">INF-42</bdi>');
  });

  it("affiche uniquement une référence publique dans le champ Dossier", () => {
    const movement = { at: "2026-12-19T15:00:00Z", client: "Client" };
    expect(render({ kind: "late_return" }, "fr", { movement })).not.toContain("<dt>Dossier</dt>");
    expect(render({ kind: "late_return" }, "fr", { movement: { ...movement, reference: "RES-42" } }))
      .toContain('<dt>Dossier</dt><dd><bdi dir="ltr" class="inbox-reference">RES-42</bdi>');
  });

  it.each([
    [{ kind: "infraction" }, "Commise il y a 4 j"],
    [{ kind: "claim" }, "Survenu il y a 4 j"],
    [{ kind: "maintenance" }, "Prévue il y a 4 j"],
    [{ kind: "late_return" }, "En retard · 4 j"],
    [{ kind: "document", inDays: 1 }, "Demain"],
    [{ kind: "unpaid", invoiceDueInDays: -2 }, "En retard de 2 j"],
    [{ kind: "unpaid" }, "Échéance non renseignée"],
  ] satisfies [Partial<ActionItemData>, string][])("affiche la nature du repère temporel %o", (values, text) => {
    expect(render(values)).toContain(text);
  });
});

it("identifie le véhicule et conserve la référence d’un départ à confirmer", () => {
  const html = render({ kind: "late_departure", title: "RES-42 · Renault Clio · 34567-A-8" });
  expect(html).toContain("<strong><bdi>Renault Clio</bdi></strong>");
  expect(html).toContain("Départ à confirmer");
  expect(html).toContain('<bdi class="inbox-reference">RES-42</bdi>');
  expect(html).toContain('title="34567-A-8"');
});

it("ne crée pas de plaque pour un départ sans véhicule", () => {
  const html = render({ kind: "late_departure", title: "RES-42" });
  expect(html).toContain("<strong><bdi>RES-42</bdi></strong>");
  expect(html).not.toContain('class="ck-plate');
});

it.each([
  ["late_return", "Solde de la réservation"],
  ["unpaid", "Solde de la facture"],
  ["claim", "Montant estimé du sinistre"],
  ["infraction", "Solde de l’infraction"],
] as const)("identifie le montant de l’action %s", (kind, label) => {
  expect(render({ kind, amount: 700 })).toContain(`<dt>${label}</dt><dd><bdi dir="ltr">700 MAD</bdi></dd>`);
});

it("sépare les boutons de détail et de navigation sans les imbriquer", () => {
  const html = render();
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('class="inbox-details-label"');
  expect(html).toContain('class="inbox-open-label"');
  expect(html).not.toMatch(/<button[^>]*>[^<]*<button/);
});

it("ne propose pas de navigation lorsque la destination n’est pas autorisée", () => {
  const html = render({}, "fr", { onAction: undefined });
  expect(html).toContain('class="inbox-details-label"');
  expect(html).not.toContain('class="queue-open inbox-open"');
});

it("n’ajoute pas de divulgation vide", () => {
  const html = render({ kind: "maintenance", title: "Véhicule", detail: "", amount: undefined });
  expect(html).not.toContain('class="inbox-summary"');
  expect(html).toContain('class="queue-open inbox-open"');
});


it("conserve le statut et le solde du départ dans les détails de l’action", () => {
  const movement = { at: "2026-12-19T15:00:00Z", client: "Client", kind: "departure" as const, balance: 0, flagged: true, lateLabel: "+2 j",
    status: { tone: "warning" as const, label: { fr: "À signer", ar: "بانتظار التوقيع" } } };
  const html = render({ kind: "late_departure" }, "fr", { movement });
  expect(html).toContain("Départ prévu");
  expect(html).toContain("Statut du dossier</dt><dd>À signer · +2 j");
  expect(html).toContain("Liste noire");
  expect(html).toContain('Solde de la réservation</dt><dd><bdi dir="ltr">0 MAD');
});

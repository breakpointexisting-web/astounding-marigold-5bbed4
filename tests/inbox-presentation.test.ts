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
    expect(render({}, lang)).toContain('<bdi dir="ltr" class="inbox-plate-text">12345-<bdi>ج</bdi>-8</bdi>');
    expect(render({}, lang)).toContain("<bdi>INF-42</bdi>");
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

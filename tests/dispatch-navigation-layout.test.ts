import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DispatchHeader, DispatchRail } from "@/components/cockpit/dispatch-navigation";

const navigation = { groups: [], active: "dashboard", lang: "fr" as const, onSelect: () => {} };

describe("identité et commandes de la navigation", () => {
  it("affiche l’agence active dans la sidebar, même en mode compact", () => {
    for (const compact of [false, true]) {
      const html = renderToStaticMarkup(createElement(DispatchRail, {
        ...navigation, agency: "Rabat", compact, onToggle: () => {},
      }));
      expect(html).toContain("Espace agence");
      expect(html).toContain("Rabat");
    }
  });

  it("conserve la recherche sans logo ni fil d’Ariane dans la barre", () => {
    const html = renderToStaticMarkup(createElement(DispatchHeader, {
      ...navigation, agency: "Rabat", searchLabel: "Rechercher", onSearch: () => {}, right: null,
    }));
    expect(html).toContain('aria-label="Rechercher"');
    expect(html).not.toContain("AHMED RED CARS");
    expect(html).not.toContain("Fil d’Ariane");
    expect(html).not.toContain("dispatch-brand");
  });
});

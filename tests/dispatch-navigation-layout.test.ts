import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DispatchHeader, DispatchRail } from "@/components/cockpit/dispatch-navigation";
import type { NavGroup } from "@/components/cockpit/ck-shell";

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

  it("garde les groupes Opérations et Finance visibles selon les liens autorisés", () => {
    const groups: NavGroup[] = [
      { key: "pilot", label: "Pilotage", items: [{ id: "dashboard", label: "Tableau de bord", icon: "dashboard" }] },
      { key: "ops", label: "Opérations", items: [{ id: "clients", label: "Clients", icon: "clients" }] },
      { key: "money", label: "Finance", items: [{ id: "invoices", label: "Factures", icon: "invoice" }] },
      { key: "risk", label: "Risques", items: [{ id: "sinistres", label: "Sinistres", icon: "claims" }] },
      { key: "admin", label: "Administration", items: [] },
    ];
    for (const compact of [false, true]) {
      const html = renderToStaticMarkup(createElement(DispatchRail, {
        ...navigation, groups, agency: "Rabat", compact, onToggle: () => {},
      }));
      expect(html).toContain('role="group" aria-label="Opérations"');
      expect(html).toContain('role="group" aria-label="Finance"');
      expect(html).toContain("Clients");
      expect(html).toContain("Factures");
      expect(html).not.toContain("Administration");
      expect(html).not.toContain("Réservations");
      if (!compact) expect(html).toContain('aria-label="Section : Risques"');
    }
  });
});

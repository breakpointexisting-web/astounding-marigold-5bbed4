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
        ...navigation, agency: "Rabat", compact,
      }));
      expect(html).toContain("Espace agence");
      expect(html).toContain("Rabat");
    }
  });

  it("affiche le fil d’Ariane autorisé et le raccourci initial sans dupliquer la marque", () => {
    const groups: NavGroup[] = [{
      key: "ops", label: "Opérations", items: [{ id: "vehicles", label: "Flotte", icon: "fleet" }],
    }];
    const renderHeader = (active: string) => renderToStaticMarkup(createElement(DispatchHeader, {
      ...navigation, groups, active, agency: "Rabat", searchLabel: "Rechercher", onSearch: () => {}, right: null,
    }));
    const html = renderHeader("vehicles");
    expect(html).toContain('aria-label="Rechercher"');
    expect(html).toContain('aria-keyshortcuts="Control+K"');
    expect(html).toContain('aria-label="Fil d’Ariane"');
    expect(html).toContain('aria-current="page" title="Flotte"');
    expect(html).toContain("Opérations");
    expect(html).not.toContain("dispatch-brand");
    expect(renderHeader("invoices")).not.toContain("Fil d’Ariane");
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
        ...navigation, groups, agency: "Rabat", compact,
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

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileNavigation, mobileDockItems } from "@/components/cockpit/mobile-navigation";
import { PERMISSIONS } from "@/lib/permissions";
import type { NavGroup, NavItem } from "@/components/cockpit/ck-shell";

const all: NavItem[] = [
  { id: "dashboard", label: "Tableau de bord", icon: "dashboard" },
  { id: "vehicles", label: "Flotte", icon: "fleet" },
  { id: "reservations", label: "Réservations", icon: "reservation" },
  { id: "clients", label: "Clients", icon: "clients" },
  { id: "invoices", label: "Factures", icon: "invoice" },
];
const groupsFor = (role: keyof typeof PERMISSIONS): NavGroup[] => [{
  key: "test", label: "Modules", items: all.filter(item => PERMISSIONS[role].canView.includes(item.id)),
}];

describe("navigation mobile autorisée", () => {
  it("présente les destinations principales pour les rôles opérationnels", () => {
    for (const role of ["admin", "agent"] as const) {
      expect(mobileDockItems(groupsFor(role)).map(item => item.id)).toEqual(["dashboard", "vehicles", "reservations"]);
    }
  });
  it("remplace les destinations interdites sans doublons ni places vides", () => {
    const groups = groupsFor("comptable");
    expect(mobileDockItems(groups).map(item => item.id)).toEqual(["dashboard", "clients", "invoices"]);
    const html = renderToStaticMarkup(createElement(MobileNavigation, { groups, active: "invoices", lang: "fr", onSelect: () => {} }));
    expect(html).not.toContain('aria-label="Créer"');
    expect(html).not.toContain('aria-label="Flotte"');
    expect(html).not.toContain('aria-label="Réservations"');
    expect(html).toContain('aria-current="page"');
  });
  it("ne présente la création qu'avec une action autorisée", () => {
    const groups = groupsFor("agent");
    const html = renderToStaticMarkup(createElement(MobileNavigation, { groups, active: "dashboard", lang: "ar", onSelect: () => {}, onCreateVehicle: () => {} }));
    expect(html).toContain('aria-label="إنشاء"');
    expect(html).toContain('aria-label="الرئيسية"');
  });
});

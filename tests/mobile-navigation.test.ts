import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileNavigation, mobileDockItems, mobileQuickItems, mobileRemainingGroups } from "@/components/cockpit/mobile-navigation";
import { isKeyboardViewportOccluded } from "@/lib/mobile-shell";
import { PERMISSIONS } from "@/lib/permissions";
import type { NavGroup, NavItem } from "@/components/cockpit/ck-shell";

const all: NavItem[] = [
  { id: "dashboard", label: "Tableau de bord", icon: "dashboard" },
  { id: "vehicles", label: "Flotte", icon: "fleet" },
  { id: "reservations", label: "Réservations", icon: "reservation" },
  { id: "clients", label: "Clients", icon: "clients" },
  { id: "invoices", label: "Factures", icon: "invoice" },
  { id: "calendar", label: "Calendrier", icon: "calendar" },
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
  it("conserve chaque destination autorisée et ses compteurs dans le lanceur ou le dock", () => {
    for (const role of ["admin", "agent", "comptable"] as const) {
      const groups = groupsFor(role).map(group => ({ ...group, items: group.items.map(item => ({ ...item, count: item.id === "reservations" || item.id === "invoices" ? 2 : undefined })) }));
      const dock = mobileDockItems(groups);
      const quick = mobileQuickItems(groups);
      const remaining = mobileRemainingGroups(groups, dock, quick).flatMap(group => group.items);
      const destinations = [...dock, ...quick, ...remaining];
      for (const item of groups.flatMap(group => group.items)) {
        expect(destinations.some(entry => entry.id === item.id)).toBe(true);
        if (item.count) expect([...quick, ...remaining].some(entry => entry.id === item.id && entry.count === item.count)).toBe(true);
      }
      expect(quick.every(item => PERMISSIONS[role].canView.includes(item.id))).toBe(true);
    }
  });
});

describe("réduction du viewport pendant la saisie", () => {
  it("ignore une petite variation et le zoom, mais détecte une forte réduction", () => {
    expect(isKeyboardViewportOccluded(800, 750, 1)).toBe(false);
    expect(isKeyboardViewportOccluded(800, 500, 1)).toBe(true);
    expect(isKeyboardViewportOccluded(800, 500, 1.5)).toBe(false);
    expect(isKeyboardViewportOccluded(0, 0, 1)).toBe(false);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileNavigation, mobileDockItems, mobileMenuGroups } from "@/components/cockpit/mobile-navigation";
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
  { id: "blacklist", label: "Liste noire", icon: "blacklist" },
  { id: "maintenance", label: "Maintenance", icon: "maintenance" },
  { id: "sinistres", label: "Sinistres", icon: "claims" },
  { id: "infractions", label: "Infractions", icon: "infraction" },
  { id: "tasrih", label: "Tasrih-Saeq", icon: "tasrih" },
  { id: "settings", label: "Paramètres", icon: "settings" },
  { id: "audit", label: "Audit", icon: "audit" },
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
      const menu = mobileMenuGroups(groups, "fr").flatMap(group => group.items);
      for (const item of groups.flatMap(group => group.items)) {
        expect([...dock, ...menu]).toContainEqual(item);
      }
      expect(menu.every(item => PERMISSIONS[role].canView.includes(item.id))).toBe(true);
      expect(menu.some(item => item.id === "reservations")).toBe(false);
      if (PERMISSIONS[role].canView.includes("reservations")) {
        const html = renderToStaticMarkup(createElement(MobileNavigation, { groups, active: "dashboard", lang: "fr", onSelect: () => {} }));
        expect(html).toMatch(/aria-label="Réservations"[^>]+aria-describedby="mobile-reservation-count"[\s\S]+?<span class="mobile-menu-badge">2<\/span>/);
      }
    }
  });
  it("organise les modules du menu selon les groupes opérationnels demandés", () => {
    const sections = mobileMenuGroups(groupsFor("admin"), "fr");
    expect(sections.map(section => [section.label, section.items.map(item => item.id)])).toEqual([
      ["Gestion", ["clients", "calendar", "invoices", "blacklist"]],
      ["Véhicules et risques", ["maintenance", "sinistres", "infractions", "tasrih"]],
      ["Administration", ["settings", "audit"]],
    ]);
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

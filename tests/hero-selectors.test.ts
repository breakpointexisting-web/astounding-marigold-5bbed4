import { describe, expect, it } from "vitest";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import { nextMovement, selectHeroAlerts } from "@/components/cockpit/hero-selectors";

const now = new Date("2026-12-06T10:00:00Z");
const snapshot = buildDemoSnapshot({}, now);
// Jeu de démo 14 véhicules : le retard démo est relié à son retour ; on
// reconstruit ici une alerte NON reliée, une facture et un document.
const overdue = { ...snapshot.actions.find(a => a.kind === "late_return")!, id: "act-late-1" };
const document = snapshot.actions.find(a => a.kind === "document")!;
const invoice = { ...document, id: "act-unpaid-1", kind: "unpaid" as const, inDays: undefined, invoiceDueInDays: -19 };
const [row] = snapshot.movements.returns;

describe("forest hero: projection of the visible dashboard snapshot", () => {
  it("never deep-links a live module-only alert or invents a deadline", () => {
    const live = { ...snapshot, source: "live" as const };
    expect(selectHeroAlerts([overdue, invoice, document], live)).toEqual([]);
    const linked = { ...overdue, id: `ret-${row.id}` };
    const unknown = { ...document, recordId: "car", ageDays: undefined, inDays: undefined };
    expect(selectHeroAlerts([unknown, linked], live)).toEqual([linked]);
  });

  it("prioritizes severity, then the civil deadline, without changing queue order", () => {
    const later = { ...document, id: "later", inDays: 7 };
    const soon = { ...document, id: "soon", inDays: 1 };
    const input = [later, soon, overdue];
    expect(selectHeroAlerts(input, snapshot)).toEqual([overdue, soon]);
    expect(input).toEqual([later, soon, overdue]);
  });

  it("uses only a known, upcoming event today and never substitutes preview length for count", () => {
    const next = { ...row, at: "2026-12-06T11:00:00Z", offsetDays: 0 };
    const rows = [{ ...next, at: "2026-12-06T13:00:00Z" }, { ...next, at: "2026-12-06T09:00:00Z" },
      { ...next, offsetDays: -1, at: "2026-12-06T10:01:00Z" }, next];
    expect(nextMovement(rows, 15, now)).toBe(next);
    expect(nextMovement(rows, null, now)).toBeUndefined();
    expect(nextMovement(rows, 0, now)).toBeUndefined();
    expect(nextMovement([], 15, now)).toBeUndefined();
  });
});

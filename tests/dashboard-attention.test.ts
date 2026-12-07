import { describe, expect, it } from "vitest";
import { dashboardAttention } from "@/lib/cockpit/dashboard-attention";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";

const snapshot = buildDemoSnapshot({}, new Date("2026-12-07T10:00:00Z"));
const [departure] = snapshot.movements.returns;
const next = { ...departure, id: "next", kind: "departure" as const, at: "2026-12-07T12:00:00+01:00", offsetDays: 0 };
const later = { ...next, id: "later", kind: "return" as const, at: "2026-12-07T11:30:00Z" };
const past = { ...later, id: "past", at: "2026-12-07T09:00:00Z" };
const overdue = { ...next, id: "overdue", offsetDays: -1 };
const movements = { departures: [next], returns: [past, overdue, later] };

describe("priorité visuelle du cockpit", () => {
  it("fait passer la sévérité métier avant les mouvements et conserve le tri existant entre dossiers", () => {
    const original = snapshot.actions.find(item => item.severity === "critical")!;
    const older = { ...original, id: "older", ageDays: (original.ageDays ?? 0) + 1 };
    const actions = [...snapshot.actions, older];
    expect(dashboardAttention({ ...snapshot, actions, movements }, true)).toEqual({ kind: "critical", action: older });
    const urgent = snapshot.actions.find(item => item.severity === "high")!;
    expect(dashboardAttention({ ...snapshot, actions: [urgent], movements }, true)).toEqual({ kind: "high", action: urgent });
  });

  it("choisit le prochain horaire connu du jour lorsque seuls des dossiers de suivi restent", () => {
    const actions = snapshot.actions.filter(item => item.severity === "medium");
    expect(dashboardAttention({ ...snapshot, actions, movements }, true)).toEqual({ kind: "movement", movement: next });
  });

  it("n’invente aucun signal en l’absence de mouvement futur visible", () => {
    expect(dashboardAttention({ ...snapshot, actions: [], movements }, false)).toBeNull();
    expect(dashboardAttention({ ...snapshot, actions: [], movements: { departures: [], returns: [past, overdue] } }, true)).toBeNull();
  });
});

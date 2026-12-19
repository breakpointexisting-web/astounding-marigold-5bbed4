import { describe, expect, it } from "vitest";
import { rankDispatchMovements } from "@/lib/cockpit/dispatch-movements";
import type { MovementRow } from "@/lib/cockpit/dashboard-types";

const now = "2026-12-19T12:00:00Z";
const row = (id: string, at: string, offsetDays = 0): MovementRow => ({
  id, at, offsetDays, kind: "return", vehicle: "Clio", plate: "", client: "", phone: "",
  status: { tone: "warning", label: { fr: "Retour attendu", ar: "عودة منتظرة" } },
});

describe("dispatch movement order", () => {
  it("features the earliest upcoming movement before past and overdue entries", () => {
    const before = row("past", "2026-12-19T11:59:00Z");
    const due = row("due", "2026-12-19T12:00:00Z");
    const later = row("later", "2026-12-19T14:00:00Z");
    const late = row("late", "2026-12-18T15:00:00Z", -1);
    expect(rankDispatchMovements([late, later, before, due], now).map(({ row, state }) => [row.id, state]))
      .toEqual([["due", "upcoming"], ["later", "upcoming"], ["past", "past"], ["late", "late"]]);
  });

  it("keeps past and overdue entries accessible without classifying them as upcoming", () => {
    const happened = row("elapsed", "2026-12-19T11:59:00Z");
    const late = row("late", "2026-12-18T15:00:00Z", -1);
    expect(rankDispatchMovements([late, happened], now).map(({ state }) => state)).toEqual(["past", "late"]);
    expect(rankDispatchMovements([], now)).toEqual([]);
  });
});

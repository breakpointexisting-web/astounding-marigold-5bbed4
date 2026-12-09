import { describe, expect, it } from "vitest";
import { needsDepartureReminder, reservationWorkflow } from "../src/lib/tasrih/reservation-workflow";

const active = { status: "ACTIVE", createdAt: "2026-01-01T00:00:00Z" };

describe("Tasrih departure workflow", () => {
  it("warns before departure when nothing has been confirmed", () => {
    expect(reservationWorkflow("confirmed", [])).toBe("todo");
    expect(needsDepartureReminder("confirmed", [])).toBe(true);
    expect(needsDepartureReminder("confirmed", [{ ...active, status: "EN_ATTENTE_TRANSMISSION" }])).toBe(true);
  });

  it("distinguishes a confirmed declaration from one for an outdated rental period", () => {
    expect(needsDepartureReminder("confirmed", [active])).toBe(false);
    expect(reservationWorkflow("confirmed", [{ ...active, periodNeedsUpdate: true }])).toBe("review");
    expect(needsDepartureReminder("confirmed", [{ ...active, periodNeedsUpdate: true }])).toBe(true);
  });

  it("keeps cancelled rentals separate from cancelled declarations", () => {
    expect(reservationWorkflow("cancelled", [active])).toBe("closed");
    expect(needsDepartureReminder("cancelled", [])).toBe(false);
    expect(needsDepartureReminder("confirmed", [{ ...active, status: "ANNULEE" }])).toBe(true);
  });
});

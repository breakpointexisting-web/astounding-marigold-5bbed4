import { describe, expect, it } from "vitest";
import { buildDemoCalendarPayload } from "@/lib/cockpit/demo-calendar";

describe("calendrier fictif de la démo", () => {
  it("fournit les réservations et immobilisations sans données réelles", () => {
    const payload = buildDemoCalendarPayload(new Date("2026-12-24T12:00:00.000Z"));
    expect(payload.events.length).toBeGreaterThan(0);
    expect(payload.blocks.length).toBeGreaterThan(0);
    for (const event of payload.events) {
      expect(event.reference).toMatch(/^RES-/);
      expect(event.vehicle.brand).toBeTruthy();
      expect(event.vehicle.model).toBeTruthy();
      expect(event.vehicle.plate).toBeTruthy();
      expect(event.client.name).toBeTruthy();
      expect(Date.parse(event.startDate)).not.toBeNaN();
      expect(Date.parse(event.endDate)).not.toBeNaN();
    }
  });
});

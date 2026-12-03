import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { parseAvailabilityWindow } from "@/lib/rental-availability";

const { db, requireUser } = vi.hoisted(() => ({
  db: {
    vehicle: { findMany: vi.fn() },
    reservation: { findMany: vi.fn() },
    sinistre: { findMany: vi.fn() },
    maintenanceRecord: { findMany: vi.fn() },
  },
  requireUser: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/api-auth", () => ({ requireUser }));
import { GET } from "@/app/api/calendar/availability/route";

describe("Calendar availability", () => {
  const reads = [db.vehicle.findMany, db.reservation.findMany, db.sinistre.findMany, db.maintenanceRecord.findMany];
  const today = "2026-12-03";
  const dates = { from: today, to: "2027-01-02" };
  const request = (from = dates.from, to = dates.to) =>
    GET(new NextRequest(`http://localhost/api/calendar/availability?from=${from}&to=${to}`));
  const vehicle = (id: string, status = "available", reservations: { status: string; endDate: Date }[] = []) =>
    ({ id, brand: "Test", model: id, plate: id, status, reservations });
  beforeEach(() => {
    vi.resetAllMocks();
    requireUser.mockResolvedValue({ ok: true, user: { role: "admin" } });
    for (const read of reads) read.mockResolvedValue([]);
  });

  it("accepts a whole-day period across months and rejects invalid, reversed, past and oversized periods", () => {
    const window = parseAvailabilityWindow(dates, today);
    expect(window).not.toBeNull();
    expect(dateDuJourMaroc(window!.start)).toBe(today);
    expect(dateDuJourMaroc(window!.end)).toBe("2027-01-02");
    expect(dateDuJourMaroc(new Date(+window!.end + 1))).toBe("2027-01-03");
    for (const [from, to] of [
      ["2026-12-02", "2026-12-03"], ["2026-12-20", "2026-12-19"],
      ["2026-12-03", "2027-01-03"], ["2027-02-29", "2027-02-29"], ["invalid", ""],
    ]) expect(parseAvailabilityWindow({ from, to }, today)).toBeNull();
  });

  it("does not read any fleet data without an authorized calendar session", async () => {
    requireUser.mockResolvedValueOnce({ ok: false, response: new Response(null, { status: 401 }) });
    expect((await request()).status).toBe(401);
    for (const role of ["comptable", "agent"]) {
      requireUser.mockResolvedValueOnce({ ok: true, user: { role } });
      expect((await request()).status).toBe(403);
    }
    expect((await request("bad", "bad")).status).toBe(400);
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });

  it("returns only available vehicles and clearly separates known blocks from uncertain availability", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    try {
      db.vehicle.findMany.mockResolvedValue([
        vehicle("free"), vehicle("later", "reserved", [{ status: "confirmed", endDate: new Date("2027-01-10T12:00:00Z") }]),
        vehicle("booked"), vehicle("blocked"), vehicle("in-workshop"), vehicle("out", "out_of_service"),
        vehicle("scheduled"), vehicle("late", "rented", [{ status: "active", endDate: new Date("2026-12-02T12:00:00Z") }]),
        vehicle("unverified", "reserved"),
      ]);
      db.reservation.findMany.mockResolvedValue([{ vehicleId: "booked" }]);
      db.sinistre.findMany.mockResolvedValue([{ vehicleId: "blocked" }]);
      db.maintenanceRecord.findMany.mockResolvedValue([
        { vehicleId: "in-workshop", status: "in_progress" }, { vehicleId: "scheduled", status: "scheduled" },
      ]);
      const response = await request();
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const data = await response.json();
      expect(data.available.map((v: { id: string }) => v.id)).toEqual(["free", "later"]);
      expect(data.review).toMatchObject([
        { id: "scheduled", reason: "scheduled" }, { id: "late", reason: "lateReturn" }, { id: "unverified", reason: "vehicleStatus" },
      ]);
      expect(data.unavailable).toBe(4);
      expect(data.available[0]).not.toHaveProperty("reservations");
      expect(db.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ status: { in: ["pending", "confirmed", "active"] } }),
      }));
      expect(db.sinistre.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ immobilisationFinReelle: null }),
      }));
    } finally {
      vi.useRealTimers();
    }
  });
});

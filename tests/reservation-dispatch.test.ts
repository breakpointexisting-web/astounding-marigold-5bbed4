import { describe, expect, it } from "vitest";
import { DEFAULT_DISPATCH_FILTERS, isLateDispatchDeparture, isLateDispatchReturn, matchesDispatchFilters, mobileReservationGroup, rentalProgress, reservationBalance } from "@/lib/reservation-dispatch";

const active = {
  status: "active",
  startDate: "2026-08-07T09:00:00Z",
  endDate: "2026-08-10T08:00:00Z",
  actualStartDate: "2026-08-10T18:30:00Z",
  totalTTC: 2400,
  paidAmount: 600,
  vehicle: { categoryId: "suv", category: { id: "suv" } },
};

describe("reservation dispatch data", () => {
  it("uses the dashboard's Casablanca day boundary for active returns", () => {
    const marocMidnight = new Date("2026-08-11T00:30:00+01:00");
    expect(isLateDispatchReturn(active, marocMidnight)).toBe(true);
    expect(isLateDispatchReturn({ ...active, status: "completed" }, marocMidnight)).toBe(false);
    expect(isLateDispatchReturn({ ...active, endDate: "2026-08-11T10:00:00+01:00" }, marocMidnight)).toBe(false);
  });

  it("marks a missed departure only before keys have been handed over", () => {
    const upcoming = { ...active, status: "confirmed", actualStartDate: null };
    expect(isLateDispatchDeparture(upcoming, new Date("2026-08-07T09:01:00Z"))).toBe(true);
    expect(isLateDispatchDeparture(upcoming, new Date("2026-08-07T08:59:00Z"))).toBe(false);
    expect(isLateDispatchDeparture(active, new Date("2026-08-07T10:00:00Z"))).toBe(false);
  });

  it("counts the civil day from actual handover and caps progress at the booked duration", () => {
    expect(rentalProgress(active, 3, new Date("2026-08-10T10:00:00Z"))).toBeNull();
    expect(rentalProgress(active, 3, new Date("2026-08-10T23:30:00Z"))).toBe(2);
    expect(rentalProgress(active, 3, new Date("2026-08-15T12:00:00Z"))).toBe(3);
    expect(rentalProgress({ ...active, status: "pending" }, 3, new Date("2026-08-15T12:00:00Z"))).toBeNull();
  });

  it("can combine civil period, category and known outstanding balance", () => {
    const filters = { ...DEFAULT_DISPATCH_FILTERS, from: "2026-08-10", to: "2026-08-12", category: "suv", unpaid: true };
    expect(matchesDispatchFilters(active, filters)).toBe(true);
    expect(matchesDispatchFilters(active, { ...filters, from: "2026-08-11" })).toBe(false);
    expect(matchesDispatchFilters(active, { ...filters, category: "city" })).toBe(false);
    expect(matchesDispatchFilters(active, { ...filters, to: "2026-08-09" })).toBe(false);
    expect(matchesDispatchFilters({ ...active, paidAmount: NaN }, filters)).toBe(false);
    expect(reservationBalance(2400, 600)).toBe(1800);
    expect(reservationBalance(2400, 2500)).toBe(0);
    expect(reservationBalance(2400, NaN)).toBeNull();
  });
});

describe("mobile reservation groups", () => {
  const now = new Date("2026-08-11T10:00:00+01:00");
  const future = { startDate: "2027-10-04T09:00:00Z", endDate: "2027-10-07T10:00:00Z" };

  it("puts a missed pending or confirmed departure in late, even today", () => {
    for (const status of ["pending", "confirmed"]) {
      expect(mobileReservationGroup({ ...future, startDate: "2026-08-11T08:59:00Z", status }, now)).toBe("late");
      expect(mobileReservationGroup({ ...future, startDate: "2026-08-11T09:00:00Z", status }, now)).toBe("today");
    }
  });

  it("checks the actual handover before putting a future reservation in active", () => {
    expect(mobileReservationGroup({ ...future, status: "active" }, now)).toBe("upcoming");
    expect(mobileReservationGroup({ ...future, status: "active", actualStartDate: "2026-08-10T09:00:00Z" }, now)).toBe("active");
  });

  it("prioritizes late returns, then today's movements, over ongoing rentals", () => {
    expect(mobileReservationGroup(active, now)).toBe("late");
    expect(mobileReservationGroup({ ...active, endDate: "2026-08-11T08:00:00Z" }, now)).toBe("today");
    expect(mobileReservationGroup({ ...active, endDate: "2026-08-12T08:00:00Z" }, now)).toBe("active");
    expect(mobileReservationGroup({ ...active, status: "completed" }, now)).toBe("history");
  });
});

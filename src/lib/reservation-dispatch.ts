import { dateDuJourMaroc } from "@/lib/date-maroc";
import { daysDiff, todayWindow } from "@/lib/cockpit/dashboard-period";

export interface DispatchFilters {
  from: string;
  to: string;
  category: string;
  unpaid: boolean;
}
export const DEFAULT_DISPATCH_FILTERS: DispatchFilters = { from: "", to: "", category: "", unpaid: false };

export function reservationBalance(total: number, paid: number): number | null {
  return Number.isFinite(total) && Number.isFinite(paid) ? Math.max(0, total - paid) : null;
}

type Rental = {
  startDate: string;
  endDate: string;
  status: string;
  actualStartDate?: string | null;
};

export function isLateDispatchReturn(rental: Rental, now: Date): boolean {
  // Same boundary as the dashboard's overdue count: before today's Moroccan day.
  return rental.status === "active" && Date.parse(rental.endDate) < +todayWindow(now).gte;
}

export function isLateDispatchDeparture(rental: Rental, now: Date): boolean {
  // Same departure signal as the dashboard: keys not handed over by start time.
  return rental.status === "confirmed" && rental.actualStartDate == null && Date.parse(rental.startDate) < +now;
}

export function rentalProgress(rental: Rental, days: number, now: Date): number | null {
  if (rental.status !== "active" || !Number.isSafeInteger(days) || days < 1) return null;
  const start = new Date(rental.actualStartDate || rental.startDate);
  if (!Number.isFinite(+start) || now < start) return null;
  const civilDays = daysDiff(start, now);
  return Math.min(days, Math.max(1, civilDays + 1));
}

export function matchesDispatchFilters(
  rental: Rental & { totalTTC: number; paidAmount: number; vehicle: { categoryId?: string; category: { id?: string } } },
  filters: DispatchFilters,
): boolean {
  if (filters.category && (rental.vehicle.categoryId ?? rental.vehicle.category.id) !== filters.category) return false;
  if (filters.unpaid && (reservationBalance(rental.totalTTC, rental.paidAmount) ?? 0) <= 0) return false;
  if (filters.from && filters.to && filters.from > filters.to) return false;
  if (filters.from) {
    const end = new Date(rental.endDate);
    if (!Number.isFinite(+end) || dateDuJourMaroc(end) < filters.from) return false;
  }
  if (filters.to) {
    const start = new Date(rental.startDate);
    if (!Number.isFinite(+start) || dateDuJourMaroc(start) > filters.to) return false;
  }
  return true;
}

export type MobileReservationGroup = "late" | "today" | "active" | "upcoming" | "history";

/** Display groups are exclusive; the saved booking status is not rewritten. */
export function mobileReservationGroup(rental: Rental, now: Date): MobileReservationGroup {
  const { gte, lt } = todayWindow(now);
  const planned = Date.parse(rental.startDate);
  const actual = Date.parse(rental.actualStartDate ?? "");
  const start = Number.isFinite(actual) ? actual : planned;
  const end = Date.parse(rental.endDate);
  const today = (time: number) => time >= +gte && time < +lt;
  if (rental.status === "active" && start <= +now) {
    if (isLateDispatchReturn(rental, now)) return "late";
    return today(start) || today(end) ? "today" : "active";
  }
  if (rental.status === "pending" || rental.status === "confirmed" || rental.status === "active") {
    if (!Number.isFinite(start)) return "history";
    if (start < +now) return "late";
    return today(start) ? "today" : "upcoming";
  }
  return "history";
}

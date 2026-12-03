import { ajouterJours, dateDuJourMaroc, instantEnMaroc } from "@/lib/date-maroc";
import type { JourCivil } from "@/lib/date-maroc";

export interface AvailabilityDates {
  from: string;
  to: string;
}

export const AVAILABILITY_MODULES = ["calendar", "vehicles", "reservations", "maintenance"] as const;
export const MAX_AVAILABILITY_DAYS = 31;
const DAY_MS = 86_400_000;

function parseCivil(value: string): JourCivil | null {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) return null;
  return { annee: date.getUTCFullYear(), mois: date.getUTCMonth() + 1, jour: date.getUTCDate() };
}

export function parseAvailabilityWindow({ from, to }: AvailabilityDates, today: string) {
  const first = parseCivil(from), last = parseCivil(to);
  if (!first || !last || from < today || from > to) return null;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days > MAX_AVAILABILITY_DAYS) return null;
  return { start: instantEnMaroc(first), end: new Date(+instantEnMaroc(ajouterJours(last, 1)) - 1) };
}

const DATE_LABELS = {
  fr: new Intl.DateTimeFormat("fr-MA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
  ar: new Intl.DateTimeFormat("ar-MA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
};

export function formatAvailabilityDates({ from, to }: AvailabilityDates, lang: keyof typeof DATE_LABELS) {
  if (!parseCivil(from) || !parseCivil(to) || from > to) return null;
  const start = new Date(from), end = new Date(to);
  const formatter = DATE_LABELS[lang];
  return from === to ? formatter.format(start) : formatter.formatRange(start, end);
}

// These predicates are also used by reservation creation. Both ends are inclusive.
export function reservationOverlap(startDate: Date, endDate: Date) {
  return {
    status: { in: ["pending", "confirmed", "active"] },
    OR: [
      { AND: [{ startDate: { lte: startDate } }, { endDate: { gte: startDate } }] },
      { AND: [{ startDate: { lte: endDate } }, { endDate: { gte: endDate } }] },
      { AND: [{ startDate: { gte: startDate } }, { endDate: { lte: endDate } }] },
    ],
  };
}

export function immobilisationOverlap(startDate: Date, endDate: Date) {
  return {
    immobilisationDebut: { not: null, lte: endDate },
    immobilisationFinReelle: null,
    OR: [
      { immobilisationFinPrevue: null },
      { immobilisationFinPrevue: { gte: startDate } },
    ],
  };
}

export interface AvailabilityVehicle {
  id: string;
  brand: string;
  model: string;
  plate: string;
}

export type AvailabilityReview = "scheduled" | "lateReturn" | "vehicleStatus";

export interface AvailabilityResult {
  available: AvailabilityVehicle[];
  review: (AvailabilityVehicle & { reason: AvailabilityReview })[];
  unavailable: number;
}

type VehicleWithHolds = AvailabilityVehicle & {
  status: string;
  reservations: { status: string; endDate: Date }[];
};

export function classifyAvailability(
  vehicles: VehicleWithHolds[],
  held: ReadonlySet<string>,
  maintenance: ReadonlySet<string>,
  today: string,
): AvailabilityResult {
  const result: AvailabilityResult = { available: [], review: [], unavailable: 0 };
  for (const { id, brand, model, plate, status, reservations } of vehicles) {
    const vehicle = { id, brand, model, plate };
    if (held.has(id) || status === "maintenance" || status === "out_of_service") {
      result.unavailable++;
    } else if (reservations.some(r => r.status === "active" && dateDuJourMaroc(r.endDate) < today)) {
      result.review.push({ ...vehicle, reason: "lateReturn" });
    } else if (maintenance.has(id)) {
      result.review.push({ ...vehicle, reason: "scheduled" });
    } else if (
      status !== "available" &&
      !(status === "rented" && reservations.some(r => r.status === "active")) &&
      !(status === "reserved" && reservations.some(r => r.status === "pending" || r.status === "confirmed"))
    ) {
      result.review.push({ ...vehicle, reason: "vehicleStatus" });
    } else {
      result.available.push(vehicle);
    }
  }
  return result;
}

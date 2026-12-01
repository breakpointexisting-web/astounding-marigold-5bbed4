import type { DashboardUrlState } from "./dashboard-url";

export interface CatalogueVehicle {
  id: string;
  brand: string;
  model: string;
  plate: string;
  year: number;
  color?: string | null;
  fuelType: string;
  transmission: string;
  seats: number;
  updatedAt?: string | null;
  priceDay: number | null;
  category: { id: string; name: string; basePriceDay: number | null } | null;
}

type Selection = Pick<DashboardUrlState, "brand" | "category" | "sort">;
export const catalogueDefaults = { brand: "all", category: "all", sort: "brand" } as const satisfies Selection;
const brandOrder = new Intl.Collator("fr", { sensitivity: "base", numeric: true });

export function dailyPrice(v: CatalogueVehicle) {
  return v.priceDay ?? v.category?.basePriceDay ?? null;
}

export function selectCatalogue(vehicles: readonly CatalogueVehicle[], { brand, category, sort }: Selection) {
  const matches = vehicles.filter(v => (brand === "all" || v.brand === brand) && (category === "all" || v.category?.id === category));
  matches.sort((a, b) => {
    if (sort !== "brand") {
      const left = dailyPrice(a), right = dailyPrice(b);
      if ((left === null) !== (right === null)) return left === null ? 1 : -1;
      if (left !== null && right !== null && left !== right) return sort === "price-asc" ? left - right : right - left;
    }
    return brandOrder.compare(a.brand, b.brand) || brandOrder.compare(a.model, b.model) || brandOrder.compare(a.plate, b.plate) || a.id.localeCompare(b.id, "fr");
  });
  return { count: matches.length, shown: matches.slice(0, 6) };
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const price = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));

function isCatalogueVehicle(v: unknown): v is CatalogueVehicle {
  if (!record(v)) return false;
  const c = v.category;
  return [v.id, v.brand, v.model, v.plate, v.fuelType, v.transmission].every(s => typeof s === "string" && s.trim() !== "")
    && Number.isInteger(v.year) && Number.isInteger(v.seats) && price(v.priceDay)
    && (v.updatedAt == null || typeof v.updatedAt === "string")
    && (c === null || (record(c) && typeof c.id === "string" && typeof c.name === "string" && price(c.basePriceDay)));
}

export type CatalogueResult = { kind: "ready"; vehicles: readonly CatalogueVehicle[] } | { kind: "unauthorized" } | { kind: "error" };

export async function loadLiveCatalogue(signal: AbortSignal): Promise<CatalogueResult> {
  try {
    const res = await fetch("/api/vehicles?status=available", { credentials: "include", cache: "no-store", signal });
    if (res.status === 401 || res.status === 403) return { kind: "unauthorized" };
    if (!res.ok) return { kind: "error" };
    const rows: unknown = await res.json();
    return Array.isArray(rows) && rows.every(isCatalogueVehicle) ? { kind: "ready", vehicles: rows } : { kind: "error" };
  } catch {
    return { kind: "error" };
  }
}

// Three available examples, matching the demo snapshot. Never passed to a live image or reservation endpoint.
export const demoCatalogue: readonly CatalogueVehicle[] = [
  { id: "demo-zoe", brand: "Renault", model: "ZOE", plate: "DEMO-03", year: 2023, fuelType: "électrique", transmission: "automatique", seats: 5, priceDay: 380, category: { id: "citadine", name: "Citadine", basePriceDay: 290 } },
  { id: "demo-jogger", brand: "Dacia", model: "Jogger", plate: "DEMO-01", year: 2024, fuelType: "essence", transmission: "manuelle", seats: 7, priceDay: null, category: { id: "familiale", name: "Familiale", basePriceDay: 440 } },
  { id: "demo-spring", brand: "Dacia", model: "Spring", plate: "DEMO-02", year: 2023, fuelType: "électrique", transmission: "automatique", seats: 4, priceDay: 320, category: { id: "citadine", name: "Citadine", basePriceDay: 290 } },
];

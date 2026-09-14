"use client";

import { useState, useMemo, useEffect } from "react";
import { SlidersHorizontal, X, SearchX, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import type { PublicVehicle, VehicleCategory } from "@/lib/types";
import { VehicleCard } from "@/components/site/vehicle-card";
import { Select, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLiveVehicles } from "@/components/site/use-live-vehicles";

const TRANSMISSIONS = ["manuelle", "automatique"];
const FUELS = ["essence", "diesel", "hybride", "électrique"];
const SORTS = [
  { value: "default", labelKey: "defaultSort" as const },
  { value: "price_asc", labelKey: "priceAsc" as const },
  { value: "price_desc", labelKey: "priceDesc" as const },
  { value: "year_desc", labelKey: "newest" as const },
  { value: "year_asc", labelKey: "oldest" as const },
] as const;

function normalize(v: string): string {
  return v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/s$/, "")
    .trim();
}

export function FleetExplorer({
  vehicles,
  categories,
}: {
  vehicles: PublicVehicle[];
  categories: VehicleCategory[];
}) {
  const { t } = useI18n();
  const liveVehicles = useLiveVehicles(vehicles);
  const [category, setCategory] = useState("");
  const [transmission, setTransmission] = useState("");
  const [fuel, setFuel] = useState("");
  const [seats, setSeats] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);
  const [sort, setSort] = useState("default");
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("categorie");
    if (!wanted) return;
    const match = categories.find((c) => normalize(c.name) === normalize(wanted));
    if (match) setCategory(match.name);
  }, [categories]);

  const filtered = useMemo(() => {
    let list = [...liveVehicles];
    if (category) list = list.filter((v) => v.category.name === category);
    if (transmission) list = list.filter((v) => v.transmission === transmission);
    if (fuel) list = list.filter((v) => v.fuelType === fuel);
    if (seats > 0) list = list.filter((v) => v.seats >= seats);
    if (maxPrice > 0) list = list.filter((v) => v.category.basePriceDay <= maxPrice);
    if (sort === "price_asc") list.sort((a, b) => a.category.basePriceDay - b.category.basePriceDay);
    else if (sort === "price_desc") list.sort((a, b) => b.category.basePriceDay - a.category.basePriceDay);
    else if (sort === "year_desc") list.sort((a, b) => b.year - a.year);
    else if (sort === "year_asc") list.sort((a, b) => a.year - b.year);
    return list;
  }, [liveVehicles, category, transmission, fuel, seats, maxPrice, sort]);

  const reset = () => {
    setCategory("");
    setTransmission("");
    setFuel("");
    setSeats(0);
    setMaxPrice(0);
    setSort("default");
  };

  const activeChips = [
    category ? { key: "cat", label: category, clear: () => setCategory("") } : null,
    transmission
      ? { key: "tr", label: transmission === "manuelle" ? t.fleet.manual : t.fleet.automatic, clear: () => setTransmission("") }
      : null,
    fuel ? { key: "fu", label: fuel.charAt(0).toUpperCase() + fuel.slice(1), clear: () => setFuel("") } : null,
    seats > 0 ? { key: "se", label: `${seats} places`, clear: () => setSeats(0) } : null,
    maxPrice > 0 ? { key: "pr", label: `≤ ${maxPrice} MAD / jour HT`, clear: () => setMaxPrice(0) } : null,
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  const hasFilters = activeChips.length > 0;

  return (
    <div>
      {/* Barre d'outils premium — compteur éditorial + filtres + tri */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="flex items-baseline gap-2.5">
            <span className="font-display text-[2rem] font-extrabold leading-none tracking-[-0.03em] text-foreground tnum">{filtered.length}</span>
            <span className="text-[13.5px] tracking-[-0.01em] text-foreground-soft">{t.fleet.results} • Prix HT • TVA 20% incluse au total</span>
          </p>
          <p className="mt-2 text-[12px] leading-5 text-foreground-faint">Disponibilité temps réel • Photos ratio 3/2 cohérent • Statuts réels backend</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border-strong bg-white px-4 text-[13px] font-semibold tracking-[-0.01em] text-foreground transition-all duration-200 hover:border-foreground/20 hover:bg-ivory lg:hidden"
            aria-expanded={showFilters}
            aria-controls="arc-fleet-filters"
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            {t.fleet.filters}
            {hasFilters && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red px-1.5 text-[11px] font-bold text-white tnum">
                {activeChips.length}
              </span>
            )}
          </button>

          <div className="hidden items-center gap-2.5 sm:flex">
            <label htmlFor="arc-sort" className="text-[12.5px] font-medium tracking-[-0.01em] text-foreground-faint">
              Trier
            </label>
            <Select
              id="arc-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="w-auto"
              selectClassName="!h-11 !py-1 !pe-10 !ps-4 !text-[13px] !rounded-full !border-border-strong"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {t.fleet[s.labelKey]}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Filtres — panneau éditorial à filets, pas de carte géante */}
      <div id="arc-fleet-filters" className={cn("pt-6", showFilters ? "block" : "hidden lg:block")}>
        <div className="grid grid-cols-2 gap-4 rounded-[1.25rem] border border-border bg-surface p-5 sm:grid-cols-3 sm:p-6 lg:grid-cols-[1.3fr_1fr_1fr_0.8fr_0.9fr] lg:items-end lg:gap-5">
          <label className="col-span-2 block min-w-0 sm:col-span-1">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">Catégorie</span>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t.fleet.all}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="block min-w-0">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">Transmission</span>
            <Select value={transmission} onChange={(e) => setTransmission(e.target.value)}>
              <option value="">{t.fleet.allTrans}</option>
              {TRANSMISSIONS.map((tr) => (
                <option key={tr} value={tr}>
                  {tr === "manuelle" ? t.fleet.manual : t.fleet.automatic}
                </option>
              ))}
            </Select>
          </label>
          <label className="block min-w-0">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">Carburant</span>
            <Select value={fuel} onChange={(e) => setFuel(e.target.value)}>
              <option value="">{t.fleet.allFuel}</option>
              {FUELS.map((f) => (
                <option key={f} value={f}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </option>
              ))}
            </Select>
          </label>
          <label className="block min-w-0">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">Places min</span>
            <Select value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
              <option value={0}>{t.fleet.allSeats}</option>
              {[2, 4, 5, 7].map((s) => (
                <option key={s} value={s}>
                  {s} places
                </option>
              ))}
            </Select>
          </label>
          <label className="col-span-2 block min-w-0 sm:col-span-1">
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">Prix max / jour HT</span>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={maxPrice || ""}
              placeholder="MAD HT"
              onChange={(e) => setMaxPrice(Number(e.target.value))}
            />
          </label>
        </div>

        {hasFilters && (
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-white py-1.5 pe-2.5 ps-3.5 text-[12px] font-medium tracking-[-0.01em] text-foreground transition-all duration-200 hover:border-red/30 hover:text-red-deep"
              >
                {chip.label}
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink/[0.06] transition-colors group-hover:bg-red-soft">
                  <X className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={reset}
              className="text-[13px] font-semibold tracking-[-0.01em] text-foreground-soft underline decoration-border-strong underline-offset-4 transition-colors hover:text-red-deep"
            >
              {t.fleet.reset}
            </button>
          </div>
        )}
      </div>

      {/* Tri mobile */}
      <div className="mt-5 flex items-center gap-3 sm:hidden">
        <label htmlFor="arc-sort-mobile" className="whitespace-nowrap text-[13px] font-medium text-foreground-faint">
          Trier
        </label>
        <Select
          id="arc-sort-mobile"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          selectClassName="!py-2.5 !text-[13px]"
          className="flex-1"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {t.fleet[s.labelKey]}
            </option>
          ))}
        </Select>
      </div>

      {/* Résultats — grille premium, ratio cohérent, espace */}
      {filtered.length > 0 ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
          {filtered.map((v) => (
            <VehicleCard key={v.id} vehicle={v} />
          ))}
        </div>
      ) : (
        <div className="mt-10 rounded-[1.5rem] border border-dashed border-border-strong bg-surface px-6 py-16 text-center sm:py-20">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-border bg-warm-white">
            <SearchX className="h-6 w-6 text-foreground-faint" aria-hidden="true" />
          </div>
          <p className="mt-6 font-display text-[18px] font-bold tracking-[-0.02em] text-foreground">{t.fleet.noResult}</p>
          <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-6 text-foreground-soft">{t.fleet.noResultDesc}</p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-white px-5 text-[13.5px] font-semibold tracking-[-0.01em] text-foreground transition-all duration-200 hover:border-red/30 hover:text-red-deep"
          >
            {t.fleet.reset}
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

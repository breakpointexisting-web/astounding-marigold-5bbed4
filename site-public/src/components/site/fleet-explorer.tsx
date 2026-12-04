"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CarFront, SlidersHorizontal, X } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy, categoryLabel } from "@/lib/brand-copy";
import type { PublicVehicle, VehicleCategory } from "@/lib/types";
import type { Journey } from "@/lib/journey";
import { validDate } from "@/lib/journey";
import { VehicleCard } from "./vehicle-card";
import { Select, Input, FieldLabel } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const sorts = [
  { value: "default", key: "defaultSort" },
  { value: "price_asc", key: "priceAsc" },
  { value: "price_desc", key: "priceDesc" },
  { value: "year_desc", key: "newest" },
  { value: "year_asc", key: "oldest" },
] as const;

export function FleetExplorer({
  vehicles,
  categories,
  initialCategory = "",
  journey,
}: {
  vehicles: PublicVehicle[];
  categories: VehicleCategory[];
  initialCategory?: string;
  journey?: Journey;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const [category, setCategory] = useState(
    categories.some((c) => c.name === initialCategory) ? initialCategory : "",
  );
  const [transmission, setTransmission] = useState("");
  const [fuel, setFuel] = useState("");
  const [seats, setSeats] = useState(0);
  const [maxPrice, setMaxPrice] = useState(0);
  const [sort, setSort] = useState("default");
  const [showFilters, setShowFilters] = useState(false);
  const count = [transmission, fuel, seats, maxPrice].filter(Boolean).length;
  const hasFilters = !!(category || count);
  const filtered = useMemo(() => {
    const result = vehicles.filter(
      (v) =>
        (!category || v.category.name === category) &&
        (!transmission || v.transmission === transmission) &&
        (!fuel || v.fuelType === fuel) &&
        (!seats || v.seats >= seats) &&
        (!maxPrice || v.priceDay <= maxPrice),
    );
    if (sort === "price_asc")
      result.sort((a, b) => a.priceDay - b.priceDay);
    if (sort === "price_desc")
      result.sort((a, b) => b.priceDay - a.priceDay);
    if (sort === "year_desc") result.sort((a, b) => b.year - a.year);
    if (sort === "year_asc") result.sort((a, b) => a.year - b.year);
    return result;
  }, [vehicles, category, transmission, fuel, seats, maxPrice, sort]);
  function reset() {
    setCategory("");
    setTransmission("");
    setFuel("");
    setSeats(0);
    setMaxPrice(0);
    setSort("default");
  }
  const dateFormat = (value: string) =>
    new Date(value).toLocaleDateString(locale === "fr" ? "fr-MA" : "ar-MA", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  return (
    <div>
      {validDate(journey?.start) && validDate(journey?.end) && (
        <div className="journey-summary">
          <div>
            <p className="micro-label">{c.selectedJourney}</p>
            <strong>
              {dateFormat(journey.start)} — {dateFormat(journey.end)}
            </strong>
            <p>{journey.pickup}</p>
            <p>{c.availabilityNote}</p>
          </div>
          <Link href="/#recherche" className="text-link">
            {c.modify}
          </Link>
        </div>
      )}
      <div
        className="fleet-tabs !mt-0"
        role="group"
        aria-label={t.fleet.category}
      >
        <button
          type="button"
          className="fleet-tab"
          aria-pressed={!category}
          onClick={() => setCategory("")}
        >
          {t.fleet.all}
        </button>
        {categories.map((cat) => (
          <button
            type="button"
            key={cat.id}
            className="fleet-tab"
            aria-pressed={category === cat.name}
            onClick={() => setCategory(cat.name)}
          >
            {categoryLabel(cat.name, locale)}
          </button>
        ))}
      </div>
      <div className="filter-toolbar">
        <div className="filter-toolbar-top">
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="filter-toggle"
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              aria-controls="fleet-filters"
            >
              {showFilters ? (
                <X aria-hidden="true" />
              ) : (
                <SlidersHorizontal aria-hidden="true" />
              )}
              {c.filters}
              {count > 0 && <span className="filter-count">{count}</span>}
            </button>
            {hasFilters && (
              <button
                type="button"
                className="filters-reset hidden sm:block"
                onClick={reset}
              >
                {t.fleet.reset}
              </button>
            )}
          </div>
          <div className="sort-control">
            <label htmlFor="fleet-sort">{t.fleet.sort}</label>
            <Select
              aria-label={t.fleet.sort}
              id="fleet-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {sorts.map((s) => (
                <option value={s.value} key={s.value}>
                  {t.fleet[s.key]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {showFilters && (
          <div id="fleet-filters">
            <div className="filters-grid">
              <div>
                <FieldLabel htmlFor="filter-transmission">
                  {t.fleet.transmission}
                </FieldLabel>
                <Select
                  id="filter-transmission"
                  value={transmission}
                  onChange={(e) => setTransmission(e.target.value)}
                >
                  <option value="">{t.fleet.allTrans}</option>
                  <option value="manuelle">{t.fleet.manual}</option>
                  <option value="automatique">{t.fleet.automatic}</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="filter-fuel">{t.fleet.fuel}</FieldLabel>
                <Select
                  id="filter-fuel"
                  value={fuel}
                  onChange={(e) => setFuel(e.target.value)}
                >
                  <option value="">{t.fleet.allFuel}</option>
                  {["essence", "diesel", "hybride", "électrique"].map(
                    (f, i) => (
                      <option key={f} value={f}>
                        {locale === "ar"
                          ? ["بنزين", "ديزل", "هجين", "كهربائي"][i]
                          : f.charAt(0).toUpperCase() + f.slice(1)}
                      </option>
                    ),
                  )}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="filter-seats">{t.fleet.seats}</FieldLabel>
                <Select
                  id="filter-seats"
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value))}
                >
                  <option value={0}>{t.fleet.allSeats}</option>
                  {[2, 4, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} {t.vehicleDetail.seats}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="filter-price">
                  {t.fleet.maxPrice}
                </FieldLabel>
                <Input
                  id="filter-price"
                  type="number"
                  min={0}
                  step={10}
                  value={maxPrice || ""}
                  placeholder="MAD"
                  onChange={(e) =>
                    setMaxPrice(Math.max(0, Number(e.target.value) || 0))
                  }
                />
              </div>
            </div>
            {hasFilters && (
              <button type="button" className="filters-reset" onClick={reset}>
                {t.fleet.reset}
              </button>
            )}
          </div>
        )}
      </div>
      <p className="results-count" role="status" aria-live="polite">
        {filtered.length}{" "}
        {filtered.length === 1 ? c.resultSingular : c.resultPlural}
      </p>
      {filtered.length ? (
        <>
          <h2 className="sr-only">{t.fleet.title}</h2>
          <div className="vehicle-grid">
            {filtered.map((vehicle) => (
              <VehicleCard key={vehicle.id} vehicle={vehicle} journey={journey} />
            ))}
          </div>
        </>
      ) : (
        <div className="empty-state">
          <CarFront aria-hidden="true" />
          <h2>{c.emptyTitle}</h2>
          <p>{c.emptyDesc}</p>
          <Button variant="outline" onClick={reset}>
            {t.fleet.reset}
          </Button>
        </div>
      )}
      <p className="fleet-footnote mt-8">{c.fleetFootnote}</p>
    </div>
  );
}

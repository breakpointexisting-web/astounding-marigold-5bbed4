"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CalendarDays, MapPin, Route } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import { Button } from "@/components/ui/button";
import { buildISO, toDateInput, addDays, journeyQuery } from "@/lib/journey";

export function RentalSearch() {
  const { locale, t } = useI18n();
  const c = brandCopy[locale];
  const router = useRouter();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [pickupIndex, setPickupIndex] = useState("");
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const locations = t.booking.pickupLocations;
  const minDate = toDateInput(new Date());
  const minReturn = start
    ? toDateInput(addDays(new Date(`${start}T12:00`), 1))
    : minDate;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!buildISO(start) || !buildISO(end) || end <= start) {
      setError(true);
      return;
    }
    setError(false);
    setPending(true);
    const location = locations[Number(pickupIndex)];
    router.push(
      `/vehicules${journeyQuery({ start: buildISO(start), end: buildISO(end), pickup: location, dropoff: location })}`,
    );
  }
  return (
    <form
      className="rental-search"
      id="recherche"
      onSubmit={submit}
      aria-label={c.searchTitle}
    >
      <div className="rental-search-top">
        <span>
          <Route aria-hidden="true" />
          {c.searchTitle}
        </span>
        <span className="search-caption">{c.searchNote}</span>
      </div>
      <div className="rental-search-fields">
        <div className="search-field">
          <label htmlFor="search-pickup">
            <MapPin aria-hidden="true" />
            {c.searchLocation}
          </label>
          <select
            id="search-pickup"
            className="arc-select"
            value={pickupIndex}
            required
            onChange={(e) => setPickupIndex(e.target.value)}
          >
            <option value="" disabled>
              {c.searchLocationPlaceholder}
            </option>
            {locations.map((location, index) => (
              <option key={index} value={index}>
                {location}
              </option>
            ))}
          </select>
        </div>
        <div className="search-field">
          <label htmlFor="search-start">
            <CalendarDays aria-hidden="true" />
            {c.searchStart}
          </label>
          <input
            id="search-start"
            type="date"
            min={minDate}
            value={start}
            required
            onChange={(e) => {
              setStart(e.target.value);
              setError(false);
              if (end && e.target.value >= end) setEnd("");
            }}
          />
        </div>
        <div className="search-field">
          <label htmlFor="search-end">
            <CalendarDays aria-hidden="true" />
            {c.searchEnd}
          </label>
          <input
            id="search-end"
            type="date"
            min={minReturn}
            value={end}
            required
            aria-invalid={error || undefined}
            aria-describedby={error ? "search-error" : undefined}
            onChange={(e) => {
              setEnd(e.target.value);
              setError(false);
            }}
          />
        </div>
        <Button type="submit" variant="red" size="lg" disabled={pending}>
          {pending ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            c.searchSubmit
          )}
          <ArrowUpRight className="directional" aria-hidden="true" />
          {pending && <span className="sr-only">{c.loading}</span>}
        </Button>
      </div>
      {error && (
        <p id="search-error" role="alert" className="search-error">
          {c.searchError}
        </p>
      )}
    </form>
  );
}

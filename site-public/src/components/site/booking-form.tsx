"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Info,
  ShieldCheck,
} from "lucide-react";
import { formatMAD } from "@/lib/format";
import { vehicleOptions } from "@/lib/content";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import { localizeBookingError, pickupOptions } from "@/lib/messages";
import {
  addDays,
  buildISO,
  toDateInput,
  validDate,
  type Journey,
} from "@/lib/journey";
import type { PublicVehicle, PricingResult } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea, FieldLabel } from "@/components/ui/input";

export { RentalSearch as VehicleSearchForm } from "./rental-search";

type Quote = {
  key: string;
  status: "loading" | "ready" | "error";
  available: boolean;
  pricing: PricingResult | null;
};
const dateParts = (value: string) => {
  const date = new Date(value);
  return {
    date: toDateInput(date),
    time: `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
  };
};

export function BookingForm({
  vehicle,
  preset,
  isDemo = false,
}: {
  vehicle: PublicVehicle;
  preset?: Journey;
  isDemo?: boolean;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const router = useRouter();
  const locations = t.booking.pickupLocations;
  const initialStart = validDate(preset?.start)
    ? dateParts(preset.start)
    : { date: toDateInput(addDays(new Date(), 1)), time: "09:00" };
  const initialEnd = validDate(preset?.end)
    ? dateParts(preset.end)
    : {
        date: toDateInput(addDays(new Date(`${initialStart.date}T12:00`), 2)),
        time: "09:00",
      };
  const [startDate, setStartDate] = useState(initialStart.date);
  const [endDate, setEndDate] = useState(initialEnd.date);
  const [startTime, setStartTime] = useState(initialStart.time);
  const [endTime, setEndTime] = useState(initialEnd.time);
  const [pickup, setPickup] = useState(preset?.pickup || locations[0] || "");
  const [dropoff, setDropoff] = useState(
    preset?.dropoff || preset?.pickup || locations[0] || "",
  );
  const [client, setClient] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    cin: "",
    passportNumber: "",
    licenseNumber: "",
    licenseCountry: "Maroc",
    nationality: "",
    address: "",
    city: "",
    message: "",
  });
  const [options, setOptions] = useState<string[]>([]);
  const [quote, setQuote] = useState<Quote>({
    key: "",
    status: "loading",
    available: false,
    pricing: null,
  });
  const [retry, setRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ kind: "dates" | "availability" | "unavailable" | "api"; message?: string } | null>(null);
  const errorText = error?.kind === "dates" ? t.booking.errorDates : error?.kind === "availability" ? c.availabilityError : error?.kind === "unavailable" ? t.booking.unavailableMsg : error?.kind === "api" ? localizeBookingError(error.message, locale) || t.contact.form.error : "";
  const errorRef = useRef<HTMLDivElement>(null);
  const requestInFlight = useRef(false);
  const startISO = buildISO(startDate, startTime);
  const endISO = buildISO(endDate, endTime);
  const datesValid =
    !!startISO &&
    !!endISO &&
    new Date(endISO).getTime() > new Date(startISO).getTime() &&
    startDate >= toDateInput(new Date());
  const optionString = useMemo(() => [...options].sort().join(","), [options]);
  const quoteKey = `${vehicle.id}|${startISO}|${endISO}|${optionString}`;
  const quoteCurrent = quote.key === quoteKey;
  const checking = datesValid && (!quoteCurrent || quote.status === "loading");
  const price = quoteCurrent && quote.status === "ready" ? quote.pricing : null;
  const availabilityError = quoteCurrent && quote.status === "error";
  const unavailable =
    quoteCurrent && quote.status === "ready" && !quote.available;

  useEffect(() => {
    if (!datesValid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setQuote({
        key: quoteKey,
        status: "loading",
        available: false,
        pricing: null,
      });
      try {
        const params = new URLSearchParams({
          vehicleId: vehicle.id,
          startDate: startISO,
          endDate: endISO,
          options: optionString,
        });
        const response = await fetch(`/api/public/availability?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Availability unavailable");
        const data = await response.json();
        if (!data.pricing || typeof data.available !== "boolean")
          throw new Error("Invalid quote");
        if (!controller.signal.aborted)
          setQuote({
            key: quoteKey,
            status: "ready",
            available: data.available,
            pricing: data.pricing,
          });
      } catch {
        if (!controller.signal.aborted)
          setQuote({
            key: quoteKey,
            status: "error",
            available: false,
            pricing: null,
          });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [vehicle.id, startISO, endISO, optionString, datesValid, quoteKey, retry]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  const update =
    (key: keyof typeof client) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setClient((previous) => ({ ...previous, [key]: event.target.value }));
  const label = (id: string) =>
    t.booking.optionLabels[id as keyof typeof t.booking.optionLabels] ||
    vehicleOptions.find((option) => option.id === id)?.label ||
    id;
  const toggleOption = (id: string) =>
    setOptions((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (requestInFlight.current) return;
    if (!datesValid) {
      setError({ kind: "dates" });
      return;
    }
    if (!quoteCurrent || quote.status !== "ready" || !quote.available) {
      setError({ kind: "availability" });
      return;
    }
    requestInFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/public/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: vehicle.id,
          startDate: startISO,
          endDate: endISO,
          pickupLocation: pickup,
          dropoffLocation: dropoff,
          ...client,
          cin: client.cin || undefined,
          passportNumber: client.passportNumber || undefined,
          licenseNumber: client.licenseNumber || undefined,
          options,
        }),
      });
      const data = await response.json();
      if (response.ok && data.reservation?.reference) {
        router.push(
          `/reservation/confirme/${encodeURIComponent(data.reservation.reference)}`,
        );
        return;
      }
      if (response.status === 409) {
        setQuote((previous) => ({ ...previous, available: false }));
        setError({ kind: "unavailable" });
      } else setError({ kind: "api", message: typeof data.error === "string" ? data.error : undefined });
    } catch {
      setError({ kind: "api" });
    }
    setSubmitting(false);
    requestInFlight.current = false;
  }

  return (
    <form
      onSubmit={submit}
      className="booking-form"
      aria-label={t.booking.title}
    >
      {isDemo && (
        <p className="form-feedback form-feedback--info">
          <Info aria-hidden="true" />
          {c.demoBooking}
        </p>
      )}
      <section className="booking-step" aria-labelledby="booking-period">
        <StepLabel n={1} id="booking-period" title={t.booking.period} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel htmlFor="booking-start">
              {t.booking.startDate}
            </FieldLabel>
            <Input
              id="booking-start"
              type="date"
              value={startDate}
              min={toDateInput(new Date())}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-start-time">
              {t.booking.startTime}
            </FieldLabel>
            <Input
              id="booking-start-time"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-end">{t.booking.endDate}</FieldLabel>
            <Input
              id="booking-end"
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-invalid={!datesValid || undefined}
              aria-describedby={!datesValid ? "booking-date-error" : undefined}
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-end-time">
              {t.booking.endTime}
            </FieldLabel>
            <Input
              id="booking-end-time"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="booking-pickup">{t.booking.pickup}</FieldLabel>
            <Select
              id="booking-pickup"
              value={pickup}
              onChange={(e) => setPickup(e.target.value)}
              required
            >
              {!pickupOptions(locale, pickup).some(option => option.value === pickup) && (
                <option value={pickup}>{pickup}</option>
              )}
              {pickupOptions(locale, pickup).map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="booking-dropoff">
              {t.booking.dropoff}
            </FieldLabel>
            <Select
              id="booking-dropoff"
              value={dropoff}
              onChange={(e) => setDropoff(e.target.value)}
              required
            >
              {!pickupOptions(locale, dropoff).some(option => option.value === dropoff) && (
                <option value={dropoff}>{dropoff}</option>
              )}
              {pickupOptions(locale, dropoff).map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div
          className="booking-pricing"
          aria-live="polite"
          aria-atomic="true"
          aria-busy={checking}
        >
          {!datesValid ? (
            <p
              id="booking-date-error"
              className="form-feedback form-feedback--error"
              role="alert"
            >
              <AlertCircle aria-hidden="true" />
              {t.booking.errorDates}
            </p>
          ) : checking ? (
            <p className="flex items-center gap-3 text-sm text-muted-foreground">
              <span className="spinner" aria-hidden="true" />
              {t.booking.checkAvail}
            </p>
          ) : availabilityError ? (
            <div>
              <p className="form-feedback form-feedback--error">
                <AlertCircle aria-hidden="true" />
                {c.availabilityError}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setRetry((value) => value + 1)}
              >
                {c.retry}
              </Button>
            </div>
          ) : unavailable ? (
            <p className="form-feedback form-feedback--error">
              <AlertCircle aria-hidden="true" />
              {t.booking.unavailableMsg}
            </p>
          ) : price ? (
            <>
              <dl>
                <div>
                  <dt>{t.booking.duration}</dt>
                  <dd>
                    {price.days}{" "}
                    {price.days > 1 ? t.booking.days : t.booking.day}
                  </dd>
                </div>
                <div>
                  <dt>{t.booking.vehicleHT}</dt>
                  <dd>{formatMAD(price.dailyPriceHT)}</dd>
                </div>
                {price.optionsHT > 0 && (
                <div>
                  <dt>{t.booking.optionsHT}</dt>
                  <dd>{formatMAD(price.optionsHT)}</dd>
                </div>
                )}
              </dl>
              <div className="booking-total">
                <span>{t.booking.totalTTC}</span>
                <strong>{formatMAD(price.totalTTC)}</strong>
              </div>
              <p className="form-help mt-2">{t.common.tvaIncluded}</p>
              <p className="form-help mt-4">
                {t.booking.estimatedDeposit} : {formatMAD(price.depositAmount)}{" "}
                {t.booking.returned}
              </p>
            </>
          ) : null}
        </div>
      </section>
      <section className="booking-step" aria-labelledby="booking-options">
        <StepLabel
          n={2}
          id="booking-options"
          title={t.booking.options}
          optional
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {vehicleOptions.map((option) => (
            <button
              type="button"
              key={option.id}
              className="booking-option"
              onClick={() => toggleOption(option.id)}
              aria-pressed={options.includes(option.id)}
            >
              <span className="option-check" aria-hidden="true">
                {options.includes(option.id) && <Check />}
              </span>
              <span>{label(option.id)}</span>
              <span className="option-price">
                +{formatMAD(option.pricePerDayHT)}
                {t.common.perDay}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="booking-step" aria-labelledby="booking-client">
        <StepLabel n={3} id="booking-client" title={t.booking.yourInfo} />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="firstName">{t.booking.firstName}</FieldLabel>
            <Input
              id="firstName"
              name="given-name"
              autoComplete="given-name"
              required
              maxLength={80}
              value={client.firstName}
              onChange={update("firstName")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="lastName">{t.booking.lastName}</FieldLabel>
            <Input
              id="lastName"
              name="family-name"
              autoComplete="family-name"
              required
              maxLength={80}
              value={client.lastName}
              onChange={update("lastName")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-phone">{t.booking.phone}</FieldLabel>
            <Input
              id="booking-phone"
              type="tel"
              name="tel"
              autoComplete="tel"
              required
              minLength={8}
              maxLength={30}
              placeholder="+212 …"
              value={client.phone}
              onChange={update("phone")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-email">{t.booking.email}</FieldLabel>
            <Input
              id="booking-email"
              type="email"
              name="email"
              autoComplete="email"
              maxLength={160}
              value={client.email}
              onChange={update("email")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-cin">{t.booking.cin}</FieldLabel>
            <Input
              id="booking-cin"
              maxLength={30}
              value={client.cin}
              onChange={update("cin")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-passport">
              {t.booking.passport}
            </FieldLabel>
            <Input
              id="booking-passport"
              maxLength={30}
              value={client.passportNumber}
              onChange={update("passportNumber")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-license">
              {t.booking.license}
            </FieldLabel>
            <Input
              id="booking-license"
              maxLength={40}
              value={client.licenseNumber}
              onChange={update("licenseNumber")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-license-country">
              {t.booking.licenseCountry}
            </FieldLabel>
            <Input
              id="booking-license-country"
              maxLength={60}
              value={client.licenseCountry}
              onChange={update("licenseCountry")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-nationality">
              {t.booking.nationality}
            </FieldLabel>
            <Input
              id="booking-nationality"
              maxLength={60}
              value={client.nationality}
              onChange={update("nationality")}
            />
          </div>
          <div>
            <FieldLabel htmlFor="booking-city">{t.booking.city}</FieldLabel>
            <Input
              id="booking-city"
              name="address-level2"
              autoComplete="address-level2"
              maxLength={80}
              value={client.city}
              onChange={update("city")}
            />
          </div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="booking-address">
              {t.booking.address}
            </FieldLabel>
            <Input
              id="booking-address"
              name="street-address"
              autoComplete="street-address"
              maxLength={200}
              value={client.address}
              onChange={update("address")}
            />
          </div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="booking-message">
              {t.booking.message}
            </FieldLabel>
            <Textarea
              id="booking-message"
              maxLength={2000}
              value={client.message}
              placeholder={t.booking.messagePh}
              onChange={update("message")}
            />
          </div>
        </div>
      </section>
      <div>
        <label className="booking-legal">
          <input type="checkbox" required />
          <span>
            {c.bookingConsent}{" "}
            <Link href="/conditions" target="_blank" rel="noopener">
              {c.conditions}
            </Link>{" "}
            {locale === "fr" ? "et la " : "و"}
            <Link href="/confidentialite" target="_blank" rel="noopener">
              {t.common.privacy.toLowerCase()}
            </Link>
            .
          </span>
        </label>
        <p className="form-help mt-4 flex items-center gap-2">
          <ShieldCheck size={13} aria-hidden="true" />
          {c.bookingPrivacy}
        </p>
      </div>
      {error && (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="form-feedback form-feedback--error"
        >
          <AlertCircle aria-hidden="true" />
          {errorText}
        </div>
      )}
      <Button
        type="submit"
        variant="red"
        size="lg"
        disabled={
          submitting ||
          checking ||
          unavailable ||
          availabilityError ||
          !datesValid
        }
        className="w-full"
      >
        {submitting ? (
          <>
            <span className="spinner" aria-hidden="true" />
            {t.booking.sending}
          </>
        ) : (
          <>
            {unavailable ? t.booking.unavailable : t.booking.confirm}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </>
        )}
      </Button>
      <p className="form-help mt-3 text-center">{t.common.tvaIncluded}</p>
    </form>
  );
}

function StepLabel({
  n,
  id,
  title,
  optional,
}: {
  n: number;
  id: string;
  title: string;
  optional?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="booking-step-title">
      <span>0{n}</span>
      <div>
        <h2 id={id}>{title}</h2>
        {optional && <p>{t.booking.optional}</p>}
      </div>
    </div>
  );
}

"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, CalendarCheck, MapPin, Loader2, TriangleAlert, Gauge, ReceiptText, ShieldCheck, ArrowRight } from "lucide-react";
import { formatSlug, cn } from "@/lib/utils";
import { formatMAD } from "@/lib/format";
import { vehicleOptions } from "@/lib/content";
import { useI18n } from "@/components/site/i18n-provider";
import type { PublicVehicle, PricingResult } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input, Select, FieldLabel } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { VehicleImage } from "@/components/site/vehicle-card";
import { isVehicleBookable } from "@/lib/vehicle-status";

function optionLabel(id: string, t: any): string {
  const opt = vehicleOptions.find((o) => o.id === id);
  return t?.booking?.optionLabels?.[id] ?? (opt ? opt.label : id);
}

function slug(vehicle: PublicVehicle) {
  return formatSlug(vehicle.brand, vehicle.model);
}

function buildISO(date: string, time: string) {
  return new Date(`${date}T${time}`).toISOString();
}

function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ============================================================
// FORMULAIRE RAPIDE — console du hero (premium, aéré)
// ============================================================
export function VehicleSearchForm({ vehicles }: { vehicles: PublicVehicle[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const locations = t.booking.pickupLocations;
  const bookableVehicles = vehicles.filter((v) => isVehicleBookable(v.status));
  const [vehicleId, setVehicleId] = useState(bookableVehicles[0]?.id || "");
  const [startDate, setStartDate] = useState(toDateInput(new Date()));
  const [endDate, setEndDate] = useState(toDateInput(addDays(new Date(), 2)));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("09:00");
  const [pickup, setPickup] = useState(locations[0]);
  const [dropoff, setDropoff] = useState(locations[0]);

  const vehicle = bookableVehicles.find((v) => v.id === vehicleId) || bookableVehicles[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicle) return;
    const params = new URLSearchParams({
      start: buildISO(startDate, startTime),
      end: buildISO(endDate, endTime),
      pickup: pickup,
      dropoff: dropoff,
    });
    router.push(`/reservation/${slug(vehicle)}?${params.toString()}`);
  };

  if (bookableVehicles.length === 0) {
    return (
      <div className="p-6 text-center sm:p-7" role="status">
        <p className="font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">{t.common.noVehicle}</p>
        <p className="mt-2 text-[12.5px] leading-5 text-foreground-soft">Contactez-nous pour une disponibilité immédiate.</p>
        <Link href="/contact" className="mt-4 inline-flex">
          <Button variant="secondary" size="sm">
            {t.contact.send}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2 min-w-0">
          <FieldLabel htmlFor="hero-vehicle">Véhicule</FieldLabel>
          <Select id="hero-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} aria-label={t.booking.vehicle} selectClassName="truncate text-[13.5px]">
            {bookableVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.brand} {v.model} · {v.category.name} · {formatMAD(v.category.basePriceDay)} / jour HT
              </option>
            ))}
          </Select>
        </div>

        <div className="min-w-0">
          <FieldLabel htmlFor="hero-start-date">{t.booking.depart}</FieldLabel>
          <Input id="hero-start-date" type="date" className="text-[13.5px]" value={startDate} min={toDateInput(new Date())} onChange={(e) => setStartDate(e.target.value)} aria-label={t.booking.startDate} />
        </div>
        <div className="min-w-0">
          <FieldLabel htmlFor="hero-start-time">{t.booking.startHour}</FieldLabel>
          <Input id="hero-start-time" type="time" className="text-[13.5px]" value={startTime} onChange={(e) => setStartTime(e.target.value)} aria-label={t.booking.startTime} />
        </div>
        <div className="min-w-0">
          <FieldLabel htmlFor="hero-end-date">{t.booking.returnDate}</FieldLabel>
          <Input id="hero-end-date" type="date" className="text-[13.5px]" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} aria-label={t.booking.endDate} />
        </div>
        <div className="min-w-0">
          <FieldLabel htmlFor="hero-end-time">{t.booking.endHour}</FieldLabel>
          <Input id="hero-end-time" type="time" className="text-[13.5px]" value={endTime} onChange={(e) => setEndTime(e.target.value)} aria-label={t.booking.endTime} />
        </div>

        <div className="col-span-2 min-w-0 sm:col-span-1">
          <FieldLabel htmlFor="hero-pickup">{t.booking.pickup}</FieldLabel>
          <Select id="hero-pickup" value={pickup} onChange={(e) => setPickup(e.target.value)} aria-label={t.booking.pickup} selectClassName="truncate text-[13.5px]">
            {locations.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </Select>
        </div>
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <FieldLabel htmlFor="hero-dropoff">{t.booking.dropoff}</FieldLabel>
          <Select id="hero-dropoff" value={dropoff} onChange={(e) => setDropoff(e.target.value)} aria-label={t.booking.dropoff} selectClassName="truncate text-[13.5px]">
            {locations.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </Select>
        </div>
      </div>

      <Button type="submit" variant="primary" size="lg" className="mt-5 w-full">
        <CalendarCheck className="h-4 w-4" strokeWidth={2.2} />
        {t.booking.bookBtn} — Vérifier disponibilité
      </Button>

      <p className="mt-3 text-center text-[11px] leading-4 text-foreground-faint">
        Prix HT • TVA 20% incluse au total • Confirmation rapide
      </p>
    </form>
  );
}

// ============================================================
// FORMULAIRE COMPLET — expérience de réservation premium
// Parcours : Dates & lieux → Véhicule → Options → Infos → Récap → Confirmation
// Logique métier conservée, disponibilité temps réel backend
// ============================================================
export function BookingForm({
  vehicle,
  preset,
}: {
  vehicle: PublicVehicle;
  preset?: { start?: string; end?: string; pickup?: string; dropoff?: string };
}) {
  const { t } = useI18n();
  const router = useRouter();
  const locations = t.booking.pickupLocations;
  const [startDate, setStartDate] = useState(toDateInput(new Date()));
  const [endDate, setEndDate] = useState(toDateInput(addDays(new Date(), 2)));
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("09:00");
  const [pickup, setPickup] = useState(preset?.pickup || (t.booking.pickupLocations[0] ?? ""));
  const [dropoff, setDropoff] = useState(preset?.dropoff || (t.booking.pickupLocations[0] ?? ""));

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [cin, setCin] = useState("");
  const [passport, setPassport] = useState("");
  const [license, setLicense] = useState("");
  const [licenseCountry, setLicenseCountry] = useState("Maroc");
  const [nationality, setNationality] = useState("Marocaine");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [options, setOptions] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  const [checking, setChecking] = useState(false);
  const [price, setPrice] = useState<PricingResult | null>(null);
  const statusBookable = isVehicleBookable(vehicle.status);
  const [available, setAvailable] = useState<boolean | null>(statusBookable ? null : false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (preset?.start) {
      const d = new Date(preset.start);
      setStartDate(toDateInput(d));
      setStartTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    }
    if (preset?.end) {
      const d = new Date(preset.end);
      setEndDate(toDateInput(d));
      setEndTime(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    }
  }, [preset?.start, preset?.end, preset?.pickup, preset?.dropoff]);

  const startISO = useMemo(() => buildISO(startDate, startTime), [startDate, startTime]);
  const endISO = useMemo(() => buildISO(endDate, endTime), [endDate, endTime]);
  const datesValid = useMemo(() => endDate > startDate || (endDate === startDate && endTime > startTime), [startDate, endDate, startTime, endTime]);

  useEffect(() => {
    if (!vehicle) return;
    if (!isVehicleBookable(vehicle.status)) {
      setChecking(false);
      setPrice(null);
      setAvailable(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    const opts = options.join(",");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/public/availability?vehicleId=${vehicle.id}&startDate=${encodeURIComponent(startISO)}&endDate=${encodeURIComponent(endISO)}&options=${encodeURIComponent(opts)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setPrice(data.pricing);
            setAvailable(data.available);
          }
        } else if (!cancelled) {
          setAvailable(null);
          setPrice(null);
        }
      } catch {
        if (!cancelled) { setAvailable(null); setPrice(null); }
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); }
  }, [vehicle, startISO, endISO, options]);

  const toggleOption = (o: string) => {
    setOptions((prev) => (prev.includes(o) ? prev.filter((x) => x !== o) : [...prev, o]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!datesValid) {
      setError(t.booking.errorDates);
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/public/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: vehicle.id,
          startDate: startISO,
          endDate: endISO,
          pickupLocation: pickup,
          dropoffLocation: dropoff,
          firstName,
          lastName,
          phone,
          email,
          cin: cin || undefined,
          passportNumber: passport || undefined,
          licenseNumber: license || undefined,
          licenseCountry,
          nationality,
          address,
          city,
          options,
          message,
        }),
      });
      const data = await res.json();
      if (res.ok && data.reservation) {
        router.push(`/reservation/confirme/${data.reservation.reference}`);
      } else if (res.status === 409) {
        setError(data.error || "Ce véhicule n'est pas disponible sur cette période.");
      } else {
        setError(data.error || "Une erreur est survenue. Réessayez.");
      }
    } catch {
      setError("Erreur de connexion. Réessayez.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOptionDetails = useMemo(
    () =>
      options
        .map((o) => vehicleOptions.find((x) => x.id === o))
        .filter(Boolean) as { id: string; label: string; pricePerDayHT: number }[],
    [options]
  );

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
      <div className="min-w-0 space-y-10">
        {/* Indicateur d'étapes premium — 6 étapes du parcours réel */}
        <div className="border-b border-border pb-6">
          <div className="flex items-center gap-2">
            <span className="h-px w-8 bg-red/60" aria-hidden="true" />
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-red">Réservation</p>
          </div>
          <ol className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {[
              { n: 1, label: "Dates & lieux", active: true },
              { n: 2, label: "Véhicule", active: true },
              { n: 3, label: "Options", active: true },
              { n: 4, label: "Informations", active: true },
              { n: 5, label: "Récapitulatif", active: false },
              { n: 6, label: "Confirmation", active: false },
            ].map((step) => (
              <li key={step.n} className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold tnum transition-colors",
                    step.active
                      ? "border-red/30 bg-red-soft text-red"
                      : "border-border bg-surface text-foreground-faint"
                  )}
                >
                  {step.n}
                </span>
                <span className={cn("hidden text-[11px] font-medium leading-4 sm:block", step.active ? "text-foreground" : "text-foreground-faint")}>
                  {step.label}
                </span>
              </li>
            ))}
          </ol>
        </div>

        {/* Étape 1 : Dates & lieux */}
        <section aria-labelledby="step-1" className="scroll-mt-24">
          <StepLabel n={1} id="step-1" title="Dates & lieux" desc="Période et lieux de prise en charge" />
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="min-w-0">
              <FieldLabel required>Date de départ</FieldLabel>
              <Input type="date" aria-label={t.booking.startDate} value={startDate} min={toDateInput(new Date())} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="min-w-0">
              <FieldLabel required>Heure</FieldLabel>
              <Input type="time" aria-label={t.booking.startTime} value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
            </div>
            <div className="min-w-0">
              <FieldLabel required>Date de retour</FieldLabel>
              <Input type="date" aria-label={t.booking.endDate} value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
            <div className="min-w-0">
              <FieldLabel required>Heure</FieldLabel>
              <Input type="time" aria-label={t.booking.endTime} value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel required>
                <MapPin className="me-1 inline h-3.5 w-3.5 text-foreground-faint align-[-2px]" />
                Lieu de prise en charge
              </FieldLabel>
              <Select value={pickup} onChange={(e) => setPickup(e.target.value)} aria-label={t.booking.pickup} required>
                {locations.map((l) => <option key={l} value={l}>{l}</option>)}
              </Select>
            </div>
            <div>
              <FieldLabel required>
                <MapPin className="me-1 inline h-3.5 w-3.5 text-foreground-faint align-[-2px]" />
                Lieu de restitution
              </FieldLabel>
              <Select value={dropoff} onChange={(e) => setDropoff(e.target.value)} aria-label={t.booking.dropoff} required>
                {locations.map((l) => <option key={l} value={l}>{l}</option>)}
              </Select>
            </div>
          </div>
          {price && (
            <p className="mt-4 flex items-center gap-2 text-[12px] text-foreground-faint">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
              {price.days} {price.days > 1 ? "jours" : "jour"} • Tarif dégressif appliqué automatiquement
            </p>
          )}
        </section>

        {/* Étape 2 : Véhicule (rappel) */}
        <section aria-labelledby="step-2" className="border-t border-border pt-10 scroll-mt-24">
          <StepLabel n={2} id="step-2" title="Véhicule sélectionné" desc={`${vehicle.brand} ${vehicle.model} • ${vehicle.category.name}`} />
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-surface p-4">
            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
              <VehicleImage vehicle={vehicle} className="h-full w-full" sizes="96px" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[15px] font-bold tracking-[-0.01em] text-foreground">{vehicle.brand} {vehicle.model}</p>
              <p className="mt-1 text-[12px] text-foreground-faint">{vehicle.year} • {vehicle.transmission} • {vehicle.seats} places • {formatMAD(vehicle.category.basePriceDay)} / jour HT</p>
            </div>
            <Badge tone={isVehicleBookable(vehicle.status) ? "success" : "danger"} dot>
              {isVehicleBookable(vehicle.status) ? "Disponible" : "Indisponible"}
            </Badge>
          </div>
        </section>

        {/* Étape 3 : Options */}
        <section aria-labelledby="step-3" className="border-t border-border pt-10 scroll-mt-24">
          <StepLabel n={3} id="step-3" title="Options" desc="Facultatif — facturées au jour, HT" optional />
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {vehicleOptions.map((o) => {
              const active = options.includes(o.id);
              return (
                <button
                  type="button"
                  key={o.id}
                  onClick={() => toggleOption(o.id)}
                  aria-pressed={active}
                  className={cn(
                    "group flex min-h-[68px] items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left transition-all duration-200",
                    active
                      ? "border-red/30 bg-red-soft shadow-[inset_0_0_0_1px_rgba(200,16,30,0.12)]"
                      : "border-border bg-surface hover:border-border-strong hover:bg-warm-white"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                        active ? "border-red bg-red text-white" : "border-border-strong bg-white group-hover:border-foreground/20"
                      )}
                      aria-hidden="true"
                    >
                      {active && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block text-[13.5px] font-semibold leading-snug tracking-[-0.01em]", active ? "text-foreground" : "text-foreground")}>
                        {optionLabel(o.id, t)}
                      </span>
                      {o.description && (
                        <span className="mt-0.5 block text-[11.5px] leading-snug text-foreground-faint">{o.description}</span>
                      )}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-[12px] font-semibold tabular-nums", active ? "text-red-deep" : "text-foreground-faint")}>
                    +{formatMAD(o.pricePerDayHT)} / jour HT
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Étape 4 : Informations */}
        <section aria-labelledby="step-4" className="border-t border-border pt-10 scroll-mt-24">
          <StepLabel n={4} id="step-4" title="Informations" desc="Coordonnées et documents — traitement sécurisé" />
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-first-name" required>Prénom</FieldLabel>
              <Input id="booking-first-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} required placeholder="Youssef" autoComplete="given-name" />
            </div>
            <div>
              <FieldLabel htmlFor="booking-last-name" required>Nom</FieldLabel>
              <Input id="booking-last-name" value={lastName} onChange={(e) => setLastName(e.target.value)} required placeholder="El Amrani" autoComplete="family-name" />
            </div>
            <div>
              <FieldLabel htmlFor="booking-phone" required>Téléphone</FieldLabel>
              <Input id="booking-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required placeholder="+212 6 61 23 45 67" autoComplete="tel" dir="ltr" />
            </div>
            <div>
              <FieldLabel htmlFor="booking-email">Email</FieldLabel>
              <Input id="booking-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@email.com" autoComplete="email" dir="ltr" />
            </div>
            <div>
              <FieldLabel htmlFor="booking-cin">CIN</FieldLabel>
              <Input id="booking-cin" value={cin} onChange={(e) => setCin(e.target.value)} placeholder={t.booking.cinPh} />
            </div>
            <div>
              <FieldLabel htmlFor="booking-passport">Passeport</FieldLabel>
              <Input id="booking-passport" value={passport} onChange={(e) => setPassport(e.target.value)} placeholder={t.booking.passportPh} />
            </div>
            <div>
              <FieldLabel htmlFor="booking-license">N° permis</FieldLabel>
              <Input id="booking-license" value={license} onChange={(e) => setLicense(e.target.value)} placeholder={t.booking.licensePh} />
            </div>
            <div>
              <FieldLabel htmlFor="booking-license-country">Pays du permis</FieldLabel>
              <Input id="booking-license-country" value={licenseCountry} onChange={(e) => setLicenseCountry(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="booking-nationality">Nationalité</FieldLabel>
              <Input id="booking-nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="booking-city">Ville</FieldLabel>
              <Input id="booking-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder={t.booking.cityPh} autoComplete="address-level2" />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="booking-address">Adresse</FieldLabel>
              <Input id="booking-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t.booking.addressPh} autoComplete="street-address" />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="booking-message">Message <span className="font-normal normal-case tracking-normal text-foreground-faint">— facultatif</span></FieldLabel>
              <Input id="booking-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.booking.messagePh} />
            </div>
          </div>
        </section>

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger-border bg-danger-bg p-4 text-[13.5px] font-medium leading-6 text-danger">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="border-t border-border pt-8">
          <Button type="submit" variant="primary" size="lg" disabled={submitting || available === false} aria-busy={submitting || checking} className="w-full">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> {t.booking.sending}
              </>
            ) : available === false ? (
              t.booking.unavailable
            ) : (
              <>
                {t.booking.confirm}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
          {available === false ? (
            <p className="mt-3 text-center text-[13px] leading-5 text-foreground-soft">{t.booking.unavailableMsg} — le backend est la source de vérité.</p>
          ) : (
            <p className="mt-3 flex items-center justify-center gap-2 text-center text-[11.5px] leading-5 text-foreground-faint">
              <ShieldCheck className="h-3.5 w-3.5" />
              Réservation sécurisée • Vérification temps réel • Aucun paiement en ligne
            </p>
          )}
        </div>
      </div>

      {/* Rail latéral — récapitulatif live premium */}
      <aside className="order-first lg:order-none">
        <div className="lg:sticky lg:top-24 space-y-5">
          <div className="panel overflow-hidden">
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-foreground-faint">{vehicle.category.name}</p>
                  <h2 className="mt-1 font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">{vehicle.brand} {vehicle.model}</h2>
                  <p className="mt-1 text-[12px] tabular-nums text-foreground-faint">{vehicle.year} • {vehicle.transmission === "automatique" ? "BVA" : "BVM"} • {vehicle.seats} places</p>
                </div>
                <Badge tone={isVehicleBookable(vehicle.status) ? "success" : "danger"} dot>
                  {isVehicleBookable(vehicle.status) ? "Disponible" : "Indisponible"}
                </Badge>
              </div>
            </div>
            <div className="aspect-[16/9] w-full border-y border-border bg-surface-muted">
              <VehicleImage vehicle={vehicle} className="h-full w-full" sizes="380px" />
            </div>
            <div className="bg-ivory/60 px-5 py-4">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-foreground-faint">Tarif</p>
              <p className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-foreground tnum">{formatMAD(vehicle.category.basePriceDay)}</span>
                <span className="text-[11px] font-medium text-foreground-faint">/ jour HT</span>
              </p>
              <p className="mt-1 text-[11px] text-foreground-faint">TVA 20% incluse au total • Caution détaillée au contrat</p>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <p className="inline-flex items-center gap-2 font-display text-[12px] font-bold uppercase tracking-[0.10em] text-foreground">
                <ReceiptText className="h-4 w-4 text-foreground-faint" strokeWidth={2} />
                Récapitulatif
              </p>
              {checking ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground-faint">
                  <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-red/40 border-t-transparent" aria-hidden="true" />
                  Vérification…
                </span>
              ) : available === false ? (
                <Badge tone="danger" dot>Indisponible</Badge>
              ) : price ? (
                <Badge tone="success" dot>
                  {price.days} {price.days > 1 ? "jours" : "jour"}
                </Badge>
              ) : null}
            </div>

            {available === false ? (
              <div className="px-5 py-6">
                <p className="text-[13px] leading-6 text-foreground-soft">{t.booking.unavailableMsg}</p>
                <p className="mt-3 text-[11px] leading-5 text-foreground-faint">La disponibilité est vérifiée avec le système backend existant. Si un véhicule devient indisponible avant confirmation, la réservation est empêchée.</p>
              </div>
            ) : price ? (
              <div className="px-5 py-5">
                <div className="space-y-3 border-b border-border pb-4 text-[12.5px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-foreground-faint">Départ</span>
                    <span className="text-right font-medium text-foreground">{startDate} • {startTime}<br /><span className="text-[11px] text-foreground-faint">{pickup}</span></span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-foreground-faint">Retour</span>
                    <span className="text-right font-medium text-foreground">{endDate} • {endTime}<br /><span className="text-[11px] text-foreground-faint">{dropoff}</span></span>
                  </div>
                </div>

                <dl className="mt-4 space-y-2.5 text-[13px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-foreground-soft">Véhicule HT • {price.days}j</dt>
                    <dd className="font-semibold tabular-nums text-foreground">{formatMAD(price.subtotalHT)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-foreground-faint">Options HT</dt>
                    <dd className="tabular-nums text-foreground-soft">{formatMAD(price.optionsHT)}</dd>
                  </div>
                  {selectedOptionDetails.length > 0 && (
                    <dd className="flex flex-wrap gap-1.5">
                      {selectedOptionDetails.map((o) => (
                        <span key={o.id} className="rounded-full border border-border bg-warm-white px-2.5 py-0.5 text-[11px] font-medium text-foreground-soft">
                          {optionLabel(o.id, t)}
                        </span>
                      ))}
                    </dd>
                  )}
                  <div className="flex justify-between gap-3">
                    <dt className="text-foreground-faint">TVA 20%</dt>
                    <dd className="tabular-nums text-foreground-soft">{formatMAD(price.tvaAmount)}</dd>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-4">
                    <dt className="text-[12px] font-bold uppercase tracking-[0.06em] text-foreground">Total TTC</dt>
                    <dd className="font-display text-[24px] font-extrabold tracking-[-0.03em] text-red tnum">{formatMAD(price.totalTTC)}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center gap-2 rounded-xl bg-ivory px-3.5 py-3 text-[11.5px] leading-5 text-foreground-faint">
                  <Gauge className="h-4 w-4 shrink-0 text-foreground-faint" />
                  <span>Caution estimée : <strong className="font-semibold text-foreground-soft tabular-nums">{formatMAD(price.depositAmount)}</strong> — rendue au retour</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 px-5 py-6" aria-hidden="true">
                <div className="skeleton h-3.5 w-3/4 rounded-md" />
                <div className="skeleton h-3.5 w-1/2 rounded-md" />
                <div className="skeleton h-6 w-2/3 rounded-md" />
              </div>
            )}
          </div>
        </div>
      </aside>
    </form>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={cn("text-[13px]", muted ? "text-foreground-faint" : "text-foreground-soft")}>{label}</dt>
      <dd className={cn("text-[13px] tabular-nums", muted ? "text-foreground-soft" : "font-semibold text-foreground")}>{value}</dd>
    </div>
  );
}

function StepLabel({ n, id, title, desc, optional }: { n: number; id: string; title: string; desc?: string; optional?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex items-start gap-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white tnum shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
        {n}
      </span>
      <div className="min-w-0 pt-0.5">
        <h3 id={id} className="font-display text-[18px] font-bold leading-[1.2] tracking-[-0.02em] text-foreground">
          {title} {optional && <span className="ms-2 text-[11px] font-medium uppercase tracking-[0.08em] text-foreground-faint">— {t.booking.optional}</span>}
        </h3>
        {desc && <p className="mt-1 text-[13px] leading-5 text-foreground-soft">{desc}</p>}
      </div>
    </div>
  );
}

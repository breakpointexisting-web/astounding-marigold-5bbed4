"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Fuel, Settings2, Users, DoorOpen, Calendar, Gauge, ShieldCheck, Check, Route, MapPin, Info, CreditCard, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { vehicleSlug } from "@/lib/utils";
import { formatMAD, formatNumber } from "@/lib/format";
import { VehicleImage, VehicleStatusBadge } from "@/components/site/vehicle-card";
import { Button } from "@/components/ui/button";
import type { PublicVehicle } from "@/lib/types";
import { useLiveVehicles } from "@/components/site/use-live-vehicles";
import { isVehicleBookable } from "@/lib/vehicle-status";

const FUEL: Record<string, string> = { essence: "Essence", diesel: "Diesel", hybride: "Hybride", électrique: "Électrique", electric: "Électrique" };
const TRANS: Record<string, string> = { manuelle: "Manuelle", automatique: "Automatique" };

export function VehicleDetailClient({ vehicle }: { vehicle: PublicVehicle }) {
  const { t } = useI18n();
  const initialVehicles = useMemo(() => [vehicle], [vehicle]);
  const liveVehicle = useLiveVehicles(initialVehicles)[0] ?? vehicle;
  const s = vehicleSlug(liveVehicle);
  const bookable = isVehicleBookable(liveVehicle.status);

  const specs = [
    { label: "Carburant", value: FUEL[liveVehicle.fuelType] || liveVehicle.fuelType, icon: Fuel },
    { label: "Transmission", value: TRANS[liveVehicle.transmission] || liveVehicle.transmission, icon: Settings2 },
    { label: "Places", value: `${liveVehicle.seats}`, icon: Users },
    { label: "Portes", value: `${liveVehicle.doors}`, icon: DoorOpen },
    { label: "Année", value: `${liveVehicle.year}`, icon: Calendar },
    { label: "Kilométrage", value: `${formatNumber(liveVehicle.mileage)} km`, icon: Gauge },
  ];

  return (
    <div className="bg-warm-white">
      <div className="container-premium py-8 sm:py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.55fr_0.95fr] lg:gap-14">
          {/* Colonne principale — ordre spec */}
          <div className="min-w-0">
            {/* Galerie */}
            <div className="overflow-hidden rounded-[1.5rem] border border-border bg-surface shadow-soft">
              <VehicleImage vehicle={liveVehicle} priority className="aspect-[16/10] w-full" sizes="(max-width: 1024px) 100vw, 900px" />
            </div>

            {/* Nom / modèle — doit ressortir, immédiatement après galerie */}
            <div className="mt-8">
              <div className="flex items-center gap-3">
                <span className="h-px w-10 bg-red/60" aria-hidden="true" />
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-red">{liveVehicle.category.name}</p>
              </div>
              <h1 className="mt-4 font-display text-[2rem] font-extrabold leading-[0.95] tracking-[-0.04em] text-foreground sm:text-[2.5rem]">
                {liveVehicle.brand} <span className="font-semibold text-foreground/70">{liveVehicle.model}</span>
              </h1>
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-foreground-faint">
                <span className="tabular-nums">{liveVehicle.year}</span>
                <span className="h-3 w-px bg-border" aria-hidden="true" />
                <span>{liveVehicle.color || "—"}</span>
                <span className="h-3 w-px bg-border" aria-hidden="true" />
                <span dir="ltr" className="tabular-nums">{liveVehicle.plate}</span>
              </p>
            </div>

            {/* Statut */}
            <div className="mt-6 flex items-center gap-3">
              <VehicleStatusBadge status={liveVehicle.status} />
              <span className="text-[12px] text-foreground-faint">
                {bookable ? "Vérification disponibilité temps réel" : "Indisponible — voir flotte pour alternatives"}
              </span>
            </div>

            {/* Prix — très visible */}
            <div className="mt-8 rounded-[1.25rem] border border-border bg-surface p-6 sm:p-7">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground-faint">Tarif</p>
                  <p className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-[2.25rem] font-extrabold leading-none tracking-[-0.04em] text-foreground tnum">{formatMAD(liveVehicle.category.basePriceDay)}</span>
                    <span className="text-[13px] font-medium text-foreground-faint">/ jour HT</span>
                  </p>
                  <p className="mt-2 text-[11.5px] leading-5 text-foreground-faint">TVA 20% incluse au total • Dégressif dès 3 jours</p>
                </div>
                <div className="grid grid-cols-2 gap-4 text-left sm:text-right">
                  <div>
                    <p className="flex items-center gap-1 text-[11px] text-foreground-faint sm:justify-end">
                      <Route className="h-3 w-3" /> 3 à 6 jours
                    </p>
                    <p className="mt-1 text-[13px] font-semibold tabular-nums text-foreground">
                      {liveVehicle.category.price3to6Days ? `${formatMAD(liveVehicle.category.price3to6Days)} / jour HT` : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 text-[11px] text-foreground-faint sm:justify-end">
                      <Route className="h-3 w-3" /> 7 jours +
                    </p>
                    <p className="mt-1 text-[13px] font-semibold tabular-nums text-foreground">
                      {liveVehicle.category.price7plusDays ? `${formatMAD(liveVehicle.category.price7plusDays)} / jour HT` : "—"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Caractéristiques */}
            <section className="mt-10">
              <h2 className="font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">Caractéristiques</h2>
              <div className="mt-1 h-0.5 w-10 bg-red" aria-hidden="true" />
              <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
                {specs.map((sp) => (
                  <div key={sp.label} className="flex items-center gap-3 bg-surface px-4 py-4">
                    <sp.icon className="h-[18px] w-[18px] shrink-0 text-foreground-faint" strokeWidth={1.7} />
                    <div className="min-w-0">
                      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-foreground-faint">{sp.label}</dt>
                      <dd className="mt-0.5 truncate text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">{sp.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </section>

            {/* Équipements */}
            <section className="mt-10">
              <h2 className="font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">Équipements & confort</h2>
              <div className="mt-1 h-0.5 w-10 bg-red" aria-hidden="true" />
              <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-[13.5px] leading-6 text-foreground-soft sm:grid-cols-3">
                {t.vehicleDetail.equipList.map((f) => (
                  <li key={f} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok">
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
            </section>

            {/* Description */}
            {liveVehicle.description && (
              <section className="mt-10">
                <h2 className="font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">À propos</h2>
                <div className="mt-1 h-0.5 w-10 bg-red" aria-hidden="true" />
                <p className="mt-6 max-w-2xl text-[15px] leading-[1.75] text-foreground-soft text-pretty">{liveVehicle.description}</p>
              </section>
            )}

            {/* Conditions, Caution, Kilométrage */}
            <section className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-surface p-6">
                <h3 className="flex items-center gap-2 font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">
                  <ShieldCheck className="h-4 w-4 text-ok" strokeWidth={2} />
                  Conditions
                </h3>
                <ul className="mt-4 space-y-2.5 text-[13px] leading-[1.6] text-foreground-soft">
                  {t.vehicleDetail.termsList.map((item, idx) => (
                    <li key={idx} className="flex gap-2.5">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" strokeWidth={2.5} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-6">
                <div className="rounded-2xl border border-border bg-ivory/50 p-6">
                  <h3 className="flex items-center gap-2 font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">
                    <CreditCard className="h-4 w-4 text-foreground-faint" strokeWidth={1.8} />
                    Caution
                  </h3>
                  <p className="mt-3 text-[13px] leading-[1.6] text-foreground-soft">
                    Caution estimée calculée sur la base du tarif journalier (2 jours). Montant détaillé au contrat, rendue au retour sous réserve de l'état du véhicule.
                  </p>
                  <p className="mt-3 font-display text-[15px] font-bold tabular-nums text-foreground">
                    {formatMAD(liveVehicle.category.basePriceDay * 2)} <span className="text-[11px] font-medium text-foreground-faint">estimée</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-border bg-surface p-6">
                  <h3 className="flex items-center gap-2 font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">
                    <Gauge className="h-4 w-4 text-foreground-faint" strokeWidth={1.8} />
                    Kilométrage
                  </h3>
                  <p className="mt-3 text-[13px] leading-[1.6] text-foreground-soft">
                    {formatNumber(liveVehicle.mileage)} km au compteur. Formule généralement illimitée, ou forfait selon contrat — consultable au récapitulatif.
                  </p>
                </div>
              </div>
            </section>

            {/* Options disponibles */}
            <section className="mt-10">
              <h2 className="font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">Options disponibles</h2>
              <div className="mt-1 h-0.5 w-10 bg-red" aria-hidden="true" />
              <div className="mt-6 flex flex-wrap gap-2">
                {["GPS", "Siège bébé", "Conducteur additionnel", "Kilométrage illimité", "Assurance tous risques", "Prise en charge aéroport"].map((opt) => (
                  <span key={opt} className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-[12px] font-medium tracking-[-0.01em] text-foreground-soft">
                    {opt}
                  </span>
                ))}
              </div>
            </section>
          </div>

          {/* Panneau d'action collant — premium */}
          <div>
            <div className="lg:sticky lg:top-24 space-y-5">
              <div className="panel-elevated overflow-hidden">
                <div className="p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-display text-[20px] font-extrabold leading-[1.1] tracking-[-0.03em] text-foreground">
                        {liveVehicle.brand} {liveVehicle.model}
                      </h2>
                      <p className="mt-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-foreground-faint">
                        <MapPin className="h-3 w-3" />
                        {liveVehicle.category.name} • {liveVehicle.year}
                      </p>
                    </div>
                    <VehicleStatusBadge status={liveVehicle.status} />
                  </div>

                  <div className="mt-6 flex items-baseline gap-2 border-t border-border pt-5">
                    <span className="font-display text-[28px] font-extrabold tracking-[-0.03em] text-foreground tnum">{formatMAD(liveVehicle.category.basePriceDay)}</span>
                    <span className="text-[12px] font-medium text-foreground-faint">/ jour HT</span>
                    <span className="ms-auto text-[11px] text-foreground-faint">TVA 20% incluse au total</span>
                  </div>
                </div>

                <div className="bg-ink px-6 py-5 text-ivory">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory/60">
                    <Info className="h-3.5 w-3.5" />
                    Ce qui est inclus
                  </div>
                  <ul className="mt-3 space-y-2 text-[12.5px] leading-5 text-ivory/70">
                    <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Assurance de base</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Assistance routière</li>
                    <li className="flex gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" /> Véhicule récent & entretenu</li>
                  </ul>
                </div>

                <div className="p-6">
                  {bookable ? (
                    <Link href={`/reservation/${s}`} className="block">
                      <Button variant="primary" size="lg" className="w-full gap-2">
                        Réserver ce véhicule
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                    </Link>
                  ) : (
                    <Button variant="secondary" size="lg" disabled className="w-full">
                      Indisponible — Voir la flotte
                    </Button>
                  )}
                  <p className="mt-3 text-center text-[11px] leading-4 text-foreground-faint">
                    {bookable ? "Disponibilité vérifiée en temps réel par le backend" : t.booking.unavailableMsg}
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-5 text-[11.5px]">
                    <div>
                      <p className="font-semibold uppercase tracking-[0.08em] text-foreground-faint">Conditions</p>
                      <p className="mt-1 leading-5 text-foreground-soft">21 ans min, permis 1 an, caution</p>
                    </div>
                    <div>
                      <p className="font-semibold uppercase tracking-[0.08em] text-foreground-faint">Livraison</p>
                      <p className="mt-1 leading-5 text-foreground-soft">Aéroport, hôtel, domicile selon dispo</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-ivory/40 p-5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground-faint">Besoin d'aide ?</p>
                <p className="mt-2 text-[13px] leading-6 text-foreground-soft">Notre équipe vous répond rapidement pour toute question sur ce véhicule, ses conditions ou sa disponibilité réelle.</p>
                <Link href="/contact" className="link-accent mt-4 inline-flex text-[13px]">
                  Nous contacter
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

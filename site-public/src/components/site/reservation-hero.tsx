"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { vehicleSlug } from "@/lib/utils";
import { VehicleImage } from "./vehicle-card";
import { brandCopy, categoryLabel } from "@/lib/brand-copy";
import { journeyQuery, type Journey } from "@/lib/journey";
import type { PublicVehicle } from "@/lib/types";

export function ReservationHero({
  vehicle,
  journey,
}: {
  vehicle: PublicVehicle;
  journey?: Journey;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="page-heading">
      <div className="site-container">
        <nav
          className="breadcrumbs"
          aria-label={locale === "fr" ? "Fil d’Ariane" : "مسار التصفح"}
        >
          <Link href="/vehicules">{c.fleetNav}</Link>
          <ChevronRight className="directional" aria-hidden="true" />
          <Link
            href={`/vehicules/${vehicleSlug(vehicle)}${journeyQuery(journey)}`}
          >
            {vehicle.brand} {vehicle.model}
          </Link>
          <ChevronRight className="directional" aria-hidden="true" />
          <span aria-current="page">{t.nav.book}</span>
        </nav>
        <div className="flex items-center justify-between gap-8">
          <div>
            <p className="eyebrow">{c.bookingEyebrow}</p>
            <h1 className="!max-w-[800px] !text-[length:var(--type-h1)]">
              {c.bookingTitle}
            </h1>
            <p className="page-description">{c.bookingDescription}</p>
            <p className="mt-5 text-sm font-medium">
              {vehicle.brand} {vehicle.model}{" "}
              <span className="text-muted-foreground">
                · {categoryLabel(vehicle.category.name, locale)} ·{" "}
                {vehicle.year}
              </span>
            </p>
          </div>
          <VehicleImage
            vehicle={vehicle}
            className="hidden aspect-[3/2] w-56 shrink-0 lg:block"
          />
        </div>
      </div>
    </section>
  );
}

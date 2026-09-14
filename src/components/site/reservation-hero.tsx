"use client";

import Link from "next/link";
import { ChevronLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { vehicleSlug } from "@/lib/utils";
import { formatMAD } from "@/lib/format";
import { VehicleImage } from "@/components/site/vehicle-card";
import type { PublicVehicle } from "@/lib/types";

/**
 * Bandeau réservation premium — hiérarchie claire, pas de gradient décoratif
 */
export function ReservationHero({ vehicle }: { vehicle: PublicVehicle }) {
  const { t } = useI18n();
  return (
    <div className="relative overflow-hidden bg-ink text-ivory">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-arc-wide.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-[0.35]"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/90 to-ink/60" aria-hidden="true" />
      </div>
      <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />

      <div className="relative mx-auto max-w-[80rem] px-4 pb-10 pt-28 sm:px-6 sm:pb-12 sm:pt-32 lg:px-8 lg:pb-14 lg:pt-36">
        <Link
          href={`/vehicules/${vehicleSlug(vehicle)}`}
          className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[12.5px] font-medium tracking-[-0.01em] text-ivory/70 backdrop-blur-sm transition-colors hover:border-white/20 hover:text-white"
        >
          <ChevronLeft className="rtl-flip h-4 w-4" />
          Retour
        </Link>

        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="mb-4 flex items-center gap-3">
              <span className="h-px w-8 bg-red/60" aria-hidden="true" />
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-lift">{t.booking.eyebrow}</p>
            </div>
            <h1 className="font-display text-[1.9rem] font-extrabold leading-[0.95] tracking-[-0.04em] text-balance text-white sm:text-[2.35rem] lg:text-[2.65rem]">
              {t.booking.title}
              <span className="block font-semibold text-ivory/60 sm:inline sm:font-extrabold sm:text-white"> · {vehicle.brand} {vehicle.model}</span>
            </h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ivory/60">
              <span>{vehicle.category.name}</span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span className="tabular-nums">{vehicle.year}</span>
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span className="font-display font-bold tabular-nums text-white">{formatMAD(vehicle.category.basePriceDay)}</span>
              <span className="text-ivory/45">/ jour HT • TVA 20% incluse au total</span>
            </p>
          </div>

          <div className="hidden w-56 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-sm sm:block">
            <VehicleImage vehicle={vehicle} className="aspect-[16/10] w-full" sizes="224px" />
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Fuel, Settings2, Users, DoorOpen, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMAD } from "@/lib/format";
import { useI18n } from "@/components/site/i18n-provider";
import type { PublicVehicle } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { vehicleSlug } from "@/lib/utils";
import { isVehicleBookable } from "@/lib/vehicle-status";

const FUEL_LABEL: Record<string, string> = {
  essence: "Essence",
  diesel: "Diesel",
  hybride: "Hybride",
  électrique: "Électrique",
  electric: "Électrique",
};
const TRANS_LABEL: Record<string, string> = {
  manuelle: "Manuelle",
  automatique: "Automatique",
};

function statusDot(status: string): string {
  if (status === "available") return "bg-[#6BCB94]";
  if (status === "rented") return "bg-[#7FB3D5]";
  if (status === "maintenance") return "bg-[#D4A85A]";
  if (status === "reserved") return "bg-[#A99BCF]";
  return "bg-white/50";
}

export function statusTone(status: string): "success" | "info" | "amber" | "violet" | "danger" {
  if (status === "available") return "success";
  if (status === "rented") return "info";
  if (status === "maintenance") return "amber";
  if (status === "reserved") return "violet";
  return "danger";
}

export function statusLabelFrom(status: string, t: any): string {
  const map: Record<string, string> = {
    available: t?.vehicleStatus?.available ?? "Disponible",
    rented: t?.vehicleStatus?.rented ?? "En location",
    maintenance: t?.vehicleStatus?.maintenance ?? "En maintenance",
    reserved: t?.vehicleStatus?.reserved ?? "Réservé",
  };
  return map[status] ?? t?.vehicleStatus?.out ?? "Hors service";
}

export function VehicleImage({
  vehicle,
  className,
  sizes,
  imgClassName,
  priority = false,
}: {
  vehicle: PublicVehicle;
  className?: string;
  sizes?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const hasPhoto =
    !!vehicle.imageUrl &&
    (vehicle.imageUrl.startsWith("http") ||
      vehicle.imageUrl.startsWith("/") ||
      vehicle.imageUrl.startsWith("data:"));

  return (
    <div className={cn("relative overflow-hidden bg-surface-muted", className)}>
      {hasPhoto ? (
        <>
          {!loaded && <div className="skeleton absolute inset-0" aria-hidden="true" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={vehicle.imageUrl!}
            alt={`${vehicle.brand} ${vehicle.model} — location ${vehicle.category.name} AHMED-RED-CARS`}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
            sizes={sizes}
            onLoad={() => setLoaded(true)}
            className={cn(
              "h-full w-full object-cover object-center transition-[transform,opacity] duration-700 ease-out",
              "motion-safe:group-hover:scale-[1.03]",
              loaded ? "opacity-100" : "opacity-0",
              imgClassName
            )}
          />
        </>
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[linear-gradient(155deg,#1d1d1f_0%,#131315_55%,#0d0d0e_100%)]">
          <div
            className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(circle_at_28%_24%,#ffffff_0,transparent_48%)]"
            aria-hidden="true"
          />
          <span className="absolute inset-x-8 top-0 h-px bg-white/10" aria-hidden="true" />
          <div className="relative flex flex-col items-center gap-2">
            <span className="font-display text-[1.5rem] font-extrabold uppercase leading-none tracking-[0.08em] text-ivory/85">
              {vehicle.brand.charAt(0)}
              {vehicle.model.charAt(0)}
            </span>
            <span className="h-px w-6 bg-red/70" aria-hidden="true" />
            <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-ivory/35">
              {vehicle.color || vehicle.category.name}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Carte véhicule premium — hiérarchie stricte :
 * PHOTO (ratio cohérent 3/2) → STATUT (discret) → MARQUE+MODÈLE (fort) →
 * CATÉGORIE (petites capitales) → CARACTÉRISTIQUES → PRIX (très visible) → CTA
 */
export function VehicleCard({ vehicle }: { vehicle: PublicVehicle }) {
  const { t } = useI18n();
  const href = `/vehicules/${vehicleSlug(vehicle)}`;
  const bookable = isVehicleBookable(vehicle.status);

  return (
    <Link
      href={href}
      className="group panel panel-interactive flex flex-col overflow-hidden focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-red/25"
      aria-label={`${vehicle.brand} ${vehicle.model} — ${statusLabelFrom(vehicle.status, t)}`}
    >
      <div className="relative">
        <VehicleImage
          vehicle={vehicle}
          className="aspect-[3/2] w-full"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
        />
        {/* Statut — très lisible mais discret, verre fumé */}
        <div className="absolute left-3 top-3">
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/55 px-2.5 py-1 text-[11px] font-semibold tracking-[-0.01em] text-white/90 backdrop-blur-md"
          >
            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDot(vehicle.status))} aria-hidden="true" />
            {statusLabelFrom(vehicle.status, t)}
          </span>
        </div>

        {/* Catégorie — en bas de l'image, discrète */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent p-3 pt-8">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/70">
            {vehicle.category.name} • {vehicle.year}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* Nom véhicule — doit ressortir */}
        <h3 className="font-display text-[17px] font-bold leading-[1.2] tracking-[-0.02em] text-foreground">
          {vehicle.brand} <span className="font-medium text-foreground/80">{vehicle.model}</span>
        </h3>

        {/* Caractéristiques — filets subtils, pas d'icônes trop présentes */}
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-y border-border py-4">
          <span className="inline-flex items-center gap-2 text-[12px] tracking-[-0.01em] text-foreground-soft">
            <Fuel className="h-3.5 w-3.5 shrink-0 text-foreground-faint" strokeWidth={1.7} />
            {FUEL_LABEL[vehicle.fuelType] || vehicle.fuelType}
          </span>
          <span className="inline-flex items-center gap-2 text-[12px] tracking-[-0.01em] text-foreground-soft">
            <Settings2 className="h-3.5 w-3.5 shrink-0 text-foreground-faint" strokeWidth={1.7} />
            {TRANS_LABEL[vehicle.transmission] || vehicle.transmission}
          </span>
          <span className="inline-flex items-center gap-2 text-[12px] tracking-[-0.01em] text-foreground-soft">
            <Users className="h-3.5 w-3.5 shrink-0 text-foreground-faint" strokeWidth={1.7} />
            {vehicle.seats} places
          </span>
          <span className="inline-flex items-center gap-2 text-[12px] tracking-[-0.01em] text-foreground-soft">
            <DoorOpen className="h-3.5 w-3.5 shrink-0 text-foreground-faint" strokeWidth={1.7} />
            {vehicle.doors} portes
          </span>
        </div>

        {/* Prix — très visible, hiérarchie claire, présentation cohérente */}
        <div className="mt-auto flex items-end justify-between gap-4 pt-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-foreground-faint">
              À partir de
            </p>
            <p className="mt-1.5 flex items-baseline gap-1.5">
              <span className="font-display text-[22px] font-extrabold leading-none tracking-[-0.03em] text-foreground tnum">
                {formatMAD(vehicle.category.basePriceDay)}
              </span>
              <span className="text-[11px] font-medium tracking-[-0.01em] text-foreground-faint">/ jour HT</span>
            </p>
            <p className="mt-1 text-[10.5px] leading-4 text-foreground-faint">TVA 20% incluse au total</p>
          </div>

          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-semibold tracking-[-0.01em] transition-all duration-200",
              bookable
                ? "bg-ink text-white group-hover:bg-charcoal"
                : "border border-border bg-surface text-foreground-faint"
            )}
          >
            {bookable ? t.common.reserve : t.common.seeDetails}
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function VehicleStatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  return (
    <span aria-live="polite">
      <Badge tone={statusTone(status)} dot>
        {statusLabelFrom(status, t)}
      </Badge>
    </span>
  );
}

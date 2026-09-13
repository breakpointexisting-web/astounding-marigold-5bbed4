"use client";

import { cn } from "@/lib/utils";
import { VEHICLE_STATUS, FUEL_TYPES, TRANSMISSION_TYPES, getBrandGradient } from "@/lib/constants";
import { Fuel, Settings2, Users, DoorOpen, Calendar } from "lucide-react";
import { formatNumber, formatDate } from "@/lib/format";

interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color?: string | null;
  fuelType: string;
  transmission: string;
  seats: number;
  doors: number;
  mileage: number;
  status: string;
  imageUrl?: string | null;
  category: { name: string; basePriceDay: number };
  insuranceExpiry?: Date | string | null;
  technicalInspection?: Date | string | null;
  vignetteExpiry?: Date | string | null;
}

export function VehicleCard({ vehicle, onClick }: { vehicle: Vehicle; onClick?: () => void }) {
  const status = VEHICLE_STATUS[vehicle.status as keyof typeof VEHICLE_STATUS] || VEHICLE_STATUS.available;

  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative cursor-pointer overflow-hidden rounded-xl border border-border bg-card transition-all hover:border-foreground/15 hover:shadow-[0_8px_24px_-12px_rgba(10,10,10,0.18)]",
        "flex flex-col"
      )}
    >
      {/* Image / Placeholder */}
      <div className="relative h-32 overflow-hidden">
        {vehicle.imageUrl ? (
          <img src={vehicle.imageUrl} alt={`${vehicle.brand} ${vehicle.model}`} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center" style={{ background: getBrandGradient(vehicle.brand) }}>
            <span className="text-3xl font-bold text-white/90 drop-shadow-sm">
              {vehicle.brand.charAt(0)}
              {vehicle.model.charAt(0)}
            </span>
          </div>
        )}
        {/* Statut */}
        <div className="absolute left-3 top-3">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium shadow-sm backdrop-blur", status.color)}>
            <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} />
            {status.label}
          </span>
        </div>
        {/* Catégorie */}
        <div className="absolute right-3 top-3">
          <span className="rounded-full bg-black/70 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
            {vehicle.category.name}
          </span>
        </div>
      </div>

      {/* Contenu */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold">
              {vehicle.brand} {vehicle.model}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {vehicle.year} · {vehicle.color || "—"}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium">
            {vehicle.plate}
          </span>
        </div>

        {/* Caractéristiques */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Fuel className="h-3.5 w-3.5" />
            <span>{FUEL_TYPES[vehicle.fuelType as keyof typeof FUEL_TYPES] || vehicle.fuelType}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Settings2 className="h-3.5 w-3.5" />
            <span>{TRANSMISSION_TYPES[vehicle.transmission as keyof typeof TRANSMISSION_TYPES] || vehicle.transmission}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            <span>{vehicle.seats} places</span>
          </div>
          <div className="flex items-center gap-1.5">
            <DoorOpen className="h-3.5 w-3.5" />
            <span>{vehicle.doors} portes</span>
          </div>
        </div>

        {/* Kilométrage */}
        <div className="mt-3 flex items-center gap-1.5 border-t border-border/60 pt-3 text-xs">
          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-muted-foreground">Kilométrage :</span>
          <span className="font-medium">{formatNumber(vehicle.mileage)} km</span>
        </div>

        {/* Prix */}
        <div className="mt-3 flex items-end justify-between">
          <div>
            <span className="text-xs text-muted-foreground">Tarif / jour HT</span>
            <p className="text-lg font-bold text-foreground">{formatNumber(vehicle.category.basePriceDay)} <span className="text-xs font-normal text-muted-foreground">MAD</span></p>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            +TVA 20%
          </div>
        </div>
      </div>
    </div>
  );
}

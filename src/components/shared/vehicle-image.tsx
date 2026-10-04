"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

import { AppIcon } from "@/components/shared/app-icon";

/**
 * Affichage des photos de véhicules via /api/vehicles/[id]/image.
 *
 * Les photos sont stockées en data URL base64 dans `Vehicle.imageUrl`
 * (~557 Ko) mais cette colonne est OMISS GLOBALEMENT des requêtes Prisma
 * (cf. lib/db.ts) pour préserver le quota d'egress Supabase : les `<img>`
 * n'ont donc plus le data URL, ils pointent vers la route API qui le décode
 * à la demande.
 *
 * Le paramètre `?v` = `updatedAt` du véhicule (ms) : la route est en cache
 * 1 an `immutable`, et l'URL change à chaque modification du véhicule
 * (upload / retrait de photo, édition) → le cache navigateur/CDN est
 * toujours invalide au bon moment.
 */

/** Construit l'URL de la photo du véhicule (route API + cache buster). */
export function vehicleImageSrc(vehicle: {
  id: string;
  updatedAt?: Date | string | null;
}): string {
  const version = vehicle.updatedAt ? new Date(vehicle.updatedAt).getTime() : 0;
  return `/api/vehicles/${vehicle.id}/image?v=${version}`;
}

/**
 * `<img>` de la photo d'un véhicule avec image de remplacement (onError)
 * si le véhicule n'a pas de photo : fallback par défaut = tuile teintée
 * neutre avec icône voiture (jamais d'aplats sombres ni d'initiales),
 * ou `fallback` personnalisé.
 *
 * N'utilise PAS next/image (route API interne, formats/versions dynamiques).
 */
export function VehicleImage({
  vehicle,
  alt,
  className,
  fallback,
  fallbackClassName,
  fallbackTextClassName,
}: {
  vehicle: {
    id: string;
    brand: string;
    model: string;
    updatedAt?: Date | string | null;
  };
  alt?: string;
  /** Classes du <img> (ex : "h-full w-full object-cover"). */
  className?: string;
  /** Fallback personnalisé (ex : une icône) — remplace le dégradé + initiales. */
  fallback?: ReactNode;
  /** Classes du conteneur du fallback (défaut : "h-full w-full"). */
  fallbackClassName?: string;
  /** Classes du texte du fallback par défaut (initiales). */
  fallbackTextClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    if (fallback) {
      return (
        <div className={cn("flex h-full w-full items-center justify-center", fallbackClassName)}>
          {fallback}
        </div>
      );
    }
    return (
      <div
        className={cn(
          "flex h-full w-full items-center justify-center bg-surface-hover text-muted-foreground dark:bg-[var(--neutral-tint)]",
          fallbackClassName
        )}
        aria-hidden="true"
      >
        <AppIcon name="vehicle" size="sm" className={cn("h-1/2 w-1/2 max-h-8 max-w-8 shrink-0", fallbackTextClassName)} />
      </div>
    );
  }

  return (
    <img
      src={vehicleImageSrc(vehicle)}
      alt={alt ?? `${vehicle.brand} ${vehicle.model}`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

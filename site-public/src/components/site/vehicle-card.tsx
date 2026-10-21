"use client";

import { useState } from "react";
import Link from "next/link";
import { Fuel, Settings2, Users, ArrowUpRight, CarFront } from "lucide-react";
import { cn, vehicleSlug } from "@/lib/utils";
import { formatNumber } from "@/lib/format";
import { useI18n } from "./i18n-provider";
import { BrandEmblem } from "./brand-emblem";
import { brandCopy, categoryLabel } from "@/lib/brand-copy";
import { journeyQuery, type Journey } from "@/lib/journey";
import type { PublicVehicle } from "@/lib/types";
import type { Dictionary } from "@/lib/messages";
import { Badge } from "@/components/ui/badge";

export function vehicleIllustration(vehicle: PublicVehicle) {
  const model = `${vehicle.brand} ${vehicle.model}`.toLowerCase();
  if (model === "dacia logan") return "/images/vehicle-logan.webp";
  if (model.startsWith("renault clio")) return "/images/vehicle-clio.webp";
  if (model === "hyundai tucson") return "/images/vehicle-tucson.webp";
  return null;
}
export function statusLabelFrom(status: string, t: Dictionary) {
  const key = status as keyof Dictionary["vehicleStatus"];
  return t.vehicleStatus[key] ?? t.vehicleStatus.out;
}
export function VehicleImage({
  vehicle,
  className,
  sizes,
  priority = false,
}: {
  vehicle: PublicVehicle;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  // Sources définitivement écartées (vraiment inaffichables).
  const [failedSources, setFailedSources] = useState<string[]>([]);
  // Nombre de nouvelles tentatives par source (cache-busting) : un échec
  // passager (DB/pooler, CDN) ne doit pas masquer la photo définitivement.
  const [retries, setRetries] = useState<Record<string, number>>({});
  const [waitingOn, setWaitingOn] = useState<string | null>(null);
  const hasPhoto =
    vehicle.imageUrl && /^(https?:\/\/|\/|data:image\/)/.test(vehicle.imageUrl);
  const realPhoto =
    hasPhoto && !failedSources.includes(vehicle.imageUrl!)
      ? vehicle.imageUrl!
      : null;
  const illustration = vehicleIllustration(vehicle);
  const baseSrc =
    realPhoto ??
    (illustration && !failedSources.includes(illustration)
      ? illustration
      : null);
  const retryN = baseSrc ? (retries[baseSrc] ?? 0) : 0;
  const src =
    baseSrc && waitingOn !== baseSrc
      ? retryN > 0
        ? `${baseSrc}${baseSrc.includes("?") ? "&" : "?"}retry=${retryN}`
        : baseSrc
      : null;
  const isIllustration = !!baseSrc && !realPhoto;

  const handleError = (bad: string) => {
    const n = retries[bad] ?? 0;
    if (n < 2) {
      // Échec potentiellement temporaire : nouvelle tentative différée avec
      // cache-buster, puis bascule sur l'illustration / le fallback.
      setWaitingOn(bad);
      window.setTimeout(() => {
        setRetries((prev) => ({ ...prev, [bad]: (prev[bad] ?? 0) + 1 }));
        setWaitingOn((current) => (current === bad ? null : current));
      }, 2000);
      return;
    }
    setFailedSources((prev) => (prev.includes(bad) ? prev : [...prev, bad]));
  };

  return (
    <div className={cn("vehicle-photo", className)}>
      {src ? (
        <img
          src={src}
          alt={`${vehicle.brand} ${vehicle.model}${isIllustration ? ` — ${c.illustration}` : ""}`}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          sizes={sizes}
          width={1000}
          height={667}
          onError={() => baseSrc && handleError(baseSrc)}
        />
      ) : waitingOn && baseSrc === waitingOn ? (
        // En attente de nouvelle tentative : conteneur neutre (pas de
        // « photo manquante » qui apparaîtrait puis disparaîtrait).
        <div className="vehicle-fallback" aria-hidden="true" />
      ) : (
        <div className="vehicle-fallback">
          <CarFront aria-hidden="true" />
          <span>{c.missingPhoto}</span>
        </div>
      )}
      {isIllustration && (
        <span className="vehicle-illustration">{c.illustration}</span>
      )}
    </div>
  );
}

export function VehicleCard({
  vehicle,
  journey,
}: {
  vehicle: PublicVehicle;
  journey?: Journey;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const href = `/vehicules/${vehicleSlug(vehicle)}${journeyQuery(journey)}`;
  const tone =
    vehicle.status === "available"
      ? "green"
      : vehicle.status === "maintenance"
        ? "amber"
        : ["rented", "reserved"].includes(vehicle.status)
          ? "blue"
          : "red";
  const fuel =
    locale === "ar"
      ? {
          essence: "بنزين",
          diesel: "ديزل",
          hybride: "هجين",
          électrique: "كهربائي",
        }[vehicle.fuelType] || vehicle.fuelType
      : vehicle.fuelType.charAt(0).toUpperCase() + vehicle.fuelType.slice(1);
  return (
    <article className="vehicle-sheet">
      <Link href={href} className="vehicle-photo-link" tabIndex={-1}>
        <VehicleImage vehicle={vehicle} />
        <div className="vehicle-top-meta">
          <span className="vehicle-category">
            {categoryLabel(vehicle.category.name, locale)}
          </span>
          <Badge tone={tone}>{statusLabelFrom(vehicle.status, t)}</Badge>
        </div>
      </Link>
      <div className="vehicle-heading">
        <h3>
          <Link href={href}>
            <BrandEmblem brand={vehicle.brand} className="vehicle-brand-emblem" />
            <span className="uppercase">{vehicle.brand}</span>{" "}
            {vehicle.model}
          </Link>
        </h3>
        <span>{vehicle.year}</span>
      </div>
      <div className="vehicle-specs">
        <span>
          <Settings2 aria-hidden="true" />
          {vehicle.transmission === "automatique"
            ? t.fleet.automatic
            : t.fleet.manual}
        </span>
        <span>
          <Fuel aria-hidden="true" />
          {fuel}
        </span>
        <span>
          <Users aria-hidden="true" />
          {vehicle.seats} {t.vehicleDetail.seats.toLowerCase()}
        </span>
      </div>
      <div className="vehicle-bottom">
        <div className="vehicle-price">
          <small>{t.common.from}</small>
          <strong>
            {formatNumber(vehicle.priceDay)}
            <span>MAD</span>
          </strong>
          <span>{t.common.perDay}</span>
        </div>
        <Link
          href={href}
          className="text-link"
          aria-label={`${c.model} ${vehicle.brand} ${vehicle.model}`}
        >
          {c.model}
          <ArrowUpRight className="directional" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

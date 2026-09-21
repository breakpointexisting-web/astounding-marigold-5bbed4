"use client";

import { useRef } from "react";
import {
  Fuel,
  Settings2,
  Users,
  DoorOpen,
  Calendar,
  ShieldCheck,
  Check,
  ArrowUpRight,
  Gauge,
  Maximize2,
  X,
  CircleHelp,
} from "lucide-react";
import { useI18n } from "./i18n-provider";
import { vehicleSlug } from "@/lib/utils";
import { formatMAD, formatNumber } from "@/lib/format";
import {
  VehicleImage,
  vehicleIllustration,
  statusLabelFrom,
} from "./vehicle-card";
import { ButtonLink, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { brandCopy, categoryLabel } from "@/lib/brand-copy";
import { journeyQuery, type Journey } from "@/lib/journey";
import type { PublicVehicle } from "@/lib/types";

export function VehicleDetailClient({
  vehicle,
  journey,
}: {
  vehicle: PublicVehicle;
  journey?: Journey;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const bookable = ["available", "reserved", "rented"].includes(vehicle.status);
  const specs = [
    {
      label: t.vehicleDetail.fuel,
      value:
        locale === "ar"
          ? {
              essence: "بنزين",
              diesel: "ديزل",
              hybride: "هجين",
              électrique: "كهربائي",
            }[vehicle.fuelType] || vehicle.fuelType
          : vehicle.fuelType,
      icon: Fuel,
    },
    {
      label: t.vehicleDetail.transmission,
      value:
        vehicle.transmission === "automatique"
          ? t.fleet.automatic
          : t.fleet.manual,
      icon: Settings2,
    },
    { label: t.vehicleDetail.seats, value: String(vehicle.seats), icon: Users },
    {
      label: t.vehicleDetail.doors,
      value: String(vehicle.doors),
      icon: DoorOpen,
    },
    {
      label: t.vehicleDetail.year,
      value: String(vehicle.year),
      icon: Calendar,
    },
    {
      label: t.vehicleDetail.mileage,
      value: `${formatNumber(vehicle.mileage)} km`,
      icon: Gauge,
    },
  ];
  const rates = [
    { label: c.days1, rate: vehicle.category.basePriceDay },
    { label: c.days3, rate: vehicle.category.price3to6Days },
    { label: c.days7, rate: vehicle.category.price7plusDays },
  ];
  const isIllustration = !vehicle.imageUrl && !!vehicleIllustration(vehicle);
  return (
    <div className="site-container page-content detail-layout">
      <div>
        <div className="detail-image relative">
          <VehicleImage vehicle={vehicle} priority />
          {(vehicle.imageUrl || vehicleIllustration(vehicle)) && (
            <Button
              variant="white"
              size="sm"
              className="absolute end-3 top-3 !h-11 !w-11 !p-0"
              onClick={() => dialog.current?.showModal()}
              aria-label={
                locale === "fr" ? "Agrandir la photographie" : "تكبير الصورة"
              }
            >
              <Maximize2 aria-hidden="true" />
            </Button>
          )}
        </div>
        {isIllustration && (
          <p className="detail-photo-caption">
            <CircleHelp size={12} aria-hidden="true" />
            {c.detailPhotoNote}
          </p>
        )}
        <section className="detail-content">
          <h2>{c.detailSpecs}</h2>
          <dl className="detail-specs">
            {specs.map((spec) => (
              <div key={spec.label}>
                <dt>
                  <spec.icon aria-hidden="true" />
                  {spec.label}
                </dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>
        {vehicle.description && (
          <section className="detail-content">
            <h2>{t.vehicleDetail.about}</h2>
            <p>{vehicle.description}</p>
          </section>
        )}
        <section className="detail-content">
          <h2>{t.vehicleDetail.equip}</h2>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {t.vehicleDetail.equipList.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <Check
                  size={14}
                  className="shrink-0 text-success"
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <aside className="detail-aside">
        <div className="detail-booking">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="micro-label text-muted-foreground">
              {categoryLabel(vehicle.category.name, locale)}
            </span>
            <Badge
              tone={
                vehicle.status === "available"
                  ? "green"
                  : vehicle.status === "maintenance"
                    ? "amber"
                    : "blue"
              }
            >
              {statusLabelFrom(vehicle.status, t)}
            </Badge>
          </div>
          <h2>
            {vehicle.brand} {vehicle.model}
          </h2>
          <p>
            {vehicle.year} · {vehicle.color || vehicle.category.name}
          </p>
          <div className="price-display">
            <strong>{formatNumber(vehicle.category.basePriceDay)}</strong>
            <span>MAD</span>
          </div>
          <p>{c.detailPriceNote}</p>
          <table className="price-table">
            <caption className="sr-only">
              {t.vehicleDetail.tarif} — {c.daily}
            </caption>
            <tbody>
              {rates.map((rate) => (
                <tr key={rate.label}>
                  <th scope="row">{rate.label}</th>
                  <td>{rate.rate != null ? formatMAD(rate.rate) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {bookable ? (
            <ButtonLink
              href={`/reservation/${vehicleSlug(vehicle)}${journeyQuery(journey)}`}
              variant="red"
              size="lg"
              className="w-full"
            >
              {t.vehicleDetail.bookThis}
              <ArrowUpRight className="directional" aria-hidden="true" />
            </ButtonLink>
          ) : (
            <>
              <p className="form-feedback form-feedback--info mb-4">
                {c.unavailable}
              </p>
              <ButtonLink href="/contact" variant="outline" className="w-full">
                {c.requestDetails}
              </ButtonLink>
            </>
          )}
          <p className="form-help mt-4 text-center">{c.availabilityNote}</p>
        </div>
        <div className="detail-terms">
          <h3>
            <ShieldCheck aria-hidden="true" />
            {t.vehicleDetail.terms}
          </h3>
          <ul>
            {t.vehicleDetail.termsList.map((item) => (
              <li key={item}>
                <Check aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <dialog
        ref={dialog}
        className="image-dialog"
        aria-labelledby="image-dialog-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="image-dialog-inner">
          <div className="flex items-center justify-between gap-6 p-4">
            <h2 id="image-dialog-title" className="!font-sans !text-lg">
              {vehicle.brand} {vehicle.model}
            </h2>
            <Button
              variant="ghost"
              className="!h-11 !w-11 !p-0"
              onClick={() => dialog.current?.close()}
              aria-label={
                locale === "fr" ? "Fermer la photographie" : "إغلاق الصورة"
              }
            >
              <X />
            </Button>
          </div>
          <VehicleImage vehicle={vehicle} className="aspect-[3/2]" />
          {isIllustration && (
            <p className="p-4 text-xs text-muted-foreground">
              {c.detailPhotoNote}
            </p>
          )}
        </div>
      </dialog>
    </div>
  );
}

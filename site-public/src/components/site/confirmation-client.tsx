"use client";

import {
  CheckCircle2,
  CircleHelp,
  Info,
  Printer,
  ArrowUpRight,
} from "lucide-react";
import { useI18n } from "./i18n-provider";
import { formatMAD, formatDateShort } from "@/lib/format";
import { brandCopy } from "@/lib/brand-copy";
import { vehicleOptions } from "@/lib/content";
import { Button, ButtonLink } from "@/components/ui/button";
import type { PublicReservation } from "@/lib/types";

export function ConfirmationClient({
  reservation,
  reference,
  isDemo = false,
}: {
  reservation: PublicReservation | null;
  reference: string;
  isDemo?: boolean;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  if (!reservation)
    return (
      <section className="section section-ivory">
        <div className="site-container !max-w-3xl">
          <div className="empty-state">
            <CircleHelp aria-hidden="true" />
            <h1 className="!text-4xl">{c.unknownConfirmation}</h1>
            <p>{c.unknownConfirmationDesc}</p>
            <ButtonLink href="/contact" variant="outline">
              {c.requestDetails}
              <ArrowUpRight className="directional" aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
      </section>
    );
  let optionsHT = 0;
  let selected: { id: string; label: string; totalHT: number }[] = [];
  try {
    const parsed = JSON.parse(reservation.options || "{}");
    optionsHT = typeof parsed.optionsHT === "number" ? parsed.optionsHT : 0;
    if (Array.isArray(parsed.options)) selected = parsed.options;
    else if (Array.isArray(parsed.ids))
      selected = parsed.ids.map((id: string) => ({
        id,
        label: vehicleOptions.find((option) => option.id === id)?.label || id,
        totalHT: 0,
      }));
  } catch {
    /* Optional legacy options field. */
  }
  const facts = [
    {
      label: t.confirmation.depart,
      value: formatDateShort(reservation.startDate),
    },
    {
      label: t.confirmation.retour,
      value: formatDateShort(reservation.endDate),
    },
    { label: t.confirmation.pickup, value: reservation.pickupLocation || "—" },
    {
      label: t.confirmation.dropoff,
      value: reservation.dropoffLocation || "—",
    },
  ];
  return (
    <section className="section section-ivory">
      <div className="site-container !max-w-[820px]">
        <article className="document-sheet">
          <div className="flex items-center justify-between gap-5">
            <p className="eyebrow">{t.confirmation.summary}</p>
            <CheckCircle2
              size={29}
              strokeWidth={1.3}
              className="text-success"
              aria-hidden="true"
            />
          </div>
          <h1 className="mt-6">{t.confirmation.title}</h1>
          <p className="mt-5 text-sm text-muted-foreground">
            {isDemo ? c.demoBooking : t.confirmation.lead}
          </p>
          <p className="mt-6 border-y border-border py-4 font-mono text-lg text-brand break-words">
            {reference}
          </p>
          {isDemo && (
            <p className="form-feedback form-feedback--info mt-6">
              <Info aria-hidden="true" />
              {c.preview}
            </p>
          )}
          <div className="mt-8">
            <p className="micro-label text-muted-foreground">
              {t.confirmation.vehicle}
            </p>
            <h2 className="mt-3">
              {reservation.vehicle
                ? `${reservation.vehicle.brand} ${reservation.vehicle.model}`
                : t.confirmation.vehicle}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {reservation.days}{" "}
              {reservation.days > 1 ? t.booking.days : t.booking.day}
            </p>
          </div>
          <dl className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {facts.map((fact) => (
              <div key={fact.label} className="border-b border-border pb-4">
                <dt className="text-[11px] text-muted-foreground">
                  {fact.label}
                </dt>
                <dd className="mt-2 text-sm">{fact.value}</dd>
              </div>
            ))}
          </dl>
          <table className="price-table mt-8">
            <caption className="sr-only">{t.confirmation.summary}</caption>
            <tbody>
              <tr>
                <th scope="row">
                  {t.confirmation.vehicle} · {reservation.days} {t.booking.days}
                </th>
                <td>{formatMAD(reservation.subtotalHT - optionsHT)}</td>
              </tr>
              {selected.map((option) => (
                <tr key={option.id}>
                  <th scope="row">
                    {t.booking.optionLabels[option.id] || option.label}
                  </th>
                  <td>{formatMAD(option.totalHT)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">{t.confirmation.tva}</th>
                <td>{formatMAD(reservation.tvaAmount)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="!font-medium !text-foreground">
                  {t.confirmation.totalTTC}
                </th>
                <td className="!py-5 text-2xl font-medium tracking-tight">
                  {formatMAD(reservation.totalTTC)}
                </td>
              </tr>
            </tfoot>
          </table>
          <div className="no-print mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/" variant="primary">
              {c.home}
            </ButtonLink>
            <Button onClick={() => window.print()} variant="outline">
              <Printer aria-hidden="true" />
              {locale === "fr" ? "Imprimer le récapitulatif" : "طباعة الملخص"}
            </Button>
            <ButtonLink href="/contact" variant="ghost">
              {t.nav.contact}
            </ButtonLink>
          </div>
        </article>
      </div>
    </section>
  );
}

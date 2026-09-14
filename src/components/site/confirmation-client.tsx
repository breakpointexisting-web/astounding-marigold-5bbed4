"use client";

import Link from "next/link";
import { CircleCheck, Calendar, MapPin, Car, Clock, Phone, FileCheck2, ShieldCheck, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { formatMAD, formatDateShort, formatDateTime } from "@/lib/format";
import { vehicleOptions } from "@/lib/content";
import { Button } from "@/components/ui/button";
const PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";

import type { PublicReservation } from "@/lib/types";

export function ConfirmationClient({ reservation, reference }: { reservation: PublicReservation | null; reference: string }) {
  const { t } = useI18n();
  const selected = parseSelectedOptions(reservation?.options ?? null, t);

  return (
    <section className="bg-warm-white pb-20 pt-28 sm:pt-32 lg:pb-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-ok-border bg-ok-bg">
            <CircleCheck className="h-8 w-8 text-ok" strokeWidth={2} />
          </div>
          <h1 className="mt-7 font-display text-[2rem] font-extrabold leading-[0.95] tracking-[-0.04em] text-foreground sm:text-[2.5rem]">{t.confirmation.title}</h1>
          <p className="mx-auto mt-4 max-w-md text-[14.5px] leading-[1.7] text-foreground-soft">{t.confirmation.lead}</p>
          <div className="mt-7 inline-flex items-center gap-3 rounded-full border border-border bg-surface px-5 py-2.5 shadow-soft">
            <FileCheck2 className="h-4 w-4 text-red" strokeWidth={2.2} />
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-foreground-faint">{t.confirmation.reference}</span>
            <span className="font-mono text-[14px] font-bold tracking-tight text-foreground" dir="ltr">
              {reference}
            </span>
          </div>
        </div>

        {reservation ? (
          <div className="mt-12">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-red/60" aria-hidden="true" />
              <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.14em] text-foreground">Récapitulatif</h2>
            </div>

            <div className="panel mt-5 overflow-hidden">
              <div className="flex items-center gap-4 border-b border-border bg-ivory/40 px-6 py-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface">
                  <Car className="h-5 w-5 text-foreground" strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-[15.5px] font-bold tracking-[-0.02em] text-foreground">
                    {reservation.vehicle ? `${reservation.vehicle.brand} ${reservation.vehicle.model}` : t.confirmation.vehicle}
                  </p>
                  <p className="mt-0.5 text-[12px] text-foreground-faint">
                    {reservation.vehicle ? `${reservation.vehicle.category.name} • ${reservation.vehicle.year} • ${formatMAD(reservation.vehicle.category.basePriceDay)} / jour HT` : ""}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2">
                <FactLine icon={Calendar} label={t.confirmation.depart} value={formatDateTime(reservation.startDate)} />
                <FactLine icon={Clock} label={t.confirmation.retour} value={formatDateTime(reservation.endDate)} />
                <FactLine icon={MapPin} label={t.confirmation.pickup} value={reservation.pickupLocation || "—"} />
                <FactLine icon={MapPin} label={t.confirmation.dropoff} value={reservation.dropoffLocation || "—"} />
                <FactLine icon={Car} label={t.confirmation.duration} value={`${reservation.days} ${reservation.days > 1 ? t.booking.days : t.booking.day}`} />
                <FactLine icon={FileCheck2} label="Total TTC" value={formatMAD(reservation.totalTTC)} strong />
              </dl>
            </div>

            <div className="panel mt-6 p-6 sm:p-7">
              <p className="flex items-center gap-2 font-display text-[11px] font-bold uppercase tracking-[0.12em] text-foreground-faint">
                <span className="h-px w-6 bg-red/50" aria-hidden="true" />
                Détail tarifaire — Prix HT / jour, TVA 20% incluse au total
              </p>
              <PricingDetail reservation={reservation} selected={selected} t={t} />
              <p className="mt-5 flex items-center gap-2 rounded-xl bg-ivory/60 px-4 py-3 text-[11.5px] leading-5 text-foreground-faint">
                <ShieldCheck className="h-4 w-4 shrink-0 text-ok" />
                Prix cohérents sur tout le site : journalier HT, total TTC. Aucun frais caché.
              </p>
            </div>

            <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-6 py-5 text-center sm:flex-row sm:text-left">
              <p className="flex items-center gap-2.5 text-[13.5px] tracking-[-0.01em] text-foreground-soft">
                <Phone className="h-4 w-4 shrink-0 text-foreground-faint" />
                {t.confirmation.question}
              </p>
              <a href={`tel:${PHONE}`} dir="ltr" className="rounded-full border border-border-strong bg-white px-4 py-2 text-[13px] font-bold tabular-nums tracking-[-0.01em] text-foreground transition-colors hover:border-foreground/20">
                {PHONE}
              </a>
            </div>

            <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link href="/vehicules" className="w-full sm:w-auto">
                <Button variant="secondary" size="md" className="w-full sm:w-auto gap-2">
                  {t.confirmation.viewFleet}
                  <ArrowUpRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/" className="w-full sm:w-auto">
                <Button variant="primary" size="md" className="w-full sm:w-auto">
                  {t.confirmation.backHome}
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="panel mt-10 border-dashed px-6 py-16 text-center">
            <p className="text-[14px] leading-6 text-foreground-soft">{t.confirmation.detailsUnavailable}</p>
          </div>
        )}
      </div>
    </section>
  );
}

function FactLine({ icon: Icon, label, value, strong }: { icon: typeof Car; label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 bg-surface px-6 py-4">
      <dt className="flex items-center gap-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-foreground-faint">
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.7} />
        {label}
      </dt>
      <dd className={strong ? "font-display text-[15px] font-extrabold tracking-[-0.02em] text-red tnum" : "text-[13px] font-semibold tracking-[-0.01em] text-foreground"}>{value}</dd>
    </div>
  );
}

function parseSelectedOptions(optionsRaw: string | null, t: any): { id: string; label: string; totalHT: number }[] {
  if (!optionsRaw) return [];
  try {
    const parsed = JSON.parse(optionsRaw);
    if (parsed?.options && Array.isArray(parsed.options)) {
      return parsed.options.map((o: any) => ({
        id: o.id,
        label: o.label,
        totalHT: o.totalHT ?? 0,
      }));
    }
    if (Array.isArray(parsed.ids)) {
      return parsed.ids
        .map((id: string) => {
          const opt = vehicleOptions.find((o) => o.id === id);
          const label = t?.booking?.optionLabels?.[id] ?? opt?.label ?? id;
          return opt ? { id, label, totalHT: 0 } : null;
        })
        .filter(Boolean) as { id: string; label: string; totalHT: number }[];
    }
  } catch {}
  return [];
}

function PricingDetail({ reservation, selected, t }: { reservation: any; selected: { id: string; label: string; totalHT: number }[]; t: any }) {
  const optionsHT = (() => {
    try {
      const parsed = JSON.parse(reservation.options || "{}");
      return typeof parsed.optionsHT === "number" ? parsed.optionsHT : 0;
    } catch {
      return 0;
    }
  })();
  const vehicleHT = reservation.subtotalHT - optionsHT;

  return (
    <dl className="mt-5 space-y-3 text-[13.5px]">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-foreground-soft">
          {t.confirmation.vehicle} • {formatDateShort(reservation.startDate)} → {formatDateShort(reservation.endDate)} • {reservation.days}j HT
        </dt>
        <dd className="font-semibold tabular-nums tracking-[-0.01em] text-foreground">{formatMAD(vehicleHT)} HT</dd>
      </div>
      {selected.length > 0 && (
        <>
          {selected.map((o) => (
            <div key={o.id} className="flex items-baseline justify-between gap-3">
              <dt className="text-foreground-faint">{o.label} HT</dt>
              <dd className="tabular-nums text-foreground-soft">{formatMAD(o.totalHT)} HT</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-foreground-faint">{t.confirmation.optionsHT}</dt>
            <dd className="tabular-nums text-foreground-soft">{formatMAD(optionsHT)} HT</dd>
          </div>
        </>
      )}
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-foreground-faint">TVA 20%</dt>
        <dd className="tabular-nums text-foreground-soft">{formatMAD(reservation.tvaAmount)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-3 border-t border-border pt-4">
        <dt className="text-[12px] font-bold uppercase tracking-[0.08em] text-foreground">Total TTC</dt>
        <dd className="font-display text-[22px] font-extrabold tracking-[-0.03em] text-red tnum">{formatMAD(reservation.totalTTC)} TTC</dd>
      </div>
    </dl>
  );
}

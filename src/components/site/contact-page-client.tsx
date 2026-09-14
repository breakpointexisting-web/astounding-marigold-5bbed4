"use client";

import { MapPin, Phone, Mail, Clock, ExternalLink, ShieldCheck } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { ContactForm } from "@/components/site/contact-form";
import { WhatsAppQr } from "@/components/site/whatsapp-qr";
import { WhatsAppGlyph } from "@/components/site/whatsapp-glyph";
import { GoogleMapEmbed } from "@/components/site/google-map-embed";
import type { Agency } from "@/lib/types";
import { Button } from "@/components/ui/button";

const DEFAULT_ADDRESS = "12 Bd Mohammed V";
const DEFAULT_CITY = "Casablanca";

function getAddress(agency?: Agency | null): string {
  const addr = agency?.address?.trim() || DEFAULT_ADDRESS;
  const city = agency?.city?.trim() || DEFAULT_CITY;
  return `${addr}, ${city}, Maroc`;
}

export function ContactPageClient({ agency }: { agency?: Agency | null }) {
  const { t } = useI18n();
  const address = getAddress(agency);
  const mapsQuery = address;
  const phone = agency?.phone?.trim() || "+212 661 412759";
  const email = agency?.email?.trim() || "contact@ahmed-red-cars.ma";
  const waNumber = phone.replace(/[^0-9]/g, "");
  const waHref = `https://wa.me/${waNumber}?text=${encodeURIComponent(t.common.whatsappMsg)}`;

  const rows = [
    {
      key: "address",
      icon: MapPin,
      label: t.contact.address,
      value: address,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
      external: true,
    },
    { key: "phone", icon: Phone, label: t.contact.phone, value: phone, href: `tel:${phone}`, ltr: true },
    { key: "email", icon: Mail, label: t.contact.email, value: email, href: `mailto:${email}` },
    { key: "hours", icon: Clock, label: t.contact.hours, value: "8h – 20h • 7j/7", ltr: true },
  ] as const;

  return (
    <div className="bg-warm-white">
      <div className="container-premium grid grid-cols-1 gap-12 py-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-16">
        {/* Coordonnées — mobile first, en premier */}
        <div className="order-1 min-w-0 lg:order-2">
          <h2 className="font-display text-[18px] font-bold tracking-[-0.02em] text-foreground">{t.contact.coordinates}</h2>
          <div className="mt-3 h-0.5 w-10 bg-red" aria-hidden="true" />

          <dl className="mt-6 border-t border-border">
            {rows.map((r) => (
              <div key={r.key} className="group flex items-start gap-4 border-b border-border py-5 transition-colors hover:bg-ivory/20">
                <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-foreground-faint group-hover:text-foreground" strokeWidth={1.7} aria-hidden="true" />
                <dt className="w-[5rem] shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.10em] text-foreground-faint">{r.label}</dt>
                <dd className="min-w-0 flex-1 text-right text-[13.5px] font-medium leading-6 tracking-[-0.01em] text-foreground">
                  {"href" in r && r.href ? (
                    <a
                      href={r.href}
                      dir={"ltr" in r && r.ltr ? "ltr" : undefined}
                      {...("external" in r && r.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="break-words transition-colors hover:text-red-deep"
                    >
                      {r.value}
                    </a>
                  ) : (
                    <span dir={"ltr" in r && r.ltr ? "ltr" : undefined} className="tabular-nums">
                      {r.value}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a href={`tel:${phone}`} className="inline-flex">
              <Button variant="secondary" size="md" className="w-full sm:w-auto">
                <Phone className="h-4 w-4" />
                <span dir="ltr" className="tabular-nums">
                  {phone}
                </span>
              </Button>
            </a>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1FA855] px-5 text-[13.5px] font-semibold tracking-[-0.01em] text-white shadow-soft transition-all hover:brightness-[1.05] active:scale-[0.98]"
            >
              <WhatsAppGlyph className="h-4 w-4" />
              WhatsApp
            </a>
          </div>

          <div className="mt-10 rounded-2xl border border-border bg-ivory/40 p-6">
            <h3 className="font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">{t.contact.deliveryTitle}</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {t.contact.zones.map((l) => (
                <span key={l} className="rounded-full border border-border bg-surface px-3 py-1.5 text-[12px] font-medium tracking-[-0.01em] text-foreground-soft">
                  {l}
                </span>
              ))}
            </div>
            <p className="mt-4 max-w-md text-[13px] leading-[1.6] text-foreground-soft">{t.contact.deliveryDesc}</p>
          </div>

          <div className="mt-8">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[14px] font-bold tracking-[-0.01em] text-foreground">{t.contact.mapTitle}</h3>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-[-0.01em] text-foreground-soft hover:text-red-deep"
              >
                {t.contact.openInMaps}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
            <div className="mt-4 overflow-hidden rounded-2xl border border-border">
              <GoogleMapEmbed query={mapsQuery} height={260} />
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.10em] text-foreground-faint">{t.contact.whatsappQr}</p>
            <WhatsAppQr size={92} phone={phone} className="mt-4" />
            <p className="mt-3 flex items-center gap-2 text-[11px] leading-4 text-foreground-faint">
              <ShieldCheck className="h-3.5 w-3.5 text-ok" />
              QR discret — utile au comptoir, documents, pas d'overlay
            </p>
          </div>
        </div>

        {/* Formulaire — voie longue, à gauche sur desktop */}
        <div className="order-2 min-w-0 lg:order-1">
          <h2 className="font-display text-[18px] font-bold tracking-[-0.02em] text-foreground">{t.contact.sectionTitle}</h2>
          <div className="mt-3 h-0.5 w-10 bg-red" aria-hidden="true" />
          <p className="mb-7 mt-4 max-w-md text-[13.5px] leading-[1.65] text-foreground-soft">{t.contact.message}</p>
          <div className="panel p-6 sm:p-7">
            <ContactForm />
          </div>
        </div>
      </div>
    </div>
  );
}

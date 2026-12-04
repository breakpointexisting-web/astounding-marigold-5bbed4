"use client";

import { MapPin, Phone, Mail, Clock, ArrowUpRight } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { ContactForm } from "./contact-form";
import { GoogleMapEmbed } from "./google-map-embed";
import { brandCopy } from "@/lib/brand-copy";
import { buttonClasses } from "@/components/ui/button";
import type { Agency } from "@/lib/types";

export function ContactPageClient({ agency }: { agency?: Agency | null }) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const address = agency
    ? `${agency.address}, ${agency.city}, Maroc`
    : process.env.NEXT_PUBLIC_ADDRESS || "Maroc";
  const phone =
    agency?.phone || process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";
  const email =
    agency?.email ||
    process.env.NEXT_PUBLIC_CONTACT_EMAIL ||
    "contact@ahmed-red-cars.ma";
  return (
    <div className="site-container page-content contact-layout">
      <div>
        <div className="contact-form-heading">
          <h2>{t.contact.sectionTitle}</h2>
          <p>{t.contact.message}</p>
        </div>
        <ContactForm />
      </div>
      <aside className="contact-aside">
        <p className="eyebrow mb-5">{c.footerContact}</p>
        <h2>{c.contactDirect}</h2>
        <div className="contact-facts">
          <div>
            <MapPin aria-hidden="true" />
            <p>
              <small>{t.contact.address}</small>
              {address}
            </p>
          </div>
          <div>
            <Phone aria-hidden="true" />
            <p>
              <small>{t.contact.phone}</small>
              <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} dir="ltr">
                {phone}
              </a>
            </p>
          </div>
          <div>
            <Mail aria-hidden="true" />
            <p className="min-w-0">
              <small>{t.contact.email}</small>
              <a href={`mailto:${email}`} className="break-all">
                {email}
              </a>
            </p>
          </div>
          <div>
            <Clock aria-hidden="true" />
            <p>
              <small>{t.contact.hours}</small>8h – 20h
            </p>
          </div>
        </div>
        <a
          href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(t.common.whatsappMsg)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({ variant: "outline", size: "sm" })}
        >
          {c.whatsapp}
          <ArrowUpRight className="directional" aria-hidden="true" />
        </a>
        <div className="contact-map">
          <GoogleMapEmbed query={address} height={220} />
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-link mt-3 !text-[length:var(--type-label-size)]"
          >
            {t.contact.openInMaps}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </a>
        </div>
        <div className="contact-zones">
          <h3>{t.contact.deliveryTitle}</h3>
          <div>
            {t.contact.zones.map((zone) => (
              <span key={zone}>{zone}</span>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}

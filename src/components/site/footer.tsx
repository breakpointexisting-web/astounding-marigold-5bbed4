"use client";

import Link from "next/link";
import { MapPin, Phone, Mail, Clock, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { WhatsAppQr } from "@/components/site/whatsapp-qr";
import { BrandLockup } from "@/components/ui/brand-lockup";
import type { Agency } from "@/lib/types";

const SITE_NAME = "AHMED-RED-CARS";
const PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";
const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@ahmed-red-cars.ma";
const ADDRESS = "12 Bd Mohammed V, Casablanca";

export function Footer({ agency }: { agency?: Agency | null }) {
  const { t } = useI18n();
  const phone = agency?.phone?.trim() || PHONE;
  const email = agency?.email?.trim() || EMAIL;
  const address = agency?.address?.trim()
    ? `${agency.address}${agency.city ? `, ${agency.city}` : ""}`
    : ADDRESS;
  const name = agency?.name || SITE_NAME;

  const companyLinks = [
    { href: "/a-propos", label: t.nav.about },
    { href: "/services", label: t.nav.services },
    { href: "/faq", label: "FAQ" },
    { href: "/contact", label: t.nav.contact },
    { href: "/conditions", label: t.common.cgv },
    { href: "/confidentialite", label: t.common.privacy },
  ];

  const legal = [
    { label: "ICE", value: agency?.ice },
    { label: "IF", value: agency?.ifNumber },
    { label: "RC", value: agency?.rc },
    { label: "Patente", value: agency?.patente },
  ].filter((l) => Boolean(l.value));

  return (
    <footer className="bg-ink text-ivory">
      <div className="h-0.5 w-full bg-red" aria-hidden="true" />

      <div className="mx-auto max-w-[80rem] px-4 pb-28 pt-12 sm:px-6 sm:pb-16 sm:pt-16 lg:px-8 lg:pt-20">
        <div className="grid grid-cols-2 gap-x-8 gap-y-12 md:grid-cols-4 lg:gap-x-12">
          {/* Marque — lockup unique, pas de vide décoratif */}
          <div className="col-span-2 min-w-0 md:col-span-1">
            <BrandLockup tone="ivory" name={name} />
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ivory/40">{t.common.locationPremium}</p>
            <p className="mt-4 max-w-xs text-[13px] leading-[1.65] text-ivory/55">{t.hero.subtitle}</p>
            <div className="mt-8">
              <WhatsAppQr size={72} phone={phone} showHint={false} />
              <p className="mt-3 text-[11px] leading-4 text-ivory/40">Scan • WhatsApp direct • Réponse rapide</p>
            </div>
          </div>

          {/* Flotte — liens profonds réels */}
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ivory/45">Flotte</h2>
            <ul className="mt-5 space-y-1">
              {t.common.categories.map((c) => (
                <li key={c}>
                  <Link
                    href={`/vehicules?categorie=${encodeURIComponent(c)}`}
                    className="group inline-flex items-center gap-1.5 py-1 text-[13px] leading-6 tracking-[-0.01em] text-ivory/60 transition-colors hover:text-ivory"
                  >
                    {c}
                    <ArrowUpRight className="h-3 w-3 opacity-0 transition-all group-hover:opacity-100 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
              <li className="pt-3">
                <Link href="/vehicules" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ivory/80 hover:text-white">
                  Toute la flotte
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Société */}
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ivory/45">Entreprise</h2>
            <ul className="mt-5 space-y-1">
              {companyLinks.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="inline-flex py-1 text-[13px] leading-6 tracking-[-0.01em] text-ivory/60 transition-colors hover:text-ivory"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Coordonnées — une seule source de vérité, données temporaires conservées */}
          <div className="col-span-2 min-w-0 md:col-span-1">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ivory/45">{t.contact.coordinates}</h2>
            <ul className="mt-5 space-y-3.5 text-[13px]">
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ivory/30" strokeWidth={1.7} aria-hidden="true" />
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="leading-[1.5] tracking-[-0.01em] text-ivory/60 transition-colors hover:text-ivory"
                >
                  {address}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-4 w-4 shrink-0 text-ivory/30" strokeWidth={1.7} aria-hidden="true" />
                <a href={`tel:${phone}`} dir="ltr" className="tabular-nums tracking-[-0.01em] text-ivory/60 transition-colors hover:text-ivory">
                  {phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 shrink-0 text-ivory/30" strokeWidth={1.7} aria-hidden="true" />
                <a href={`mailto:${email}`} className="min-w-0 break-all tracking-[-0.01em] text-ivory/60 transition-colors hover:text-ivory">
                  {email}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-ivory/30" strokeWidth={1.7} aria-hidden="true" />
                <span className="tabular-nums tracking-[-0.01em] text-ivory/60">8h – 20h • 7j/7</span>
              </li>
            </ul>

            <div className="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ivory/45">Prix transparents</p>
              <p className="mt-2 text-[12px] leading-[1.6] text-ivory/50">
                Journalier HT • TVA 20% incluse au total • Options claires • Caution détaillée
              </p>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-4 border-t border-white/[0.07] pt-7 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <p className="text-[11.5px] tracking-[-0.01em] text-ivory/45">
            © {new Date().getFullYear()} {name}. {t.common.allRights} — Conçu avec précision automobile.
          </p>
          {legal.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10.5px] uppercase tracking-[0.06em] text-ivory/40">
              {legal.map((l) => (
                <span key={l.label} dir="ltr" className="tabular-nums">
                  <span className="text-ivory/30">{l.label}</span> {l.value}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}

"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Brand } from "./brand";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import type { Agency } from "@/lib/types";

export function Footer({
  agency,
  isDemo = false,
}: {
  agency?: Agency | null;
  isDemo?: boolean;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const phone =
    agency?.phone || process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";
  const email =
    agency?.email ||
    process.env.NEXT_PUBLIC_CONTACT_EMAIL ||
    "contact@ahmed-red-cars.ma";
  const address = agency
    ? `${agency.address}, ${agency.city}`
    : process.env.NEXT_PUBLIC_ADDRESS;
  return (
    <footer className="site-footer">
      <div className="site-container">
        <div className="footer-top">
          <div className="footer-intro">
            <Link href="/" aria-label={`AHMED RED CARS LOCATION AUTOMOBILE · MAROC — ${t.nav.home}`}>
              <Brand />
            </Link>
            <p className="whitespace-pre-line">{c.footerDesc}</p>
          </div>
          <div className="footer-column">
            <h3>{c.footerExplore}</h3>
            <ul>
              <li>
                <Link href="/vehicules">{c.fleetNav}</Link>
              </li>
              <li>
                <Link href="/vehicules?category=Citadine">{c.city}</Link>
              </li>
              <li>
                <Link href="/vehicules?category=SUV">{c.suv}</Link>
              </li>
              <li>
                <Link href="/vehicules?category=Premium">{c.premium}</Link>
              </li>
            </ul>
          </div>
          <div className="footer-column">
            <h3>{c.footerAgency}</h3>
            <ul>
              <li>
                <Link href="/a-propos">{c.aboutNav}</Link>
              </li>
              <li>
                <Link href="/services">{t.nav.services}</Link>
              </li>
              <li>
                <Link href="/faq">{t.faqPage.title}</Link>
              </li>
              <li>
                <Link href="/contact">{t.nav.contact}</Link>
              </li>
            </ul>
          </div>
          <div className="footer-column">
            <h3>{c.footerContact}</h3>
            <a
              href={`tel:${phone.replace(/[^+\d]/g, "")}`}
              dir="ltr"
              className="text-lg tracking-tight"
            >
              {phone}
            </a>
            <br />
            <a href={`mailto:${email}`} className="text-xs break-all">
              {email}
            </a>
            {address && (
              <p className="mt-3">
                {address}
                <br />
                {t.contact.hours} · 8h – 20h
              </p>
            )}
          </div>
        </div>
        {isDemo && (
          <p className="preview-note" data-testid="demo-notice">
            {c.preview}
          </p>
        )}
        <div className="footer-bottom">
          <p>
            © {new Date().getFullYear()} AHMED RED CARS. {t.common.allRights}
          </p>
          <div>
            <Link href="/conditions">{t.common.cgv}</Link>
            <Link href="/confidentialite">{t.common.privacy}</Link>
            <span className="hidden items-center gap-2 lg:inline-flex">
              {c.footerSignature}
              <ArrowUpRight size={12} aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

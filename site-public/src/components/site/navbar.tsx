"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Phone, X } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { Brand } from "./brand";
import { LangSwitcher } from "./lang-switcher";
import { ButtonLink } from "@/components/ui/button";
import { brandCopy } from "@/lib/brand-copy";
import type { Agency } from "@/lib/types";

export function Navbar({ agency }: { agency?: Agency | null }) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const phone =
    agency?.phone || process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";
  const links = [
    { href: "/", label: t.nav.home },
    { href: "/vehicules", label: c.fleetNav },
    { href: "/services", label: t.nav.services },
    { href: "/a-propos", label: c.aboutNav },
    { href: "/contact", label: t.nav.contact },
  ];
  const active = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  useEffect(() => {
    if (!open) return;
    const triggerElement = toggle.current;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const background = [
      ...document.querySelectorAll<HTMLElement>(
        "#main-content, .site-footer, .whatsapp-link",
      ),
    ];
    background.forEach((element) => {
      element.inert = true;
    });
    panel.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== "Tab") return;
      const focusable = panel.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const media = window.matchMedia("(min-width: 1024px)");
    const onWideScreen = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false);
    };
    media.addEventListener("change", onWideScreen);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      background.forEach((element) => {
        element.inert = false;
      });
      document.removeEventListener("keydown", onKeyDown);
      media.removeEventListener("change", onWideScreen);
      triggerElement?.focus();
    };
  }, [open]);

  return (
    <>
      <a href="#main-content" className="skip-link">
        {c.skip}
      </a>
      <header className="site-header">
        <div className="header-meta">
          <div className="site-container">
            <span className="micro-label">{c.country}</span>
            <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
              <span className="meta-assistance">{c.assistance}</span>
              <Phone aria-hidden="true" />
              <span dir="ltr">{phone}</span>
            </a>
          </div>
        </div>
        <div className="site-container header-main">
          <Link
            href="/"
            aria-label={`AHMED RED CARS LOCATION AUTOMOBILE · MAROC — ${t.nav.home}`}
            onClick={() => setOpen(false)}
          >
            <Brand />
          </Link>
          <nav className="desktop-nav" aria-label={c.navigation}>
            {links.map((link) => (
              <Link
                href={link.href}
                key={link.href}
                aria-current={active(link.href) ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <LangSwitcher />
            <ButtonLink href="/vehicules" variant="outline" size="sm">
              {c.book}
              <ArrowUpRight className="directional" aria-hidden="true" />
            </ButtonLink>
            <button
              ref={toggle}
              type="button"
              className="mobile-toggle"
              aria-expanded={open}
              aria-controls="mobile-navigation"
              aria-label={open ? c.closeMenu : t.common.a11yMenu}
              onClick={() => setOpen(!open)}
            >
              {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </button>
          </div>
        </div>
        {open && (
          <div
            ref={panel}
            id="mobile-navigation"
            className="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label={c.navigation}
          >
            <div className="flex items-center justify-between">
              <span className="eyebrow">{c.navigation}</span>
              <button
                type="button"
                className="flex h-11 w-11 items-center justify-center"
                onClick={() => setOpen(false)}
                aria-label={c.closeMenu}
              >
                <X size={20} />
              </button>
            </div>
            <nav>
              {links.map((link) => (
                <Link
                  href={link.href}
                  key={link.href}
                  onClick={() => setOpen(false)}
                  aria-current={active(link.href) ? "page" : undefined}
                >
                  {link.label}
                  <ArrowUpRight className="directional" aria-hidden="true" />
                </Link>
              ))}
            </nav>
            <div className="mobile-nav-bottom">
              <LangSwitcher />
              <ButtonLink
                href="/vehicules"
                size="sm"
                onClick={() => setOpen(false)}
              >
                {c.book}
                <ArrowUpRight className="directional" aria-hidden="true" />
              </ButtonLink>
            </div>
          </div>
        )}
      </header>
    </>
  );
}

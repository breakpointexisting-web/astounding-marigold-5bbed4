"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useMemo } from "react";
import { Menu, X, Phone, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/site/i18n-provider";
import { LangSwitcher } from "@/components/site/lang-switcher";
import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/ui/brand-lockup";
import type { Agency } from "@/lib/types";

const PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";

/**
 * Navbar premium minimal — inspiration Porsche / Apple
 * - Hauteur maîtrisée : 64px mobile, 72px desktop
 * - Transparente sur hero/bandeaux sombres, ivoire translucide au scroll
 * - Typographie : Inter 13.5px medium, tracking -0.01em, pas de capitales
 * - Une seule action d'ancrage : Réserver (rouge)
 * - Seconde action discrète : téléphone (lien)
 * - FAQ ajoutée, ordre : Véhicules, Services, À propos, FAQ, Contact
 */
export function Navbar({ agency }: { agency?: Agency }) {
  const { t } = useI18n();
  const phone = agency?.phone || PHONE;
  const displayName = agency?.name || "AHMED-RED-CARS";
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const NAV_LINKS = useMemo(
    () => [
      { href: "/vehicules", label: t.nav.fleet },
      { href: "/services", label: t.nav.services },
      { href: "/a-propos", label: t.nav.about },
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: t.nav.contact },
    ],
    [t]
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const forceSolid =
    pathname.startsWith("/reservation/confirme") || pathname.startsWith("/signature");

  const solid = scrolled || open || forceSolid;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 pt-safe transition-all duration-300",
        solid
          ? "border-b border-border/60 bg-warm-white/85 shadow-[0_1px_0_rgba(26,24,21,0.04)] backdrop-blur-xl"
          : "border-b border-white/[0.08] bg-transparent"
      )}
    >
      {/* Filet rouge signature — une seule ligne, toujours présent en mode solide */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 h-0.5 bg-red transition-opacity duration-300",
          solid ? "opacity-100" : "opacity-80"
        )}
        aria-hidden="true"
      />

      <div className="mx-auto flex h-[var(--header-h)] max-w-[80rem] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <BrandLockup tone={solid ? "ink" : "ivory"} name={displayName} />

        {/* Navigation desktop — espacement généreux, typographie précise */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigation principale">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "relative rounded-full px-3.5 py-2 text-[13.5px] font-medium tracking-[-0.01em] transition-colors duration-200",
                solid
                  ? isActive(l.href)
                    ? "text-foreground"
                    : "text-foreground-soft hover:text-foreground"
                  : isActive(l.href)
                    ? "text-white"
                    : "text-white/70 hover:text-white"
              )}
              aria-current={isActive(l.href) ? "page" : undefined}
            >
              {l.label}
              <span
                className={cn(
                  "absolute inset-x-3.5 -bottom-px h-px origin-center bg-red transition-transform duration-300",
                  isActive(l.href) ? "scale-x-100" : "scale-x-0"
                )}
                aria-hidden="true"
              />
            </Link>
          ))}
        </nav>

        {/* Actions desktop */}
        <div className="hidden items-center gap-3 lg:flex">
          <LangSwitcher tone={solid ? "light" : "dark"} />
          <a
            href={`tel:${phone}`}
            dir="ltr"
            className={cn(
              "hidden items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] font-medium tabular-nums transition-all duration-200 xl:inline-flex",
              solid
                ? "border-border-strong bg-white text-foreground-soft hover:border-foreground/20 hover:text-foreground"
                : "border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/[0.10] hover:text-white"
            )}
          >
            <Phone className="h-3.5 w-3.5" strokeWidth={2} />
            {phone}
          </a>
          <Link href="/vehicules">
            <Button variant="primary" size="sm" className="gap-1.5 px-5">
              {t.nav.book}
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.2} />
            </Button>
          </Link>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          className={cn(
            "inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors lg:hidden",
            solid
              ? "text-foreground hover:bg-ink/[0.06]"
              : "text-white hover:bg-white/[0.08]"
          )}
          onClick={() => setOpen((v) => !v)}
          aria-label={t.common.a11yMenu}
          aria-expanded={open}
          aria-controls="arc-mobile-menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Menu mobile — premium, aéré, typographie éditoriale */}
      {open && (
        <div
          id="arc-mobile-menu"
          className="fade-up max-h-[calc(100dvh-var(--header-h))] overflow-y-auto overscroll-contain border-t border-border bg-warm-white lg:hidden"
        >
          <nav className="flex flex-col px-2 py-3" aria-label="Navigation mobile">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "flex min-h-[52px] items-center justify-between rounded-xl px-4 text-[15px] font-medium tracking-[-0.01em] transition-colors",
                  isActive(l.href)
                    ? "bg-ivory text-foreground"
                    : "text-foreground-soft hover:bg-ivory/60 hover:text-foreground"
                )}
                aria-current={isActive(l.href) ? "page" : undefined}
              >
                {l.label}
                {isActive(l.href) && (
                  <span className="h-1.5 w-1.5 rounded-full bg-red" aria-hidden="true" />
                )}
              </Link>
            ))}
          </nav>
          <div className="border-t border-border px-4 pb-safe pt-5">
            <Link href="/vehicules" className="block">
              <Button variant="primary" size="lg" className="w-full">
                {t.nav.book}
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-4">
              <LangSwitcher tone="light" />
              <a
                href={`tel:${phone}`}
                dir="ltr"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border-strong bg-white px-4 text-[13px] font-medium tabular-nums text-foreground-soft"
              >
                <Phone className="h-4 w-4" />
                {phone}
              </a>
            </div>
            <p className="mt-4 text-center text-[11px] leading-5 text-foreground-faint">
              {t.common.locationPremium} · {t.stats.tva} · {t.stats.support}
            </p>
          </div>
        </div>
      )}
    </header>
  );
}

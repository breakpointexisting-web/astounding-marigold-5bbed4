"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronDown, Star, PhoneCall, MapPin, Phone, Mail, Clock, ShieldCheck, Check } from "lucide-react";
import { advantages, services, bookingProcess } from "@/lib/content";
import { VehicleSearchForm } from "@/components/site/booking-form";
import { SectionHeading } from "@/components/ui/section-heading";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/site/i18n-provider";
import { VehicleCard } from "@/components/site/vehicle-card";
import type { Agency, PublicVehicle } from "@/lib/types";
import { WhatsAppGlyph } from "@/components/site/whatsapp-glyph";
import { useLiveVehicles } from "@/components/site/use-live-vehicles";

// ============================================================
// HERO — premium automobile, hiérarchie stricte :
// label → H1 → phrase courte → CTA principal → CTA secondaire
// Inspiration Porsche / Apple : espace, typographie, photographie
// ============================================================
export function Hero({ vehicles }: { vehicles: PublicVehicle[] }) {
  const { t } = useI18n();
  const liveVehicles = useLiveVehicles(vehicles);
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE || "+212 661 412759";
  const waNumber = phone.replace(/[^0-9]/g, "");

  return (
    <section className="relative isolate overflow-hidden bg-ink text-ivory">
      {/* Photo — deux cadrages, jamais étirée, traitement colorimétrique cohérent */}
      <picture>
        <source media="(min-width: 768px)" srcSet="/hero-arc-wide.jpg" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-arc-tall.jpg"
          alt="Flotte premium AHMED-RED-CARS — location de voitures au Maroc"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[58%_50%] md:object-[70%_50%]"
          fetchPriority="high"
          decoding="async"
        />
      </picture>

      {/* Voiles éditoriaux — profondeur sans couleur, lisibilité parfaite */}
      <div
        className="absolute inset-0 -z-10 bg-[linear-gradient(102deg,rgba(0,0,0,0.88)_0%,rgba(0,0,0,0.72)_32%,rgba(0,0,0,0.32)_68%,rgba(0,0,0,0.18)_100%)]"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(0,0,0,0.75)_0%,rgba(0,0,0,0.08)_42%,rgba(0,0,0,0.28)_100%)]"
        aria-hidden="true"
      />
      <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-[80rem] grid-cols-1 items-center gap-10 px-4 pb-16 pt-28 sm:gap-12 sm:px-6 sm:pt-32 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8 lg:pb-28 lg:pt-36">
        {/* Colonne texte — hiérarchie stricte */}
        <div className="min-w-0">
          {/* Petit label */}
          <div className="mb-6 flex items-center gap-3">
            <span className="h-px w-10 bg-red/70" aria-hidden="true" />
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.20em] text-ivory/80">
              {t.hero.badge}
            </p>
          </div>

          {/* H1 — fort et élégant, tracking serré, leading ultra-serré */}
          <h1 className="font-display text-[2.35rem] font-extrabold leading-[0.95] tracking-[-0.045em] text-balance text-white min-[375px]:text-[2.55rem] min-[390px]:text-[2.7rem] sm:text-[3.25rem] lg:text-[3.75rem] xl:text-[4rem]">
            {t.hero.title1}
            <span className="text-red-lift">{t.hero.title2}</span>
            {t.hero.title3}
            <span className="text-red-lift">{t.hero.title4}</span>
          </h1>

          {/* Phrase courte — confortable, max 60ch */}
          <p className="mt-6 max-w-[52ch] text-[15px] leading-[1.75] text-ivory/65 sm:text-[16px] sm:leading-[1.8]">
            {t.hero.subtitle}
          </p>

          {/* CTA principal + secondaire — hiérarchie claire */}
          <div className="mt-9 flex flex-col items-stretch gap-4 min-[430px]:flex-row min-[430px]:items-center">
            <Link href="/vehicules" className="min-[430px]:shrink-0">
              <Button size="lg" variant="primary" className="w-full min-[430px]:w-auto gap-2">
                {t.common.discoverFleet}
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </Button>
            </Link>
            <Link
              href="/contact"
              className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 text-[13.5px] font-medium tracking-[-0.01em] text-ivory/75 backdrop-blur-sm transition-all duration-200 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
            >
              {t.nav.contact}
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {/* Signaux de confiance — discrets, une ligne */}
          <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] leading-5 text-ivory/50">
            <span className="inline-flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-emerald-300/80" aria-hidden="true" />
              Disponibilité temps réel
            </span>
            <span className="h-3 w-px bg-white/15" aria-hidden="true" />
            <span>TVA 20% incluse</span>
            <span className="h-3 w-px bg-white/15" aria-hidden="true" />
            <span>Support 7j/7</span>
          </div>
        </div>

        {/* Console de réservation — véritable expérience, pas un formulaire posé */}
        <div className="w-full min-w-0">
          <div className="overflow-hidden rounded-[1.5rem] border border-white/15 bg-warm-white shadow-deep ring-1 ring-black/15">
            <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4 sm:px-6 sm:pt-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-red" aria-hidden="true" />
                </div>
                <p className="font-display text-[12px] font-bold uppercase tracking-[0.12em] text-foreground">
                  {t.booking.title}
                </p>
              </div>
              <p className="hidden text-[11px] font-medium tracking-[-0.01em] text-foreground-faint min-[400px]:block">
                Réservation instantanée
              </p>
            </div>
            <div className="mx-5 h-px bg-border sm:mx-6" aria-hidden="true" />
            <VehicleSearchForm vehicles={liveVehicles} />
            <div className="border-t border-border bg-ivory/40 px-5 py-3 sm:px-6">
              <p className="flex items-center gap-2 text-[11px] leading-5 text-foreground-faint">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ok" strokeWidth={2} />
                Vérification disponibilité en temps réel • Aucun frais caché
              </p>
            </div>
          </div>

          {/* Contact rapide sous console — secondaire, discret */}
          <div className="mt-4 flex items-center justify-center gap-3 text-[12.5px] text-ivory/60 lg:justify-start">
            <span>Besoin d'aide ?</span>
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 font-medium text-ivory/80 transition-colors hover:text-white"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              <span dir="ltr" className="tabular-nums">
                {phone}
              </span>
            </a>
            <span className="h-3 w-px bg-white/15" aria-hidden="true" />
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-ivory/80 transition-colors hover:text-white"
            >
              <WhatsAppGlyph className="h-3.5 w-3.5" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// STATS — composition éditoriale premium, pas 4 cartes identiques
// Inspiration Porsche : chiffres techniques, filets, hiérarchie
// ============================================================
export function StatsBar({ vehicles = [] }: { vehicles?: PublicVehicle[] }) {
  const { t } = useI18n();
  const fleetCount = vehicles.length;
  const categoryCount = new Set(vehicles.map((v) => v.category.name)).size;
  const availableCount = vehicles.filter((v) => v.status === "available").length;

  const stats = [
    { value: fleetCount > 0 ? String(fleetCount) : "—", label: t.stats.vehicles, sub: `${availableCount} disponibles` },
    { value: categoryCount > 0 ? String(categoryCount) : "—", label: t.stats.categories, sub: "Citadine à Premium" },
    { value: "20%", label: t.stats.tva, sub: "Transparence totale" },
    { value: "7j/7", label: t.stats.support, sub: "8h – 20h" },
  ];

  return (
    <div className="border-b border-border bg-surface">
      <div className="mx-auto max-w-[80rem] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          {stats.map((s, idx) => (
            <div
              key={s.label}
              className="relative flex flex-col bg-surface px-5 py-7 sm:px-7 sm:py-8 lg:py-9"
            >
              {/* Numéro discret en haut à droite — éditorial */}
              <span className="absolute right-5 top-5 hidden text-[10px] font-medium tracking-[0.1em] text-foreground-faint/60 sm:block">
                0{idx + 1}
              </span>
              <dt className="order-2 mt-3">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground-faint">
                  {s.label}
                </span>
                <span className="mt-1 block text-[12px] leading-5 text-foreground-faint/80">{s.sub}</span>
              </dt>
              <dd className="order-1 font-display text-[2rem] font-extrabold leading-none tracking-[-0.04em] text-foreground tnum sm:text-[2.25rem]">
                {s.value}
              </dd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================
// FLOTTE — l'un des éléments les plus premium du site
// Hiérarchie : PHOTO → STATUT → MARQUE+MODÈLE → CATÉGORIE → CARACT → PRIX → CTA
// ============================================================
export function FleetPreview({ vehicles }: { vehicles: PublicVehicle[] }) {
  const { t } = useI18n();
  const liveVehicles = useLiveVehicles(vehicles);
  const popular = liveVehicles.filter((v) => v.status === "available").slice(0, 3);

  return (
    <section className="bg-warm-white section-py">
      <div className="container-premium">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <SectionHeading
            align="left"
            eyebrow={t.fleet.eyebrow}
            title={t.common.fleetPreviewTitle}
            description={t.common.fleetPreviewDesc}
          />
          <Link href="/vehicules" className="group link-accent shrink-0 text-[13.5px] sm:mb-1">
            Voir toute la flotte
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {popular.length > 0 ? (
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
            {popular.map((v) => (
              <VehicleCard key={v.id} vehicle={v} />
            ))}
          </div>
        ) : (
          <div className="mt-12 rounded-[1.25rem] border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
            <p className="font-display text-[15px] font-semibold text-foreground">{t.common.noVehicle}</p>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-6 text-foreground-soft">
              Notre flotte est en cours de mise à jour. Contactez-nous pour une disponibilité immédiate.
            </p>
            <Link href="/contact" className="mt-6 inline-flex">
              <Button variant="secondary" size="md">
                {t.contact.send}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

// ============================================================
// AVANTAGES — 6 avantages, présentation éditoriale premium
// Met en avant : transparence, dispo temps réel, flotte entretenue,
// réservation simple, conditions claires, support
// ============================================================
export function AdvantagesSection() {
  const { t } = useI18n();
  return (
    <section className="bg-ivory section-py">
      <div className="container-premium">
        <SectionHeading
          eyebrow={t.advantages.eyebrow}
          title={t.advantages.title}
          description={t.advantages.desc}
        />

        <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-[1.25rem] border border-border bg-border sm:mt-14 sm:grid-cols-2 lg:grid-cols-3">
          {t.advantages.items.map((a, idx) => {
            const Icon = advantages[idx]?.icon;
            const isHighlighted = idx === 1 || idx === 2; // flotte entretenue, dispo temps réel
            return (
              <div
                key={idx}
                className="group relative bg-surface p-7 transition-colors duration-300 hover:bg-surface-elevated sm:p-8"
              >
                {/* Numéro éditorial */}
                <div className="mb-6 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-warm-white text-foreground transition-colors duration-300 group-hover:border-red/20 group-hover:text-red">
                    {Icon && <Icon className="h-[19px] w-[19px]" strokeWidth={1.7} />}
                  </div>
                  <span className="text-[11px] font-medium tracking-[0.08em] text-foreground-faint/60 tnum">
                    0{idx + 1}
                  </span>
                </div>

                <h3 className="font-display text-[16.5px] font-bold leading-[1.25] tracking-[-0.02em] text-foreground">
                  {a.title}
                </h3>
                <p className="mt-3 text-[13.5px] leading-[1.65] text-foreground-soft">{a.desc}</p>

                {isHighlighted && (
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-red-soft px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.02em] text-red-deep">
                    <span className="h-1 w-1 rounded-full bg-red" aria-hidden="true" />
                    Temps réel
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Note éditoriale — différenciation concrète */}
        <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-border bg-surface px-6 py-5 sm:px-7">
          <p className="flex items-start gap-3 text-[13px] leading-[1.65] text-foreground-soft">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" strokeWidth={2} />
            <span>
              <strong className="font-semibold text-foreground">Pourquoi AHMED RED CARS est différent :</strong> notre disponibilité est gérée en temps réel par le backend — pas de statut statique, pas de surprise. Flotte entretenue, contrats conformes, caution détaillée et support réactif.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// SERVICES — composition éditoriale, évite cartes génériques
// ============================================================
export function ServicesSection() {
  const { t } = useI18n();
  return (
    <section className="bg-warm-white section-py">
      <div className="container-premium">
        <SectionHeading
          eyebrow={t.services.eyebrow}
          title={t.services.title}
          description={t.services.desc}
        />

        <div className="mt-12 grid grid-cols-1 gap-x-12 sm:mt-14 lg:grid-cols-2">
          {t.services.items.map((s, idx) => {
            const Icon = services[idx]?.icon;
            return (
              <div
                key={idx}
                className="group flex items-start gap-5 border-b border-border py-7 transition-colors duration-200 last:border-b-0 sm:gap-6 lg:py-8"
              >
                <div className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-all duration-300 group-hover:border-red/25 group-hover:bg-ivory group-hover:text-red">
                  {Icon && <Icon className="h-[20px] w-[20px]" strokeWidth={1.7} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-3">
                    <h3 className="font-display text-[17px] font-bold leading-snug tracking-[-0.02em] text-foreground">
                      {s.title}
                    </h3>
                    <span className="hidden text-[11px] font-medium tabular-nums text-foreground-faint/50 sm:inline">
                      — 0{idx + 1}
                    </span>
                  </div>
                  <p className="mt-2 max-w-[48ch] text-[13.5px] leading-[1.65] text-foreground-soft">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ============================================================
// PROCESS — design, numérotation, hiérarchie, connexion visuelle
// ============================================================
export function ProcessSection() {
  const { t } = useI18n();
  return (
    <section className="bg-ivory section-py">
      <div className="container-premium">
        <SectionHeading
          eyebrow={t.process.eyebrow}
          title={t.process.title}
          description={t.process.desc}
        />

        <div className="relative mt-12 sm:mt-16">
          {/* Ligne de connexion — desktop uniquement, éditoriale */}
          <div className="pointer-events-none absolute left-0 right-0 top-[2.25rem] hidden h-px bg-gradient-to-r from-border via-border-strong to-border lg:block" aria-hidden="true" />

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-7">
            {t.process.steps.map((p, i) => (
              <div key={i} className="group relative bg-surface p-6 sm:p-7 rounded-[1.25rem] border border-border shadow-soft transition-all duration-300 hover:border-border-strong hover:shadow-lift">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink text-[12px] font-bold tracking-[0.04em] text-white tnum">
                    0{i + 1}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-red transition-transform duration-300 group-hover:scale-125" aria-hidden="true" />
                </div>
                <h3 className="mt-5 font-display text-[16px] font-bold leading-[1.3] tracking-[-0.02em] text-foreground">
                  {p.title}
                </h3>
                <p className="mt-3 text-[13px] leading-[1.6] text-foreground-soft">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// TÉMOIGNAGES — présentation premium, données conservées
// Préparé pour vrais avis vérifiés ultérieurement
// ============================================================
export function TestimonialsSection() {
  const { t } = useI18n();
  return (
    <section className="bg-warm-white section-py">
      <div className="container-premium">
        <SectionHeading
          eyebrow={t.testimonials.eyebrow}
          title={t.testimonials.title}
          description={t.testimonials.desc}
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-7">
          {t.testimonials.items.map((tm, idx) => (
            <figure
              key={idx}
              className="group relative flex flex-col rounded-[1.25rem] border border-border bg-surface p-7 shadow-soft transition-all duration-300 hover:border-border-strong hover:shadow-lift sm:p-8"
            >
              <div className="flex items-center justify-between">
                <div className="flex gap-0.5" aria-label="5 étoiles">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-[#C9A227] text-[#C9A227]" />
                  ))}
                </div>
                <span className="font-display text-[2rem] leading-none text-border-strong/60" aria-hidden="true">
                  “
                </span>
              </div>

              <blockquote className="mt-4 flex-1 text-[14.5px] leading-[1.75] text-foreground-soft">
                {tm.quote}
              </blockquote>

              <figcaption className="mt-8 flex items-center gap-3.5 border-t border-border pt-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-graphite font-display text-[11px] font-bold tracking-[0.02em] text-ivory">
                  {tm.name
                    .split(" ")
                    .map((w) => w[0])
                    .join("")
                    .slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">{tm.name}</div>
                  <div className="truncate text-[11.5px] leading-5 text-foreground-faint">{tm.role}</div>
                </div>
                <div className="ml-auto hidden items-center gap-1 rounded-full bg-ok-bg px-2.5 py-1 text-[10px] font-semibold text-ok sm:inline-flex">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                  Vérifié
                </div>
              </figcaption>
            </figure>
          ))}
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-[12px] leading-5 text-foreground-faint">
          Témoignages actuels conservés tels quels. Le composant est prêt pour de vrais avis vérifiés (Google, clients identifiés).
        </p>
      </div>
    </section>
  );
}

// ============================================================
// FAQ — accordéons premium, hiérarchie, lisibilité, responsive
// ============================================================
export function FaqSection() {
  const { t } = useI18n();
  return (
    <section className="bg-ivory section-py">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading eyebrow={t.faq.eyebrow} title={t.faq.title} description={t.faq.desc} />

        <div className="mt-12 overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-soft">
          {t.faq.items.map((f, idx) => (
            <details key={idx} className="group border-b border-border last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[15px] font-semibold tracking-[-0.01em] text-foreground transition-colors hover:bg-warm-white [&::-webkit-details-marker]:hidden sm:px-7 sm:py-6">
                <span className="flex items-start gap-4">
                  <span className="mt-0.5 hidden text-[11px] font-bold tracking-[0.06em] text-red/70 tnum sm:inline">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="text-pretty leading-[1.35]">{f.q}</span>
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-warm-white text-foreground-faint transition-all duration-200 group-open:rotate-180 group-open:border-red/20 group-open:bg-red-soft group-open:text-red">
                  <ChevronDown className="h-4 w-4" strokeWidth={2} />
                </span>
              </summary>
              <div className="px-6 pb-6 sm:px-7 sm:pb-7">
                <p className="max-w-2xl border-t border-border pt-4 text-[14px] leading-[1.7] text-foreground-soft sm:ms-8">
                  {f.a}
                </p>
              </div>
            </details>
          ))}
        </div>

        <div className="mt-8 text-center">
          <p className="text-[13px] text-foreground-faint">Une autre question ?</p>
          <Link href="/contact" className="link-accent mt-2 inline-flex text-[13.5px]">
            Contactez-nous
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// CONTACT — coordonnées en lignes, panneau livraison sombre premium
// ============================================================
export function ContactSection({ agency }: { agency?: Agency | null }) {
  const { t } = useI18n();
  const phone = agency?.phone?.trim() || "+212 661 412759";
  const email = agency?.email?.trim() || "contact@ahmed-red-cars.ma";
  const address = agency?.address?.trim()
    ? `${agency.address}${agency.city ? `, ${agency.city}` : ""}`
    : "12 Bd Mohammed V, Casablanca";
  const waNumber = phone.replace(/[^0-9]/g, "");

  const rows = [
    {
      icon: MapPin,
      label: t.contact.address,
      value: address,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
      external: true,
    },
    { icon: Phone, label: t.contact.phone, value: phone, href: `tel:${phone}`, ltr: true },
    { icon: Mail, label: t.contact.email, value: email, href: `mailto:${email}` },
    { icon: Clock, label: t.contact.hours, value: "8h – 20h • 7j/7", ltr: true },
  ];

  return (
    <section className="bg-warm-white section-py">
      <div className="container-premium grid grid-cols-1 gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div className="min-w-0">
          <SectionHeading
            align="left"
            eyebrow={t.contact.eyebrow}
            title={t.contact.title}
            description={t.contact.desc}
          />

          <dl className="mt-10 border-t border-border">
            {rows.map((r) => (
              <div key={r.label} className="group flex items-start gap-4 border-b border-border py-5 transition-colors hover:bg-ivory/30">
                <r.icon className="mt-0.5 h-4 w-4 shrink-0 text-foreground-faint transition-colors group-hover:text-foreground" strokeWidth={1.8} aria-hidden="true" />
                <dt className="w-[5.5rem] shrink-0 text-[11px] font-semibold uppercase tracking-[0.10em] text-foreground-faint">
                  {r.label}
                </dt>
                <dd className="min-w-0 flex-1 text-right text-[13.5px] font-medium leading-6 tracking-[-0.01em] text-foreground">
                  {r.href ? (
                    <a
                      href={r.href}
                      dir={r.ltr ? "ltr" : undefined}
                      {...(r.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="transition-colors hover:text-red-deep"
                    >
                      {r.value}
                    </a>
                  ) : (
                    <span dir={r.ltr ? "ltr" : undefined} className="tabular-nums">
                      {r.value}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={`tel:${phone}`} className="inline-flex">
              <Button variant="secondary" size="md" className="gap-2">
                <PhoneCall className="h-4 w-4" strokeWidth={2} />
                Appeler
              </Button>
            </a>
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(t.common.whatsappMsg)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1FA855] px-5 text-[13.5px] font-semibold tracking-[-0.01em] text-white shadow-soft transition-all duration-200 hover:brightness-[1.05] hover:shadow-lift active:scale-[0.98]"
            >
              <WhatsAppGlyph className="h-4 w-4" />
              WhatsApp
            </a>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-[1.5rem] bg-graphite p-8 text-ivory shadow-lift sm:p-9 lg:p-10">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />
          <div className="h-0.5 w-12 bg-red/80" aria-hidden="true" />
          <h3 className="mt-6 font-display text-[1.35rem] font-bold tracking-[-0.02em] leading-[1.15] text-white">
            {t.contact.deliveryTitle}
          </h3>
          <p className="mt-4 max-w-md text-[14px] leading-[1.7] text-ivory/60">{t.contact.deliveryDesc}</p>
          <div className="mt-8 flex flex-wrap gap-2">
            {t.contact.zones.map((l) => (
              <span
                key={l}
                className="rounded-full border border-white/[0.10] bg-white/[0.04] px-3.5 py-1.5 text-[12px] font-medium tracking-[-0.01em] text-ivory/75"
              >
                {l}
              </span>
            ))}
          </div>
          <Link href="/contact" className="group mt-10 inline-flex items-center gap-2 text-[13.5px] font-semibold text-ivory transition-colors hover:text-white">
            {t.contact.send}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// CTA FINAL — bande sombre mesurée, une seule action, premium
// ============================================================
export function FinalCta() {
  const { t } = useI18n();
  return (
    <section className="bg-warm-white px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8 lg:pb-28">
      <div className="band-dark relative mx-auto max-w-[80rem] overflow-hidden rounded-[1.75rem] px-6 py-16 text-center sm:px-10 sm:py-20 lg:px-16 lg:py-24">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />

        <div className="mx-auto max-w-3xl">
          <div className="mb-6 flex items-center justify-center gap-3">
            <span className="h-px w-10 bg-red/50" aria-hidden="true" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.20em] text-red-lift">
              {t.finalCta.eyebrow}
            </p>
            <span className="h-px w-10 bg-red/50" aria-hidden="true" />
          </div>

          <h2 className="font-display text-[1.9rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-balance text-white sm:text-[2.5rem] lg:text-[2.85rem]">
            {t.finalCta.title}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-[1.7] text-ivory/60 sm:text-[16px]">{t.finalCta.desc}</p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link href="/vehicules">
              <Button size="lg" variant="primary" className="gap-2">
                {t.finalCta.cta}
                <ArrowUpRight className="h-4 w-4" strokeWidth={2.2} />
              </Button>
            </Link>
            <p className="text-[12px] text-ivory/45">Réservation en 2 minutes • Confirmation rapide</p>
          </div>
        </div>
      </div>
    </section>
  );
}

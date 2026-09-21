"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleHelp,
  Headphones,
  MapPin,
  MoveUpRight,
  Plus,
  ShieldCheck,
  Star,
  Wallet,
} from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import { SectionHeading } from "@/components/ui/section-heading";
import { ButtonLink } from "@/components/ui/button";
import { RentalSearch } from "./rental-search";
import { VehicleCard } from "./vehicle-card";
import type { PublicVehicle } from "@/lib/types";

export function Hero() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  const icons = [Wallet, ShieldCheck, Headphones];
  return (
    <section className="home-hero" aria-labelledby="hero-title">
      <div className="site-container">
        <div className="hero-spread">
          <div className="hero-copy">
            <p className="eyebrow">{c.heroEyebrow}</p>
            <h1 id="hero-title">
              {c.heroTitle}
              <br />
              <em>{c.heroEmphasis}</em>
            </h1>
            <p className="hero-description">{c.heroDescription}</p>
            <Link href="/vehicules" className="text-link">
              {c.heroLink}
              <ArrowUpRight className="directional" aria-hidden="true" />
            </Link>
            <p className="hero-bottom-note">
              <ShieldCheck aria-hidden="true" />
              {c.heroNote}
            </p>
          </div>
          <figure className="hero-visual">
            <img
              src="/images/morocco-road.webp"
              alt={c.heroAlt}
              width={1536}
              height={1024}
              fetchPriority="high"
              loading="eager"
            />
            <span className="image-ticket">{c.imageTicket}</span>
            <figcaption className="hero-caption">
              <div>
                <p>{c.imageCaption}</p>
                <span className="micro-label">{c.imageSmall}</span>
              </div>
              <MoveUpRight aria-hidden="true" className="directional" />
            </figcaption>
          </figure>
        </div>
        <RentalSearch />
        <div className="hero-reassurance">
          {c.reassurance.map((text, index) => {
            const Icon = icons[index];
            return (
              <span key={text}>
                <Icon aria-hidden="true" />
                {text}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function FleetPreview({ vehicles }: { vehicles: PublicVehicle[] }) {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  const [category, setCategory] = useState("all");
  const bookable = vehicles.filter((v) =>
    ["available", "reserved"].includes(v.status),
  );
  const preferred = ["Logan", "Clio 5", "Tucson"]
    .map((model) => bookable.find((v) => v.model === model))
    .filter((v): v is PublicVehicle => !!v);
  const selection = [
    ...preferred,
    ...bookable.filter((v) => !preferred.some((p) => p.id === v.id)),
  ];
  const matches =
    category === "all"
      ? selection
      : bookable.filter((v) =>
          category === "city"
            ? ["Citadine", "Économique"].includes(v.category.name)
            : category === "suv"
              ? v.category.name === "SUV"
              : ["Berline", "Premium"].includes(v.category.name),
        );
  const tabs = [
    { id: "all", label: c.all },
    { id: "city", label: c.city },
    { id: "suv", label: c.suv },
    { id: "premium", label: c.premium },
  ];
  return (
    <section className="section" id="notre-flotte">
      <div className="site-container">
        <div className="section-topline">
          <SectionHeading
            eyebrow={c.fleetEyebrow}
            title={c.fleetTitle}
            description={c.fleetDesc}
          />
          <Link href="/vehicules" className="text-link shrink-0">
            {c.allVehicles}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </Link>
        </div>
        <div className="fleet-tabs" role="group" aria-label={c.fleetNav}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="fleet-tab"
              aria-pressed={tab.id === category}
              onClick={() => setCategory(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {Math.min(matches.length, 3)} {c.resultPlural}
        </div>
        {matches.length ? (
          <div className="vehicle-grid">
            {matches.slice(0, 3).map((v) => (
              <VehicleCard key={v.id} vehicle={v} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <p>{c.noSelection}</p>
            <ButtonLink href="/vehicules" variant="outline">
              {c.allVehicles}
            </ButtonLink>
          </div>
        )}
        <p className="fleet-footnote">
          <CircleHelp aria-hidden="true" />
          {c.fleetFootnote}
        </p>
      </div>
    </section>
  );
}

export function AdvantagesSection() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  const icons = [MapPin, ShieldCheck, Headphones];
  return (
    <section className="section section-ivory">
      <div className="site-container brand-story">
        <figure className="story-photo">
          <img
            src="/images/morocco-architecture.webp"
            alt={c.storyAlt}
            width={1024}
            height={1280}
            loading="lazy"
          />
          <figcaption>
            <span>{c.storyCaption}</span>
            <span className="micro-label">Maroc · ARC</span>
          </figcaption>
        </figure>
        <div className="story-copy">
          <SectionHeading eyebrow={c.storyEyebrow} title={c.storyTitle} />
          <p>{c.storyDesc}</p>
          <div className="service-ledger">
            {c.servicePoints.map((point, index) => {
              const Icon = icons[index];
              return (
                <div className="service-ledger-item" key={point.title}>
                  <span>0{index + 1}</span>
                  <div>
                    <h3>{point.title}</h3>
                    <p>{point.desc}</p>
                  </div>
                  <Icon aria-hidden="true" />
                </div>
              );
            })}
          </div>
          <Link href="/a-propos" className="text-link">
            {c.storyLink}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function ProcessSection() {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="section process-section">
      <div className="site-container">
        <div className="section-topline">
          <SectionHeading
            eyebrow={c.processEyebrow}
            title={c.processTitle}
            tone="light"
          />
          <p>{c.processDesc}</p>
        </div>
        <ol className="process-track">
          {t.process.steps.map((step, i) => (
            <li key={step.title} className="process-step">
              <span className="step-number">0{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function TestimonialsSection() {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const [index, setIndex] = useState(0);
  const reviews = t.testimonials.items;
  const review = reviews[index % reviews.length];
  return (
    <section className="section">
      <div className="site-container testimonial-spread">
        <div className="testimonial-intro">
          <p className="eyebrow">{c.testimonialEyebrow}</p>
          <h2 className="whitespace-pre-line">{c.testimonialTitle}</h2>
          <p className="testimonial-disclaimer">{c.testimonialsNote}</p>
          <div className="testimonial-controls">
            <button
              type="button"
              onClick={() =>
                setIndex((i) => (i - 1 + reviews.length) % reviews.length)
              }
              aria-label={c.previous}
            >
              <ArrowLeft className="directional" aria-hidden="true" />
            </button>
            <span>
              0{index + 1} / 0{reviews.length}
            </span>
            <button
              type="button"
              onClick={() => setIndex((i) => (i + 1) % reviews.length)}
              aria-label={c.next}
            >
              <ArrowRight className="directional" aria-hidden="true" />
            </button>
          </div>
        </div>
        <figure
          className="testimonial-quote"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="testimonial-stars" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Star key={i} />
            ))}
          </div>
          <blockquote>« {review.quote} »</blockquote>
          <figcaption className="testimonial-person">
            <div className="testimonial-initials" aria-hidden="true">
              {review.name
                .split(" ")
                .slice(0, 2)
                .map((s) => s[0])
                .join("")}
            </div>
            <div>
              <strong>{review.name}</strong>
              <span>{review.role}</span>
            </div>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export function FaqList({ limit }: { limit?: number }) {
  const { t } = useI18n();
  return (
    <div>
      {t.faq.items.slice(0, limit).map((item, index) => (
        <details key={index} className="faq-item" name="questions">
          <summary>
            <span className="faq-number">0{index + 1}</span>
            <span>{item.q}</span>
            <Plus aria-hidden="true" />
          </summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  );
}
export function FaqSection() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="section section-ivory">
      <div className="site-container faq-spread">
        <div className="faq-intro">
          <p className="eyebrow">{c.faqEyebrow}</p>
          <h2 className="whitespace-pre-line">{c.faqTitle}</h2>
          <p>{c.faqDesc}</p>
          <Link href="/faq" className="text-link">
            {c.allQuestions}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </Link>
        </div>
        <FaqList limit={4} />
      </div>
    </section>
  );
}
export function FinalCta() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="final-cta">
      <div className="site-container final-cta-inner">
        <div>
          <p className="eyebrow">{c.finalEyebrow}</p>
          <h2>{c.finalTitle}</h2>
        </div>
        <div className="final-cta-actions">
          <ButtonLink href="/vehicules">
            {c.finalBook}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </ButtonLink>
          <ButtonLink href="/contact" variant="outline">
            {c.finalContact}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

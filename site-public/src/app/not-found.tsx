"use client";

import { ArrowUpRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useI18n } from "@/components/site/i18n-provider";
import { brandCopy } from "@/lib/brand-copy";

export default function NotFound() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="section section-ivory">
      <div className="site-container py-12">
        <p className="eyebrow">
          404 / {locale === "fr" ? "Hors itinéraire" : "خارج المسار"}
        </p>
        <h1 className="mt-7 max-w-3xl">{c.notFoundTitle}</h1>
        <p className="mt-6 max-w-lg text-muted-foreground">{c.notFoundDesc}</p>
        <ButtonLink href="/" className="mt-9">
          {c.home}
          <ArrowUpRight className="directional" aria-hidden="true" />
        </ButtonLink>
      </div>
    </section>
  );
}

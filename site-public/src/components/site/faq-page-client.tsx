"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ClientPageHeader } from "./client-page-header";
import { FaqList, FinalCta } from "./sections";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";

export function FaqPageClient() {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <>
      <ClientPageHeader page="faq" />
      <section className="section">
        <div className="site-container faq-spread">
          <div className="faq-intro">
            <p className="eyebrow">{c.faqEyebrow}</p>
            <h2 className="whitespace-pre-line">{c.faqTitle}</h2>
            <p>{c.faqDesc}</p>
            <Link className="text-link" href="/contact">
              {c.faqContact}
              <ArrowUpRight className="directional" aria-hidden="true" />
            </Link>
          </div>
          <FaqList />
        </div>
      </section>
      <FinalCta />
    </>
  );
}

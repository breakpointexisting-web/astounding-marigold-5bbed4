"use client";

import Link from "next/link";
import { ChevronDown, ArrowRight } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { PageHeader } from "@/components/site/page-header";

export function FaqPageClient() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t.faqPage.eyebrow} title={t.faqPage.title} description={t.faqPage.desc} />
      <section className="bg-warm-white section-py">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-soft">
            {t.faq.items.map((f, idx) => (
              <details key={idx} className="group border-b border-border last:border-b-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-5 text-[15.5px] font-semibold tracking-[-0.01em] leading-[1.35] text-foreground transition-colors hover:bg-warm-white [&::-webkit-details-marker]:hidden sm:px-7 sm:py-6">
                  <span className="flex items-start gap-4">
                    <span className="mt-0.5 hidden text-[11px] font-bold tracking-[0.06em] text-red/70 tnum sm:inline">{String(idx + 1).padStart(2, "0")}</span>
                    <span className="text-pretty">{f.q}</span>
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-warm-white text-foreground-faint transition-all duration-200 group-open:rotate-180 group-open:border-red/20 group-open:bg-red-soft group-open:text-red">
                    <ChevronDown className="h-4 w-4" strokeWidth={2} />
                  </span>
                </summary>
                <div className="px-6 pb-6 sm:px-7 sm:pb-7">
                  <p className="max-w-2xl border-t border-border pt-4 text-[14px] leading-[1.7] text-foreground-soft sm:ms-8">{f.a}</p>
                </div>
              </details>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-border bg-ivory/50 p-6 text-center sm:p-7">
            <p className="font-display text-[15px] font-bold tracking-[-0.01em] text-foreground">Une autre question ?</p>
            <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-foreground-soft">Notre équipe vous répond rapidement — disponibilité temps réel, tarifs transparents, conditions claires.</p>
            <Link href="/contact" className="mt-5 inline-flex items-center gap-2 text-[13.5px] font-semibold tracking-[-0.01em] text-red hover:text-red-deep">
              {t.contact.send}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

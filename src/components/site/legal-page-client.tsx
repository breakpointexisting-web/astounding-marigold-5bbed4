"use client";

import { useI18n } from "@/components/site/i18n-provider";
import { PageHeader } from "@/components/site/page-header";

function LegalDoc({ items, updated }: { items: { title: string; body: string }[]; updated: string }) {
  return (
    <section className="bg-warm-white section-py">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <article className="overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-soft">
          {items.map((s, idx) => (
            <div key={idx} className="group border-b border-border last:border-b-0 px-6 py-7 transition-colors hover:bg-warm-white/60 sm:px-8 sm:py-8">
              <div className="flex items-baseline gap-4">
                <span className="font-display text-[11px] font-bold tracking-[0.08em] text-red/70 tnum">{String(idx + 1).padStart(2, "0")}</span>
                <h2 className="font-display text-[16px] font-bold tracking-[-0.015em] leading-[1.3] text-foreground">{s.title}</h2>
              </div>
              <p className="mt-4 max-w-2xl text-[14px] leading-[1.75] text-foreground-soft text-pretty sm:ms-8">{s.body}</p>
            </div>
          ))}
        </article>
        <p className="mt-8 text-center text-[11.5px] tracking-[-0.01em] text-foreground-faint">{updated}</p>
      </div>
    </section>
  );
}

export function ConditionsClient() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t.conditions.eyebrow} title={t.conditions.title} description={t.conditions.desc} />
      <LegalDoc items={t.conditions.sections} updated={t.conditions.updated} />
    </>
  );
}

export function PrivacyClient() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t.privacy.eyebrow} title={t.privacy.title} description={t.privacy.desc} />
      <LegalDoc items={t.privacy.sections} updated={t.privacy.updated} />
    </>
  );
}

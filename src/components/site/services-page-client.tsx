"use client";

import { useI18n } from "@/components/site/i18n-provider";
import { PageHeader } from "@/components/site/page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { services, bookingProcess } from "@/lib/content";

export function ServicesPageClient() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t.servicesPage.eyebrow} title={t.servicesPage.title} description={t.servicesPage.desc} />

      <section className="bg-warm-white section-py">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <ul className="border-t border-border">
            {t.services.items.map((s, idx) => {
              const Icon = services[idx]?.icon;
              return (
                <li
                  key={idx}
                  className="group grid grid-cols-[auto_1fr] items-start gap-x-5 gap-y-2 border-b border-border py-7 transition-colors duration-200 hover:bg-ivory/30 sm:grid-cols-[auto_1fr_auto] sm:gap-x-6 sm:px-4 lg:py-8"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-all duration-300 group-hover:border-red/20 group-hover:bg-ivory group-hover:text-red">
                    {Icon && <Icon className="h-[20px] w-[20px]" strokeWidth={1.7} />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-[17.5px] font-bold leading-[1.25] tracking-[-0.02em] text-foreground">{s.title}</h3>
                    <p className="mt-2 max-w-xl text-[13.5px] leading-[1.65] text-foreground-soft">{s.desc}</p>
                  </div>
                  <span className="hidden pt-1 text-[11px] font-semibold tracking-[0.08em] text-foreground-faint/60 sm:block tnum">
                    {String(idx + 1).padStart(2, "0")} / 06
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="band-dark section-py text-ivory">
        <div className="container-premium">
          <SectionHeading eyebrow={t.servicesPage.processEyebrow} title={t.servicesPage.processTitle} tone="dark" />
          <div className="mt-12 grid grid-cols-1 gap-6 sm:mt-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-7">
            {t.process.steps.map((p, idx) => (
              <div key={idx} className="rounded-[1.25rem] border border-white/10 bg-graphite/80 p-7 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[12px] font-bold tracking-[0.08em] text-red-lift tnum">0{idx + 1}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-white/20" aria-hidden="true" />
                </div>
                <h3 className="mt-5 font-display text-[16px] font-bold leading-[1.3] tracking-[-0.015em] text-white">{p.title}</h3>
                <p className="mt-3 text-[13px] leading-[1.6] text-ivory/60">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

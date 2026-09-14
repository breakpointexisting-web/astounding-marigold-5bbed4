"use client";

import { Target, Eye, Award, ShieldCheck, Users, Car } from "lucide-react";
import { useI18n } from "@/components/site/i18n-provider";
import { PageHeader } from "@/components/site/page-header";
import { SectionHeading } from "@/components/ui/section-heading";

const valueIcons = [Target, Eye, Award];
const stepIcons = [Users, Car, ShieldCheck];

export function AboutClient() {
  const { t } = useI18n();
  return (
    <>
      <PageHeader eyebrow={t.about.eyebrow} title={t.about.title} description={t.about.desc} />

      <section className="bg-warm-white section-py">
        <div className="container-premium">
          <SectionHeading
            eyebrow={t.about.sectionEyebrow}
            title={t.about.sectionTitle}
            description={t.about.sectionDesc}
          />
          <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-[1.25rem] border border-border bg-border md:grid-cols-3">
            {t.about.values.map((v, idx) => {
              const Icon = valueIcons[idx];
              return (
                <div key={idx} className="group bg-surface p-7 transition-colors duration-300 hover:bg-surface-elevated sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-warm-white text-foreground transition-colors duration-300 group-hover:border-red/20 group-hover:text-red">
                      {Icon && <Icon className="h-[20px] w-[20px]" strokeWidth={1.7} />}
                    </span>
                    <span className="text-[11px] font-medium tracking-[0.08em] text-foreground-faint/50 tnum">0{idx + 1}</span>
                  </div>
                  <h3 className="mt-6 font-display text-[17px] font-bold leading-[1.25] tracking-[-0.02em] text-foreground">{v.title}</h3>
                  <p className="mt-3 text-[13.5px] leading-[1.65] text-foreground-soft">{v.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="band-dark section-py text-ivory">
        <div className="container-premium">
          <SectionHeading eyebrow={t.about.stepsEyebrow} title={t.about.stepsTitle} tone="dark" />
          <ol className="mt-12 grid grid-cols-1 gap-10 sm:mt-14 sm:grid-cols-3 sm:gap-10">
            {t.about.steps.map((s, idx) => {
              const Icon = stepIcons[idx];
              return (
                <li key={idx} className="relative border-t border-white/10 pt-7">
                  <span className="absolute -top-px left-0 h-px w-16 bg-red" aria-hidden="true" />
                  <div className="flex items-center gap-3.5">
                    <span className="font-display text-[13px] font-bold tracking-[0.06em] text-red-lift tnum">0{idx + 1}</span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
                      {Icon && <Icon className="h-4 w-4 text-ivory/80" strokeWidth={1.8} />}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-[17px] font-bold tracking-[-0.02em] text-white">{s.title}</h3>
                  <p className="mt-3 text-[13.5px] leading-[1.65] text-ivory/60">{s.desc}</p>
                </li>
              );
            })}
          </ol>

          <div className="mt-14 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-7">
            <p className="flex items-start gap-3 text-[13px] leading-[1.65] text-ivory/60">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                <strong className="font-semibold text-ivory">Transparence totale :</strong> tarifs HT avec TVA 20% incluse au total, disponibilité temps réel vérifiée par le backend, flotte entretenue et contrats conformes.
              </span>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}

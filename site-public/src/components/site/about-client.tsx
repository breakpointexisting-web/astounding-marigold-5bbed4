"use client";

import { useI18n } from "./i18n-provider";
import { ClientPageHeader } from "./client-page-header";
import { SectionHeading } from "@/components/ui/section-heading";
import { FinalCta } from "./sections";
import { brandCopy } from "@/lib/brand-copy";

export function AboutClient() {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <>
      <ClientPageHeader page="about" />
      <section className="section">
        <div className="site-container brand-story">
          <figure className="story-photo">
            <img
              src="/images/morocco-architecture.webp"
              alt={c.storyAlt}
              width={1024}
              height={1280}
              loading="eager"
            />
            <figcaption>
              <span>{c.storyCaption}</span>
              <span className="micro-label">Maroc · ARC</span>
            </figcaption>
          </figure>
          <div className="story-copy">
            <SectionHeading
              eyebrow={t.about.sectionEyebrow}
              title={t.about.sectionTitle}
            />
            <p>{t.about.sectionDesc}</p>
            <div className="service-ledger">
              {t.about.values.map((value, i) => (
                <div key={value.title} className="service-ledger-item">
                  <span>0{i + 1}</span>
                  <div>
                    <h3>{value.title}</h3>
                    <p>{value.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="section section-ivory">
        <div className="site-container">
          <SectionHeading
            eyebrow={t.about.stepsEyebrow}
            title={t.about.stepsTitle}
          />
          <div className="service-list mt-10">
            {t.about.steps.map((step, i) => (
              <article key={step.title}>
                <span>0{i + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <FinalCta />
    </>
  );
}

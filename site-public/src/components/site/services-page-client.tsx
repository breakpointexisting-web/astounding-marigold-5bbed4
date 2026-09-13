"use client";

import { useI18n } from "./i18n-provider";
import { ClientPageHeader } from "./client-page-header";
import { ProcessSection, FinalCta } from "./sections";
import { services } from "@/lib/content";

export function ServicesPageClient() {
  const { t } = useI18n();
  return (
    <>
      <ClientPageHeader page="services" />
      <section className="section">
        <div className="site-container service-list">
          {t.services.items.map((service, i) => {
            const Icon = services[i]?.icon;
            return (
              <article key={service.title}>
                <span>0{i + 1}</span>
                <div>
                  {Icon && <Icon aria-hidden="true" />}
                  <h2>{service.title}</h2>
                  <p>{service.desc}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <ProcessSection />
      <FinalCta />
    </>
  );
}

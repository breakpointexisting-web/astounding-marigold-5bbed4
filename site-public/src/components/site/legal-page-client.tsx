"use client";

import { useI18n } from "./i18n-provider";
import { PageHeader } from "./page-header";
import { brandCopy } from "@/lib/brand-copy";

function LegalPage({ type }: { type: "conditions" | "privacy" }) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const page = t[type];
  return (
    <>
      <PageHeader
        eyebrow={page.eyebrow}
        title={page.title}
        description={page.desc}
      />
      <div className="site-container page-content legal-layout">
        <aside className="legal-aside">
          <p>{page.updated}</p>
          <nav aria-label={c.legalNav}>
            {page.sections.map((section, i) => (
              <a key={i} href={`#article-${i + 1}`}>
                {section.title}
              </a>
            ))}
          </nav>
        </aside>
        <article className="legal-article">
          {page.sections.map((section, i) => (
            <section key={i} id={`article-${i + 1}`}>
              <h2>{section.title}</h2>
              <p>{section.body}</p>
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
export function ConditionsClient() {
  return <LegalPage type="conditions" />;
}
export function PrivacyClient() {
  return <LegalPage type="privacy" />;
}

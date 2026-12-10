"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

/** A compact, read-only summary of information already present in a record. */
export function DetailOverview({ items }: { items: { label: string; value: ReactNode }[] }) {
  const { lang } = useI18n();
  return (
    <section className="detail-overview" dir={lang === "ar" ? "rtl" : "ltr"} aria-label={lang === "ar" ? "ملخص الملف" : "Résumé du dossier"}>
      <h3>{lang === "ar" ? "ملخص الملف" : "Résumé du dossier"}</h3>
      <dl className="detail-overview-grid">
        {items.map((item, index) => <div key={index} className="detail-overview-item">
          <dt>{item.label}</dt><dd>{item.value ?? "—"}</dd>
        </div>)}
      </dl>
    </section>
  );
}

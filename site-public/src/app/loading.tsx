"use client";

import { useI18n } from "@/components/site/i18n-provider";
import { brandCopy } from "@/lib/brand-copy";

export default function Loading() {
  const { locale } = useI18n();
  return (
    <div className="site-container page-content" role="status" aria-busy="true">
      <p className="eyebrow">{brandCopy[locale].loading}</p>
      <div aria-hidden="true">
        <div className="skeleton-block mt-8 h-16 max-w-lg" />
        <div className="skeleton-block mt-5 h-4 max-w-sm" />
        <div className="vehicle-grid mt-16">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <div className="skeleton-block aspect-[3/2]" />
              <div className="skeleton-block mt-5 h-6 w-2/3" />
              <div className="skeleton-block mt-3 h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

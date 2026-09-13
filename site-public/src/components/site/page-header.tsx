"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useI18n } from "./i18n-provider";

export function PageHeader({
  eyebrow,
  title,
  description,
  parent,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  parent?: { href: string; label: string };
}) {
  const { t, locale } = useI18n();
  return (
    <section className="page-heading">
      <div className="site-container">
        <nav
          className="breadcrumbs"
          aria-label={locale === "fr" ? "Fil d’Ariane" : "مسار التصفح"}
        >
          <Link href="/">{t.nav.home}</Link>
          <ChevronRight className="directional" aria-hidden="true" />
          {parent && (
            <>
              <Link href={parent.href}>{parent.label}</Link>
              <ChevronRight className="directional" aria-hidden="true" />
            </>
          )}
          <span aria-current="page">{eyebrow}</span>
        </nav>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="whitespace-pre-line">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
    </section>
  );
}

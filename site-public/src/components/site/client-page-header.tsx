"use client";

import { useI18n } from "./i18n-provider";
import { PageHeader } from "./page-header";
import { brandCopy } from "@/lib/brand-copy";

type Page =
  "fleet" | "booking" | "detail" | "contact" | "about" | "services" | "faq";
export function ClientPageHeader({
  page,
  title,
  description,
  eyebrow,
}: {
  page: Page;
  title?: string;
  description?: string;
  eyebrow?: string;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const headings = {
    fleet: {
      eyebrow: c.fleetNav,
      title: c.fleetPageTitle,
      description: c.fleetPageDesc,
    },
    booking: {
      eyebrow: c.bookingEyebrow,
      title: c.bookingTitle,
      description: c.bookingDescription,
    },
    detail: {
      eyebrow: t.vehicleDetail.vehicleOf,
      title: title || "",
      description: description || "",
    },
    contact: {
      eyebrow: t.nav.contact,
      title: c.contactTitle,
      description: c.contactLead,
    },
    about: {
      eyebrow: c.aboutNav,
      title: c.aboutTitle,
      description: c.aboutDesc,
    },
    services: {
      eyebrow: t.nav.services,
      title: c.servicesTitle,
      description: c.servicesDesc,
    },
    faq: {
      eyebrow: t.faqPage.eyebrow,
      title: t.faqPage.title,
      description: c.faqDesc,
    },
  };
  const content = headings[page];
  return (
    <PageHeader
      eyebrow={eyebrow ?? content.eyebrow}
      title={title ?? content.title}
      description={description ?? content.description}
      parent={
        page === "detail"
          ? { href: "/vehicules", label: c.fleetNav }
          : undefined
      }
    />
  );
}

"use client";

import { useI18n } from "@/lib/i18n";

export function SkipToContent() {
  const { t } = useI18n();
  return <a href="#contenu-principal"
    className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-[100] focus:rounded-ck-md focus:bg-ck-surface focus:px-3 focus:py-2 focus:text-ck-sm focus:font-medium focus:text-ck-ink focus:outline-2 focus:outline-offset-2 focus:outline-ck-nav-focus">
    {t("common.skip_content")}
  </a>;
}

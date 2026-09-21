"use client";

import { useI18n } from "./i18n-provider";
import { cn } from "@/lib/utils";

export function LangSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();
  return (
    <div
      className={cn("language-switch", className)}
      role="group"
      aria-label={t.common.a11yLangue}
      dir="ltr"
    >
      <button
        type="button"
        aria-pressed={locale === "fr"}
        onClick={() => setLocale("fr")}
        lang="fr"
        aria-label="Français"
      >
        FR
      </button>
      <span className="language-divider" aria-hidden="true" />
      <button
        type="button"
        aria-pressed={locale === "ar"}
        onClick={() => setLocale("ar")}
        lang="ar"
        aria-label="العربية"
      >
        ع
      </button>
    </div>
  );
}

"use client";

import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { AppIcon } from "@/components/shared/app-icon";

export function LanguageToggle() {
  const { lang, setLang } = useI18n();

  const nextLabel = lang === "fr" ? "Passer en arabe (العربية)" : "التبديل إلى الفرنسية (Français)";

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
      aria-label={nextLabel}
      className="h-9 gap-1.5 rounded-control px-2.5 text-ck-sm font-medium text-text-subtitle hover:bg-surface-hover hover:text-text-title"
      title={lang === "fr" ? "العربية" : "Français"}
    >
      <AppIcon name="language" size="sm" />
      <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
    </Button>
  );
}

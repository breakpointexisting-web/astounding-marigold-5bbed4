"use client";

import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { AppIcon } from "@/components/shared/app-icon";

export function LanguageToggle() {
  const { lang, setLang } = useI18n();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
      className="gap-1.5 rounded-full px-3 text-xs font-medium text-text-subtitle hover:text-text-title"
      title={lang === "fr" ? "العربية" : "Français"}
    >
      <AppIcon name="language" size="sm" />
      <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
    </Button>
  );
}

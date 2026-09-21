"use client";

import { useI18n } from "@/lib/i18n";
import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function LanguageToggle() {
  const { lang, setLang } = useI18n();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
      className="gap-1.5 text-xs font-medium"
      title={lang === "fr" ? "العربية" : "Français"}
    >
      <Languages className="h-4 w-4" />
      <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
    </Button>
  );
}

"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { useI18n } from "@/lib/i18n";
import { Palette } from "lucide-react";

const subscribe = () => () => {};
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const midnight = mounted && theme === "midnight";
  const { t } = useI18n();
  const target = t("appearance.theme");
  return <button type="button" className={`studio-theme ${className}`} onClick={() => setTheme(midnight ? "signature" : "midnight")}
    title={target} aria-label={target}><Palette size={17} aria-hidden="true" />
    <span>{target}</span></button>;
}

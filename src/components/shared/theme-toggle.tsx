"use client";

import { useId, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Moon, Palette, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const subscribe = () => () => {};

/* Libellé visible : « Thème » (fr) / « المظهر » (ar). Les noms internes des
   thèmes (« Signature Light », « Midnight Showroom ») ne sont plus exposés :
   l'action est décrite en clair (clair ↔ sombre) dans le titre et l'aria-label. */
export function ThemeToggle({ className = "", iconOnly = false, onToggle }: { onToggle?: () => void; className?: string; iconOnly?: boolean }) {
  const { theme, setTheme } = useTheme();
  const { lang } = useI18n();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const midnight = mounted && theme === "midnight";
  const fr = lang !== "ar";
  const action = midnight
    ? (fr ? "Thème : passer en clair" : "المظهر: التبديل إلى الفاتح")
    : (fr ? "Thème : passer en sombre" : "المظهر: التبديل إلى الداكن");
  const Icon = iconOnly ? (midnight ? Moon : Sun) : Palette;
  return <button type="button" className={`studio-theme ${className}`} onClick={() => { onToggle?.(); setTheme(midnight ? "signature" : "midnight"); }}
    title={action} aria-label={action}><Icon size={17} aria-hidden="true" />
    {!iconOnly && <span>{fr ? "Thème" : "المظهر"}</span>}</button>;
}

/** Uses the existing theme provider; native radios supply keyboard navigation. */
export function MobileAppearance({ onToggle }: { onToggle?: () => void }) {
  const { theme, setTheme } = useTheme();
  const { lang } = useI18n();
  const name = useId();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const fr = lang !== "ar";
  return <fieldset className="mobile-appearance">
    <legend>{fr ? "Apparence" : "المظهر"}</legend>
    {mounted && theme === "vivid" && <p>{fr ? "Autre apparence active" : "مظهر آخر نشط"}</p>}
    <div className="mobile-appearance-options">
      {(["signature", "midnight"] as const).map(value => <label key={value}>
        <input type="radio" name={name} value={value} checked={mounted && theme === value} onChange={() => {
          if (theme !== value) { onToggle?.(); setTheme(value); }
        }} />
        <span className="mobile-appearance-choice"><span className={`mobile-appearance-swatch is-${value}`} aria-hidden="true"><i /><i /><i /></span>{value === "signature" ? (fr ? "Clair" : "فاتح") : (fr ? "Sombre" : "داكن")}</span>
      </label>)}
    </div>
  </fieldset>;
}

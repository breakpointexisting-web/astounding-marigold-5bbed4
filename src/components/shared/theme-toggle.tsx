"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Palette } from "lucide-react";

const subscribe = () => () => {};
export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const vivid = mounted && theme === "vivid";
  const target = vivid ? "Signature Light" : "Vivid premium";
  return <button type="button" className={`studio-theme ${className}`} onClick={() => setTheme(vivid ? "signature" : "vivid")}
    title={target} aria-label={target}><Palette size={17} aria-hidden="true" />
    <span>{vivid ? "Vivid premium" : "Signature Light"}</span></button>;
}

"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { AppIcon } from "@/components/shared/app-icon";

/**
 * Bascule thème clair / sombre.
 * Affiche une icône soleil/lune avec un fondu subtil — rare et intentionnel,
 * conformément à la direction « motion » du système visuel.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  // Détection d'hydratation sans setState dans un effet : false côté serveur
  // et pendant l'hydratation, true côté client. Évite le décalage
  // d'hydratation et le flash de l'icône pour les utilisateurs en sombre.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Garde <meta name="theme-color"> en phase avec le thème choisi à la main
  // (la balise de viewport suit seulement la préférence système).
  useEffect(() => {
    if (!resolvedTheme) return;
    const color = resolvedTheme === "dark" ? "#0B0F19" : "#FFFFFF";
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [resolvedTheme]);

  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size="icon"
        aria-label="Changer de thème"
        className={cn("relative h-9 w-9 rounded-control text-text-subtitle", className)}
      />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={isDark ? "Passer en thème clair" : "Passer en thème sombre"}
      title={isDark ? "Passer en thème clair" : "Passer en thème sombre"}
      className={cn("relative h-9 w-9 rounded-control text-text-subtitle hover:bg-surface-hover hover:text-text-title", className)}
    >
      <AppIcon name="theme-light" size="md" className={cn( "transition-[transform,opacity] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]", isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100" )} />
      <AppIcon name="theme-dark" size="md" className={cn( "absolute transition-[transform,opacity] duration-[var(--ck-dur-2)] ease-[var(--ck-ease)]", isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0" )} />
    </Button>
  );
}

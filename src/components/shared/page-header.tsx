import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * En-tête de page / section unique (phase 3).
 *
 * Fusion de `shared/page-header.tsx` (API `title`/`description`/
 * `actions`, niveau `h1`, utilisée par 0 site — adoptée ici) et de
 * `cockpit/ck-primitives.tsx: SectionHeader` (API `title`/`hint`/
 * `action`, niveau `h2`, utilisée par le cockpit) : UNE seule
 * implémentation. `level` choisit le niveau de titre (`h1` par
 * défaut pour les pages, `h2` pour les sections du cockpit) ;
 * `hint`/`action` sont les alias de `description`/`actions`.
 *
 * Sa géométrie reprend exactement l'en-tête de Sinistres : titre et contexte
 * groupés à gauche, action principale qui occupe toute la largeur sur mobile
 * puis revient à sa largeur intrinsèque à partir de `sm`.
 */
export function PageHeader({
  title,
  description,
  hint,
  actions,
  action,
  level = "h1",
  className,
  titleClassName,
  descriptionClassName,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Alias de `description` (API SectionHeader). */
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  /** Alias de `actions` (API SectionHeader). */
  action?: React.ReactNode;
  /** Niveau de titre : `h1` (page, défaut) ou `h2` (section). */
  level?: "h1" | "h2";
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}) {
  const text = description ?? hint;
  const acts = actions ?? action;
  const Heading = level === "h2" ? "h2" : "h1";
  const isSection = level === "h2";
  return (
    <div
      className={cn(
        isSection
          ? "flex min-h-8 items-start justify-between gap-3"
          : "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <Heading className={cn(isSection ? "ck-h2" : "h-title", titleClassName)}>{title}</Heading>
        {text ? (
          <div className={cn(isSection ? "ck-meta mt-0.5 truncate" : "h-subtitle", descriptionClassName)}>{text}</div>
        ) : null}
      </div>
      {acts ? (
        <div className={cn(isSection ? "shrink-0" : "flex w-full flex-wrap gap-2 sm:w-auto")}>{acts}</div>
      ) : null}
    </div>
  );
}

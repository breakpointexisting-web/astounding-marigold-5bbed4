import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * En-tête opérationnel commun.
 *
 * Sa géométrie reprend exactement l'en-tête de Sinistres : titre et contexte
 * groupés à gauche, action principale qui occupe toute la largeur sur mobile
 * puis revient à sa largeur intrinsèque à partir de `sm`.
 */
export function PageHeader({
  title,
  description,
  actions,
  className,
  titleClassName,
  descriptionClassName,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className={cn("h-title", titleClassName)}>{title}</h1>
        {description ? (
          <div className={cn("h-subtitle", descriptionClassName)}>{description}</div>
        ) : null}
      </div>
      {actions ? <div className="flex w-full flex-wrap gap-2 sm:w-auto">{actions}</div> : null}
    </div>
  );
}

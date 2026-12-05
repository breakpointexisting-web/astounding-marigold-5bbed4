import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Surface de filtres commune aux listes opérationnelles.
 *
 * Le contenu reste local à chaque module : ce composant ne normalise que la
 * surface, le padding et la densité visuelle issus de Sinistres.
 */
export function FilterBar({
  children,
  className,
  contentClassName,
}: {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card variant="dock" className={cn("dispatch-filter p-(--workspace-inset)", className)}>
      <div className={cn(contentClassName ?? "flex flex-col gap-3 md:flex-row md:items-center")}>
        {children}
      </div>
    </Card>
  );
}

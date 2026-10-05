import * as React from "react";
import { Card } from "@/components/ui/card";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { cn } from "@/lib/utils";

/**
 * État vide discret, destiné aux vues métier.
 * Référence : carte neutre de Sinistres, icône secondaire, texte utile et
 * action optionnelle — aucun traitement décoratif supplémentaire.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon: AppIconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("p-8 text-center sm:p-12", className)}>
      <AppIcon name={icon} tone="neutral" size="xl" className="mx-auto mb-3" />
      <p className="h-data-1">{title}</p>
      {description ? <p className="h-meta mt-1">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </Card>
  );
}

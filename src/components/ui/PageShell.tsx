import * as React from "react";
import { cn } from "@/lib/utils";
import type { InformationType } from "@/components/shared/semantic-colors";
import { PageHeaderBanner } from "@/components/shared/app-header";

/** Shared section spacing for workspace pages. Each module owns its content layout. */
export function PageShell({
  title,
  typeIcon,
  description,
  actions,
  children,
  className,
  headerClassName,
  actionsClassName,
  label,
  aside,
  size,
  header,
  ...rest
}: {
  /** Titre de la bannière par défaut — requis sauf si `header` est fourni
      (la vue migrée construit elle-même son en-tête). */
  title?: React.ReactNode;
  typeIcon?: InformationType;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  actionsClassName?: string;
  /** Petit texte avec icône au-dessus du titre (optionnel). */
  label?: React.ReactNode;
  /** Bloc de droite optionnel (carte de revenu du Tableau de bord). */
  aside?: React.ReactNode;
  /** `compact` : pages internes · `large` : Tableau de bord. */
  size?: "compact" | "large";
  /** En-tête pré-construit (AppHeader) — remplace la bannière par défaut. */
  header?: React.ReactNode;
} & Omit<React.ComponentProps<"div">, "title" | "children">) {
  return (
    <div data-slot="page-shell" className={cn("flex min-w-0 flex-col gap-3", className)} {...rest}>
      {header ?? (
        <PageHeaderBanner
          // Les vues non migrées passent toujours `title` ; le `?? ""` ne
          // sert que si une vue n'apporte QUE son propre `header`.
          title={title ?? ""}
          typeIcon={typeIcon}
          subtitle={description}
          label={label}
          actions={actions}
          aside={aside}
          size={size}
          className={headerClassName}
          actionsClassName={actionsClassName}
        />
      )}
      {children}
    </div>
  );
}

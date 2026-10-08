import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderBanner } from "@/components/shared/page-header-banner";

/**
 * Coquille de page compacte — système de densité global.
 *
 * Chaque vue métier (Tableau de bord, Flotte, Réservations, Calendrier,
 * Clients, Liste noire, Factures, …) l'utilise comme racine :
 *  - en-tête « bannière bleue subtile » (PageHeaderBanner) : titre,
 *    sous-titre, label et actions ;
 *  - corps en colonne avec `gap-3` (aucun `space-y-6` / `p-6` / `gap-6`) ;
 *  - aucun padding propre : le `p-3` est fourni par la zone de contenu
 *    principale (`main`), pour éviter tout double padding.
 *
 * Seule la mise en page change ici — aucune logique métier.
 */
export function PageShell({
  title,
  description,
  actions,
  children,
  className,
  headerClassName,
  actionsClassName,
  label,
  aside,
  size,
  ...rest
}: {
  title: React.ReactNode;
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
} & Omit<React.ComponentProps<"div">, "title" | "children">) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)} {...rest}>
      <PageHeaderBanner
        title={title}
        subtitle={description}
        label={label}
        actions={actions}
        aside={aside}
        size={size}
        className={headerClassName}
        actionsClassName={actionsClassName}
      />
      {children}
    </div>
  );
}

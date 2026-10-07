import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Coquille de page compacte — système de densité global.
 *
 * Chaque vue métier (Tableau de bord, Flotte, Réservations, Calendrier,
 * Clients, Liste noire, Factures, …) l'utilise comme racine :
 *  - en-tête compact sur une ligne : titre `text-lg` stone-900 à gauche,
 *    sous-titre stone-500, actions à droite ;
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
  ...rest
}: {
  /** Vide → aucun en-tête n'est rendu : la vue fournit son propre bandeau
      d'accueil (cf. le Hero « AHMED RED CARS Overview » du tableau de bord). */
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headerClassName?: string;
  actionsClassName?: string;
} & Omit<React.ComponentProps<"div">, "title" | "children">) {
  const hasHeader = title !== undefined && title !== null && title !== "";
  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)} {...rest}>
      {hasHeader ? (
        <div
          className={cn(
            "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
            headerClassName,
          )}
        >
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-stone-900 dark:text-text-title">
              {title}
            </h1>
            {description ? (
              <div className="mt-0.5 truncate text-xs text-stone-500 dark:text-text-subtitle">
                {description}
              </div>
            ) : null}
          </div>
          {actions ? (
            <div
              className={cn(
                "flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end",
                actionsClassName,
              )}
            >
              {actions}
            </div>
          ) : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

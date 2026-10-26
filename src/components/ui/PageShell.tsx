import * as React from "react";
import { cn } from "@/lib/utils";
import { PageHeaderBanner } from "@/components/shared/app-header";

/**
 * Coquille de page compacte — système de densité global.
 *
 * Chaque vue métier (Tableau de bord, Flotte, Réservations, Calendrier,
 * Clients, Liste noire, Factures, …) l'utilise comme racine :
 *  - en-tête : par défaut la bannière historique (PageHeaderBanner) ;
 *    une vue migrée vers l'en-tête unifié passe son propre
 *    `header={<AppHeader … />}` (cf. Tableau de bord, Flotte) ;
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
  header,
  ...rest
}: {
  /** Titre de la bannière par défaut — requis sauf si `header` est fourni
      (la vue migrée construit elle-même son en-tête). */
  title?: React.ReactNode;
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
    <div className={cn("flex min-w-0 flex-col gap-3", className)} {...rest}>
      {header ?? (
        <PageHeaderBanner
          // Les vues non migrées passent toujours `title` ; le `?? ""` ne
          // sert que si une vue n'apporte QUE son propre `header`.
          title={title ?? ""}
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

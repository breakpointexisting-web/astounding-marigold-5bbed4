import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Bannière d'en-tête de page — dégradé bleu équilibré, titres blancs.
 *
 * Bloc d'en-tête unique de l'application : conteneur arrondi au dégradé
 * bleu royal (ni trop clair comme l'ancien Tableau de bord, ni trop sombre
 * comme les anciennes pages internes), lueur décorative, titre + sous-titre
 * à gauche, actions à droite sur desktop (sous le texte sur mobile), bloc
 * `aside` optionnel (carte de revenu du Tableau de bord).
 *
 * - `size="compact"` (défaut) : pages internes (p-5 md:p-8, titre 2xl/3xl).
 * - `size="large"` : Tableau de bord (p-6 md:p-10, titre 3xl/5xl).
 *
 * Le texte (titre, sous-titre, label) est toujours blanc — le fond est trop
 * sombre pour du noir, qui serait invisible.
 */
export function PageHeaderBanner({
  title,
  subtitle,
  label,
  actions,
  aside,
  size = "compact",
  className,
  actionsClassName,
}: {
  /** Titre de la page (obligatoire). */
  title: React.ReactNode;
  /** Sous-titre / contexte sous le titre (optionnel). */
  subtitle?: React.ReactNode;
  /** Petit texte avec icône au-dessus du titre (optionnel). */
  label?: React.ReactNode;
  /** Boutons d'action existants de la page (optionnels). */
  actions?: React.ReactNode;
  /** Bloc de droite optionnel (carte de revenu du Tableau de bord). */
  aside?: React.ReactNode;
  /** `compact` : pages internes · `large` : Tableau de bord. */
  size?: "compact" | "large";
  className?: string;
  actionsClassName?: string;
}) {
  const large = size === "large";
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0C2560] via-[#154396] to-[#1A4EBE] text-white shadow-sm",
        large ? "p-6 md:p-10" : "p-5 md:p-8",
        "dark:border-white/10 dark:from-[#0C2560] dark:via-[#154396] dark:to-[#1A4EBE]",
        className,
      )}
    >
      {/* Lueur décorative — purement visuelle, jamais interactive. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -left-20 h-56 w-56 rounded-full bg-white/15 blur-3xl"
      />
      {/* Une seule colonne sur mobile, texte + actions côte à côte sur desktop. */}
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          {label ? (
            <div className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-white/90">
              {label}
            </div>
          ) : null}
          <h1
            className={cn(
              "font-extrabold tracking-tight text-white",
              large ? "text-3xl md:text-5xl" : "text-2xl md:text-3xl",
            )}
          >
            {title}
          </h1>
          {subtitle ? (
            <div className="mt-2 max-w-2xl text-sm font-medium text-white/80 md:text-base [&_.h-ref]:!text-white/60 [&_.h-subtitle-data]:!text-white">
              {subtitle}
            </div>
          ) : null}
        </div>
        {actions || aside ? (
          <div className="flex min-w-0 shrink-0 flex-col gap-4 md:items-end">
            {aside}
            {actions ? (
              <div
                className={cn(
                  "flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end",
                  actionsClassName,
                )}
              >
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

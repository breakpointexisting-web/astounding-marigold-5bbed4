import * as React from "react"
import { cn } from "@/lib/utils"
import { fieldSurface } from "./appearance"

/**
 * CHAMP DE SAISIE — surface blanche, filet 1 px, hauteur 44 px (phase 3).
 *
 * Le champ se distingue par son CONTOUR (et non par un aplat gris) :
 * c'est la convention des interfaces de gestion denses (Stripe,
 * Linear), où un aplat creusé attire l'œil autant qu'un bouton.
 * Focus : anneau de marque de 2 px. Erreur : contour et anneau de la
 * famille « erreur ». Désactivé : surface secondaire, curseur interdit.
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldSurface,
        "flex h-(--control-h) w-full px-3 py-1.5 placeholder:text-[var(--ds-field-placeholder)] placeholder:opacity-100 disabled:pointer-events-none",
        className
      )}
      {...props}
    />
  )
}

export { Input }

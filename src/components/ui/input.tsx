import * as React from "react"
import { cn } from "@/lib/utils"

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
        "flex h-11 w-full min-w-0 rounded-control border border-line-strong bg-surface-card px-3 py-1.5 text-sm text-ink",
        "shadow-[inset_0_1px_1px_rgba(23,25,28,0.02)]",
        "transition-[border-color,background-color] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] outline-none",
        "placeholder:text-text-muted",
        "hover:border-line-strong",
        "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 focus-visible:ring-offset-0",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-secondary disabled:text-text-disabled",
        "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/20",
        "dark:border-line-strong dark:bg-surface-raised dark:text-ink dark:placeholder:text-text-faint dark:hover:border-line-strong dark:focus-visible:border-brand",
        className
      )}
      {...props}
    />
  )
}

export { Input }

import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * CHAMP DE SAISIE — surface blanche, filet 1 px, hauteur 42 px.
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
        "flex h-[42px] w-full min-w-0 rounded-control border border-line-strong bg-surface-card px-3 py-1.5 text-sm text-ink",
        "shadow-[inset_0_1px_1px_rgba(23,25,28,0.02)]",
        "transition-[border-color,box-shadow,background-color] duration-150 outline-none",
        "placeholder:text-text-muted",
        "hover:border-line-strong",
        "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 focus-visible:ring-offset-0",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-secondary disabled:text-text-disabled",
        "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/20",
        "dark:border-th-line-strong dark:bg-th-raised dark:text-th-ink dark:placeholder:text-th-faint dark:hover:border-th-muted dark:focus-visible:border-th-brand-text",
        className
      )}
      {...props}
    />
  )
}

export { Input }

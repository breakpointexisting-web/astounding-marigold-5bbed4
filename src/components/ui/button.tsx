import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  // États communs : repos · survol · focus (anneau 2 px décalé) ·
  // désactivé (opacité 50 %, curseur interdit, aucun survol).
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-sheet active:scale-[0.985] aria-invalid:ring-2 aria-invalid:ring-destructive/40",
  {
    variants: {
      variant: {
        // Rouge signature — l'action principale (identité connexion)
        // Principal : aplat plein de la couleur de marque.
        //   repos --brand · survol --brand-hover · pression --brand-active
        // L'aplat passe par --brand-solid : en sombre il est assombri à
        // #C23346 (blanc 5,45:1 AA) car le texte blanc est en 14 px/500.
        default:
          "bg-brand-solid text-brand-foreground hover:bg-brand-solid-hover active:bg-brand-solid-active focus-visible:ring-ring/60",
        // Alias explicite du bouton principal (rouge de marque)
        brand:
          "bg-brand-solid text-brand-foreground hover:bg-brand-solid-hover active:bg-brand-solid-active focus-visible:ring-ring/60",
        // Action neutre forte — noir graphite. Utilisée pour les actions
        // opérationnelles (états des lieux) qui ne sont ni de la marque,
        // ni destructives.
        ink:
          "bg-ink text-paper-raised hover:bg-ink-soft focus-visible:ring-ink/30",
        // Destruction assumée — aplat rouge danger, réservé aux
        // confirmations définitives.
        destructive:
          "bg-danger text-danger-foreground hover:bg-danger/90 focus-visible:ring-danger/30",
        // Destruction discrète — aplat danger teinté (tonal), sans contour :
        // pour les barres d'actions où le rouge plein concurrencerait la marque.
        "destructive-outline":
          "bg-danger-soft text-danger hover:bg-danger/20 focus-visible:ring-2 focus-visible:ring-danger/50",
        // Secondaire : aplat tonal (un cran sous la surface parente), aucun
        // filet. Le survol change UNIQUEMENT le fond.
        outline:
          "bg-surface-field text-text-body hover:bg-surface-card-hover hover:text-text-title active:bg-surface-card-hover",
        secondary:
          "bg-surface-field text-secondary-foreground hover:bg-surface-card-hover",
        ghost: "text-text-subtitle hover:bg-stone-100 hover:text-text-title dark:hover:bg-surface-card",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-lg gap-1.5 px-3 has-[>svg]:px-2.5 text-[13px]",
        lg: "h-10 rounded-lg px-6 has-[>svg]:px-4",
        // Zone tactile ≥ 40 px sur mobile (recommandation tactile), 36 px au-delà.
        icon: "size-10 sm:size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

function Button({ className, variant, size, asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button"
  return <Comp data-slot="button" data-size={size ?? "default"} className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }

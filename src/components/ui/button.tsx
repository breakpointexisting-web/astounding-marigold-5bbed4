import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.985] aria-invalid:ring-destructive/20 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Rouge signature — l'action principale (identité connexion)
        default:
          "bg-primary text-primary-foreground hover:bg-brand-hover focus-visible:ring-ring/40",
        // Alias explicite du bouton principal (rouge de marque)
        brand:
          "bg-brand text-brand-foreground hover:bg-brand-hover focus-visible:ring-ring/40",
        // Action neutre forte — noir graphite. Utilisée pour les actions
        // opérationnelles (états des lieux) qui ne sont ni de la marque,
        // ni destructives.
        ink:
          "bg-ink text-paper-raised hover:bg-ink-soft focus-visible:ring-ink/30",
        // Destruction assumée — aplat rouge danger, réservé aux
        // confirmations définitives.
        destructive:
          "bg-danger text-danger-foreground hover:bg-danger/90 focus-visible:ring-danger/30",
        // Destruction discrète — contour danger, pour les barres d'actions
        // où le rouge plein entrerait en concurrence avec la marque.
        "destructive-outline":
          "border border-danger/35 bg-transparent text-danger hover:bg-danger-soft hover:border-danger/50 focus-visible:ring-danger/30",
        outline:
          "border border-input bg-card text-foreground hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/70",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-lg gap-1.5 px-3 has-[>svg]:px-2.5 text-[13px]",
        lg: "h-10 rounded-lg px-6 has-[>svg]:px-4",
        icon: "size-9",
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

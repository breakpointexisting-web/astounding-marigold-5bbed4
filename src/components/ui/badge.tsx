import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * BADGE — pastille d'étiquette compacte.
 *
 * Rayon 6 px, hauteur de ligne 1, texte 11 px/600 : le badge est un
 * REPÈRE, jamais un titre. Les variantes sémantiques reprennent les
 * trios fond/texte/bordure du système : une information ne repose
 * jamais sur la seule couleur.
 */
const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold leading-none whitespace-nowrap [&_svg]:size-3 transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-ink text-white",
        brand: "border-brand-border bg-brand-soft text-brand-text",
        secondary: "border-border bg-surface-subtle text-text-body",
        outline: "border-border bg-surface-card text-text-body",
        destructive: "border-danger-border bg-danger-soft text-danger",
        success: "border-success-border bg-success-soft text-success",
        warning: "border-warning-border bg-warning-soft text-warning",
        info: "border-info-border bg-info-soft text-info",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

function Badge({ className, variant, asChild = false, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span"
  return <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }

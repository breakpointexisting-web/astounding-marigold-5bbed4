import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  // Badge compact à contour partagé : l'aplat sémantique reste inchangé,
  // tandis que le filet gagne en visibilité grâce aux tokens globaux.
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 rounded-sm border border-border-default px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        brand: "bg-brand-soft text-brand-deep dark:bg-brand-soft/60",
        secondary: "bg-surface-field text-secondary-foreground",
        // « outline » conserve son fond tonal avec le contour commun du badge.
        outline: "bg-surface-card text-foreground",
        destructive: "bg-destructive/12 text-destructive",
        success: "bg-success/12 text-success",
        warning: "bg-warning-bg text-warning",
        info: "bg-info/12 text-info",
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

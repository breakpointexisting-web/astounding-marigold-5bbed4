import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const badgeVariants = cva(
  // Badge compact : même rayon, densité et lisibilité que les pastilles de
  // Sinistres. Les badges ne deviennent jamais des pilules décoratives.
  "inline-flex w-fit shrink-0 items-center justify-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        brand: "border-brand-border bg-brand-soft text-brand-deep dark:bg-brand-soft/60",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "text-foreground border-border bg-transparent",
        destructive: "border-destructive/20 bg-destructive/10 text-destructive",
        success: "border-success/20 bg-success/10 text-success",
        warning: "border-warning-border dark:border-warning/20 bg-warning-bg dark:bg-warning/10 text-warning",
        info: "border-info/20 bg-info/10 text-info",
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

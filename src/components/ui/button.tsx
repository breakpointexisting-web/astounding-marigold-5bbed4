import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  // Géométrie unique : 40 px de haut, rayon 8 px, texte 14 px/500,
  // transitions de 120 ms sur la couleur. Les états (survol, focus,
  // actif, désactivé) sont décrits UNE fois, ici.
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control text-sm font-medium transition-[background-color,border-color,color,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card aria-invalid:ring-2 aria-invalid:ring-danger/40 [&_svg]:stroke-[1.75]",
  {
    variants: {
      variant: {
        // ACTION PRINCIPALE — aplat rouge AHMED, texte blanc (5,03:1).
        // Le rouge de marque est CLAIR en sombre : blanc sur #FF8A93 = 2,26:1.
        // L'aplat y devient donc un rouge soutenu, avec le texte blanc.
        default:
          "bg-brand text-white shadow-hairline hover:bg-brand-hover active:bg-brand-solid-active dark:bg-th-brand dark:hover:bg-[color-mix(in_srgb,var(--th-brand)_86%,#fff)]",
        // Alias explicite de l'action principale.
        brand:
          "bg-brand text-white shadow-hairline hover:bg-brand-hover active:bg-brand-solid-active dark:bg-th-brand dark:hover:bg-[color-mix(in_srgb,var(--th-brand)_86%,#fff)]",
        // CTA historique — même aplat de marque, sans effet d'échelle.
        cta:
          "bg-brand text-white shadow-hairline hover:bg-brand-hover active:bg-brand-solid-active dark:bg-th-brand dark:hover:bg-[color-mix(in_srgb,var(--th-brand)_86%,#fff)]",
        // Action neutre forte — graphite (états des lieux, signatures).
        ink:
          "bg-ink text-white hover:bg-ink-muted active:bg-ink dark:bg-th-ink dark:text-th-app dark:hover:bg-th-muted",
        // Destruction assumée — réservée aux confirmations définitives.
        // En sombre, `--danger` est une teinte claire (lisible SUR le
        // graphite) : le texte blanc y tombe à 1,9:1. On inverse donc la
        // paire — aplat sombre, texte danger clair.
        destructive:
          "bg-danger text-danger-foreground hover:bg-[color-mix(in_srgb,var(--danger)_88%,#000)] dark:bg-danger-soft dark:text-th-danger dark:hover:bg-[color-mix(in_srgb,var(--th-danger-soft)_80%,#fff)]",
        "destructive-outline":
          "border border-danger-border bg-danger-soft text-danger hover:bg-danger-soft/70",
        // ACTION SECONDAIRE — surface blanche, filet fort, encre pleine.
        outline:
          "border border-line-strong bg-surface-card text-ink shadow-hairline hover:bg-surface-card-hover hover:border-line-strong active:bg-surface-hover dark:border-th-line-strong dark:bg-th-raised dark:text-th-ink dark:hover:bg-th-hover",
        secondary:
          "border border-line bg-surface-secondary text-ink hover:bg-surface-hover active:bg-surface-subtle dark:border-transparent dark:bg-th-raised dark:text-th-ink dark:hover:bg-th-hover",
        // Action tertiaire — texte seulement.
        ghost:
          "text-text-subtitle hover:bg-surface-hover hover:text-text-title dark:text-th-muted dark:hover:bg-th-hover dark:hover:text-th-ink",
        link:
          "text-brand-text underline-offset-4 hover:underline hover:text-brand-text-strong dark:text-th-brand-text",
      },
      size: {
        // Taille neutre : la variante décide de la géométrie.
        none: "",
        default: "h-10 px-3.5 py-2 has-[>svg]:px-3",
        sm: "h-8 gap-1.5 rounded-control px-2.5 has-[>svg]:px-2 text-[13px]",
        lg: "h-11 rounded-control px-5 has-[>svg]:px-4",
        // Zone tactile ≥ 40 px ; 44 px sur mobile.
        icon: "size-10 max-sm:size-11",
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

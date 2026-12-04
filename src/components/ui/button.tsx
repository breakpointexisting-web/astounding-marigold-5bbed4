import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  // Keep dimensions and interaction states shared across page, form and table actions.
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] disabled:pointer-events-none disabled:opacity-45 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:ring-2 aria-invalid:ring-danger/40 [&_svg]:stroke-[1.75]",
  {
    variants: {
      variant: {
        // ACTION PRINCIPALE — variante unique (phase 3 : `default` et
        // `cta`, qui triplaient le même aplat, sont supprimés — tous les
        // sites d'appel utilisent désormais `brand`). Aplat `brand-solid`
        // (thème clair ET sombre, blanc 8,97:1 / 6,30:1) ; le texte
        // utilise `text-on-brand` (phase 4, étape 1), alias de
        // `--ck-on-brand`, au lieu de `text-white` nu.
        brand:
          "bg-brand-solid text-on-brand hover:bg-brand-solid-hover active:bg-brand-solid-active",
        // Action neutre forte — graphite (états des lieux, signatures).
        ink:
          "bg-ink text-white hover:bg-ink-muted active:bg-ink dark:bg-ink dark:text-surface-canvas dark:hover:bg-[color-mix(in_srgb,var(--ink)_88%,var(--ds-global-pure-black))]",
        // Destruction assumée — réservée aux confirmations définitives.
        // En sombre, `--danger` est une teinte claire (lisible SUR le
        // graphite) : le texte blanc y tombe à 1,9:1. On inverse donc la
        // paire — aplat sombre, texte danger clair.
        destructive:
          "bg-danger text-danger-foreground hover:bg-[color-mix(in_srgb,var(--danger)_88%,var(--ds-global-pure-black))] dark:bg-danger-soft dark:text-danger dark:hover:bg-[color-mix(in_srgb,var(--danger-soft)_80%,var(--ds-global-pure-white))]",
        "destructive-outline":
          "border border-danger-border bg-danger-soft text-danger hover:bg-danger-soft/70",
        // ACTION SECONDAIRE — surface blanche, filet fort, encre pleine.
        // Phase 4, étape 13 — `dark:text-ink` retiré (piège 5) : `text-ink`
        // résout déjà vers la valeur sombre (`--ink` adapte clair/sombre),
        // et le `dark:` survivait à tailwind-merge face à une couleur de
        // texte explicite passée en className (ex. `text-success` sur
        // « Marquer payée ») puis gagnait à la cascade. Sans lui, la
        // couleur explicite l'emporte ; le défaut reste l'encre.
        outline:
          "border border-line bg-surface-card text-ink hover:bg-surface-card-hover hover:border-line-strong active:bg-surface-hover dark:border-line-strong dark:bg-surface-raised dark:hover:bg-surface-hover",
        secondary:
          "border border-line bg-surface-secondary text-ink hover:bg-surface-hover active:bg-surface-subtle dark:border-transparent dark:bg-surface-raised dark:hover:bg-surface-hover",
        // Action tertiaire — texte seulement.
        ghost:
          "text-text-subtitle hover:bg-surface-hover hover:text-text-title dark:text-muted-foreground dark:hover:bg-surface-hover dark:hover:text-ink",
        link:
          "text-brand-text underline-offset-4 hover:underline hover:text-brand-text-strong dark:text-brand",
      },
      size: {
        // Taille neutre : la variante décide de la géométrie.
        none: "",
        default: "h-(--button-h) px-4 has-[>svg]:px-3.5",
        sm: "h-(--button-h) gap-1.5 rounded-lg px-3 has-[>svg]:px-2.5 text-ds-sm",
        lg: "h-(--button-h-lg) rounded-lg px-5 has-[>svg]:px-4",
        // Zone tactile ≥ 44 px, sur tous les écrans.
        icon: "size-(--button-h)",
        "table-icon": "size-(--button-h) max-lg:size-12",
      },
    },
    defaultVariants: { variant: "brand", size: "default" },
  }
)

function Button({ className, variant, size, asChild = false, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button"
  return <Comp data-slot="button" data-size={size ?? "default"} className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }

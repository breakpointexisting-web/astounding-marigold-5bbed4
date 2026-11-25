import { cn } from "@/lib/utils"

/**
 * Squelette unique (phase 3).
 *
 * Fusion de `ui/skeleton.tsx` (API shadcn, `div` + props) et de
 * `cockpit/ck-primitives.tsx: Skeleton` (rendu `.ck-skel`) : UN seul
 * rendu — le motif `.ck-skel` (fond creusé, pulsation d'opacité
 * 1,6 s, jamais de dégradé « shiny »), API shadcn conservée
 * (`className` + `style` + props `div`).
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("ck-skel", className)}
      aria-hidden="true"
      {...props}
    />
  )
}

export { Skeleton }

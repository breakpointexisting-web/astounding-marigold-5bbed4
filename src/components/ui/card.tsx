import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * CARTE — surface tonale posée SUR la feuille.
 *
 * Modèle « feuille » : aucun filet, aucun anneau, aucun biseau. La carte
 * se détache par son TON (`--surface-card`, un palier d'écart avec la
 * feuille), un rayon de 16 px et l'espacement entre cartes (16–20 px) —
 * le ton de la feuille doit rester lisible entre deux tuiles.
 *
 * Les cartes interactives changent UNIQUEMENT de fond au survol
 * (`--surface-card-hover`), en 150 ms.
 */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "bg-surface-card text-card-foreground flex flex-col gap-6 rounded-card",
        "transition-colors duration-150",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-5 sm:px-6 ", className)} {...props} />
}
function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn("leading-none font-bold tracking-tight text-text-title", className)} {...props} />
}
function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-description" className={cn("text-text-faint text-sm", className)} {...props} />
}
function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)} {...props} />
}
function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-5 sm:px-6", className)} {...props} />
}
function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("flex items-center px-5 sm:px-6 ", className)} {...props} />
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent }

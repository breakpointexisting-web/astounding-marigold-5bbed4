import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * CARTE — surface blanche posée sur le canevas chaud.
 *
 * Recette unique du design system (cf. globals.css) : fond blanc, filet
 * `stone-200/60` — plus doux qu'un gris froid — rayon `xl` et ombre de
 * contact très basse `0 1px 2px rgba(16,24,40,0.04)` : la carte « flotte »
 * doucement sur le blanc cassé #F9F8F6 sans jamais le durcir.
 * Le thème sombre conserve ses surfaces dédiées (paliers de ton).
 */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "bg-th-surface text-card-foreground flex flex-col gap-3 rounded-xl border border-stone-200/60 shadow-[0_1px_2px_rgba(16,24,40,0.04)] dark:border-th-line/60 dark:shadow-none dark:bg-surface-card dark:shadow-xs",
        "transition-colors duration-150",
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-header" className={cn("@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-4", className)} {...props} />
}
function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn("leading-none font-bold tracking-tight text-th-ink dark:text-text-title", className)} {...props} />
}
function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-description" className={cn("text-sm text-th-muted dark:text-text-faint", className)} {...props} />
}
function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)} {...props} />
}
function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-4", className)} {...props} />
}
function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("flex items-center px-4", className)} {...props} />
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent }

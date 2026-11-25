"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        // Piste : bg-hover (clair) — aplats, jamais des soulignés.
        // Le sombre conserve sa piste creusée historique.
        "bg-surface-hover dark:bg-surface-raised text-text-subtitle inline-flex h-11 w-fit items-center justify-center rounded-control p-1",
        className
      )}
      {...props}
    />
  )
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        // Onglet actif = pastille blanche bg-surface + encre pleine +
        // font-semibold + ombre légère : TOUJOURS visible sur la piste
        // bg-hover. Le sombre conserve sa pilule surface-sheet historique.
        "data-[state=active]:bg-surface-card data-[state=active]:text-text-title data-[state=active]:font-semibold data-[state=active]:shadow-xs",
        "dark:data-[state=active]:bg-surface-raised dark:data-[state=active]:text-ink dark:data-[state=active]:shadow-none",
        "hover:text-text-title dark:hover:text-ink",
        "focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:outline-none",
        "text-text-subtitle dark:text-muted-foreground inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-sm px-3 py-1 text-[13px] font-medium whitespace-nowrap transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
        "focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-50",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }

"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function Table({ className, containerClassName, ...props }: React.ComponentProps<"table"> & { containerClassName?: string }) {
  return (
    <div
      data-slot="table-container"
      className={cn("relative w-full overflow-x-auto", containerClassName)}
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  )
}

/** En-tête de tableau — bande TONALE ; sous la bande, un unique filet
    stone-100 (la « grille interne » du tableau, version la plus douce de
    l'échelle) sépare les libellés des données. Entre les lignes, la
    séparation reste TONALE (hauteur de ligne + survol) : aucune grille
    lourde, jamais de gris froid. */
function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "[&_tr]:bg-surface-card [&_tr:hover]:bg-surface-card",
        // Grille interne : un filet stone-100 (le plus doux de l'échelle)
        // sous la bande de libellés — jamais de gris froid.
        "[&_tr]:border-b [&_tr]:border-stone-100 dark:[&_tr]:border-surface-card-hover",
        className
      )}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody data-slot="table-body" className={cn(className)} {...props} />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("bg-surface-card font-medium [&>tr:hover]:bg-surface-card", className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        // 48–56 px de haut (posé par les vues) : survol et sélection par
        // simple teinte — la séparation entre lignes reste tonale, elle ne
        // vient jamais d'une grille lourde.
        "hover:bg-surface-card-hover data-[state=selected]:bg-surface-selected transition-colors duration-150",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        // Libellé de colonne : stone-400, 11 px, majuscules, interlettrage
        // large — le repère discret du design system (identique partout).
        "text-stone-400 h-9 px-3 text-left align-middle text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-stone-500 dark:text-text-faint", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}

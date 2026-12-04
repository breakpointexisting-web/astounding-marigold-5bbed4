"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * TABLEAU — composant d'entreprise.
 *
 * · en-tête sur surface subtile (#F1F3F5), libellés 11 px en casse de
 *   phrase, texte secondaire AA (#5D6779) ;
 * · rangées de 52 px, séparées par un filet 1 px (#EFF1F4) ;
 * · survol d'une rangée : surface secondaire, jamais d'ombre ;
 * · colonnes numériques alignées à droite et chiffres tabulaires
 *   (`data-align="end"` sur <TableHead>/<TableCell>).
 * Aucune grille lourde, aucune carte par rangée.
 */
function Table({ className, containerClassName, scrollRegionLabel, stickyHeader, ...props }: React.ComponentProps<"table"> & { containerClassName?: string; scrollRegionLabel?: string; stickyHeader?: boolean }) {
  return (
    <div
      data-slot="table-container"
      className={cn("relative w-full overflow-x-auto overscroll-x-contain", containerClassName)}
      // Région de défilement clavier : quand le tableau déborde, le
      // conteneur est atteignable au clavier (flèches) et nommé.
      tabIndex={scrollRegionLabel ? 0 : undefined}
      role={scrollRegionLabel ? "region" : undefined}
      aria-label={scrollRegionLabel}
    >
      <table
        data-slot="table"
        data-sticky-table={stickyHeader || undefined}
        className={cn("w-full caption-bottom border-collapse text-sm", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        // Bande d'en-tête : surface subtile, un seul filet sous les libellés.
        "[&_tr]:bg-surface-subtle [&_tr:hover]:bg-surface-subtle",
        "[&_tr]:border-b [&_tr]:border-border",
        "dark:[&_tr]:bg-surface-raised dark:[&_tr:hover]:bg-surface-raised dark:[&_tr]:border-line",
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
      className={cn("border-t border-border bg-surface-secondary font-medium [&>tr:hover]:bg-surface-secondary dark:border-line dark:bg-surface-raised", className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        // Rangées : filet subtil, hauteur posée par les cellules.
        "border-b border-separator transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
        "hover:bg-surface-card-hover data-[state=selected]:bg-surface-selected",
        "dark:border-line dark:hover:bg-surface-hover dark:data-[state=selected]:bg-brand-soft",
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
        // Libellés de colonnes : 11 px, casse de phrase (direction
        // phase 2 : sans capitales ni tracking), secondaire AA sur la
        // surface subtile (#5D6779).
        "h-(--control-h) whitespace-nowrap px-(--ui-table-inset) text-start align-middle text-xs font-semibold text-text-subtitle dark:text-muted-foreground",
        "data-[align=end]:text-end data-[align=center]:text-center",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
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
        "h-(--ui-table-row) px-(--ui-table-inset) align-middle text-[length:var(--type-table-size)] text-text-body",
        "data-[align=end]:text-end data-[align=end]:tabular-nums data-[align=center]:text-center",
        "[&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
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
      className={cn("mt-3 h-meta", className)}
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

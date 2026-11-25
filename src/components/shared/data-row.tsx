"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

/* ============================================================
   DATA ROW — ligne de tableau cliquable au clavier (phase 3).
   ------------------------------------------------------------
   Correctif du P0 systémique n° 9 (lignes/cartes « souris
   uniquement », 8 routes, WCAG 2.1.1) : une ligne cliquable est
   AUSSI activable au clavier — `tabIndex={0}`, Entrée / Espace,
   `focus-visible` — et ne repose jamais sur le survol seul.
   Les actions au survol restent un complément, jamais le seul
   chemin ; la sélection multiple est prévue (`aria-selected`).

   Usage : enfant direct d'un `<tbody>` (pattern `TableRow` +
   `asChild`), cellules = `<TableCell>` ; l'activation est
   `onSelect`, la ligne n'est jamais un lien déguisé.
   ============================================================ */

export type DataRowProps = Omit<React.ComponentProps<"tr">, "onSelect"> & {
  /** Activation de la ligne (clic, Entrée, Espace). Absente = ligne non cliquable. */
  onSelect?: () => void;
  /** Ligne sélectionnée (sélection multiple). */
  selected?: boolean;
  /** Rend le composant enfant comme élément racine (Radix `Slot`). */
  asChild?: boolean;
};

export function DataRow({
  onSelect,
  selected = false,
  disabled = false,
  asChild = false,
  className,
  onClick,
  onKeyDown,
  children,
  ...props
}: DataRowProps & { disabled?: boolean }) {
  const interactive = Boolean(onSelect) && !disabled;
  const Comp = asChild ? Slot : "tr";

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTableRowElement>) => {
    onKeyDown?.(event as React.KeyboardEvent<HTMLTableRowElement>);
    if (!interactive || event.defaultPrevented) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect?.();
    }
  };

  return (
    <Comp
      data-slot="data-row"
      data-state={selected ? "selected" : undefined}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? "button" : undefined}
      aria-selected={interactive || selected ? selected : undefined}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        onClick?.(event);
        if (interactive && !event.defaultPrevented) onSelect?.();
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        "border-b border-ck-line/70 transition-colors last:border-b-0",
        interactive && "cursor-pointer hover:bg-ck-hover focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ck-focus",
        selected && "bg-ck-selected",
        disabled && "pointer-events-none opacity-45",
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}

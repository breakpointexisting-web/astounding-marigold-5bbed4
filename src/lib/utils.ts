import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Les tailles DS sont des utilitaires de police, pas des couleurs. Les isoler
// dans leur propre groupe évite que twMerge supprime une couleur de variante
// comme `text-danger` lorsqu'un bouton compact ajoute `text-ds-sm`, tout en
// conservant le cascade avec les tailles Tailwind standard.
const twMerge = extendTailwindMerge<"ds-font-size">({
  extend: {
    classGroups: {
      "ds-font-size": [{
        text: ["ds-xs", "ds-sm", "ds-base", "ds-md", "ds-lg", "ds-xl", "ds-kpi", "ds-hero"],
      }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

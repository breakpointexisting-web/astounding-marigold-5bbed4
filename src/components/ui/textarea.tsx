import * as React from "react"
import { cn } from "@/lib/utils"
import { fieldSurface } from "./appearance"

/**
 * ZONE DE TEXTE — même géométrie et mêmes états que <Input />.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldSurface,
        "flex field-sizing-content min-h-24 w-full px-3 py-2 placeholder:text-[var(--ds-field-placeholder)] placeholder:opacity-100 disabled:pointer-events-none",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

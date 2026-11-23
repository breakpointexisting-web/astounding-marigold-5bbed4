import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * ZONE DE TEXTE — même géométrie et mêmes états que <Input />.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-[84px] w-full rounded-control border border-line-strong bg-surface-card px-3 py-2 text-sm text-ink",
        "shadow-[inset_0_1px_1px_rgba(23,25,28,0.02)]",
        "transition-[border-color,box-shadow,background-color] duration-150 outline-none",
        "placeholder:text-text-muted",
        "hover:border-line-strong",
        "focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20 focus-visible:ring-offset-0",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-secondary disabled:text-text-disabled",
        "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-danger/20",
        "dark:border-th-line-strong dark:bg-th-raised dark:text-th-ink dark:placeholder:text-th-faint dark:hover:border-th-muted dark:focus-visible:border-th-brand-text",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

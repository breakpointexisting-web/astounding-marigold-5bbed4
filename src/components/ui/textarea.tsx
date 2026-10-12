import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-border-strong bg-white px-3 py-2 text-sm shadow-(--shadow-field)",
        "placeholder:text-text-faint",
        "transition-colors duration-150 outline-none",
        "hover:border-border-strong",
        "focus-visible:border-border-focus focus-visible:ring-0",
        "disabled:pointer-events-none disabled:cursor-not-allowed",
        "aria-[invalid=true]:border-border-error aria-[invalid=true]:ring-0",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }

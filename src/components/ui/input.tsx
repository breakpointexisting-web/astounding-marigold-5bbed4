import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-text-faint selection:bg-th-brand/20 selection:text-foreground",
        // Tous les champs partagent les tokens de bordure, fond, ombre et focus.
        "flex h-9 w-full min-w-0 rounded-lg border border-border-strong bg-white px-3 py-1 text-sm shadow-(--shadow-field)",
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

export { Input }

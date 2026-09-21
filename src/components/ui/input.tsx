import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-foreground placeholder:text-muted-foreground/70 selection:bg-brand/20 selection:text-foreground",
        "flex h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-1 text-sm",
        "shadow-xs transition-all duration-150 outline-none",
        "hover:border-foreground/30",
        "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-destructive/15",
        className
      )}
      {...props}
    />
  )
}

export { Input }

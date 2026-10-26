"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          // Toasts = surface de superposition : aplat + ombre douce, jamais
          // de filet (le nom `--normal-border` est imposé par sonner → 0).
          "--normal-bg": "var(--surface-overlay)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "transparent",
          "--border-radius": "1rem",
          "--width": "24rem",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }

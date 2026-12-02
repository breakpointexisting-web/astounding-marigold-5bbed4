// Shared recipes for controls and floating surfaces. Keep product color roles in CSS tokens.
export const fieldSurface =
  "min-w-0 rounded-lg border border-line bg-surface-card text-sm text-ink shadow-none outline-none transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-line-strong focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-secondary disabled:text-text-disabled aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/25 dark:border-line-strong dark:bg-surface-raised dark:text-ink dark:focus-visible:border-brand"

export const floatingSurface =
  "rounded-xl border border-border bg-surface-overlay text-popover-foreground shadow-(--shadow-popover)"

export const menuItemShape = "min-h-9 rounded-lg text-sm"

export const overlayClose =
  "absolute end-3 top-3 inline-flex size-10 items-center justify-center rounded-lg text-text-subtitle transition-colors hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-4"

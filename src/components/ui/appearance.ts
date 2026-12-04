// Shared recipes for controls and floating surfaces. Keep product color roles in CSS tokens.
export const fieldSurface =
  "min-w-0 rounded-lg border border-[var(--ds-field-border)] bg-surface-card text-[length:var(--type-body-size)] text-ink shadow-none outline-none transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-[var(--ds-field-border)] focus-visible:border-[var(--ds-field-border)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-secondary disabled:text-text-disabled aria-invalid:border-danger aria-invalid:ring-2 aria-invalid:ring-danger/25 dark:bg-surface-raised dark:text-ink"

export const floatingSurface =
  "rounded-xl border border-border bg-surface-overlay text-popover-foreground shadow-(--shadow-popover)"

export const menuItemShape = "min-h-9 rounded-lg text-sm"

export const overlayClose =
  "absolute end-3 top-3 inline-flex size-(--ds-touch-min) items-center justify-center rounded-lg text-text-subtitle transition-colors hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-4"

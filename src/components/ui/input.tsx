import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Champs — Design System Premium
 * Surfaces blanches, filet chaud #e8e0d0, focus rouge fin.
 * Typographie Inter 14px, tracking -0.01em, placeholder discret mais lisible.
 * Cibles tactiles ≥ 44px, labels associés, accessibilité clavier.
 */
const base = cn(
  "w-full min-w-0 max-w-full rounded-xl border border-input bg-white px-3.5 py-2.5 text-[14px] text-foreground",
  "placeholder:text-foreground-faint/70 shadow-[inset_0_1px_0_rgba(26,24,21,0.02)]",
  "transition-all duration-200 ease-out outline-none",
  "hover:border-border-strong-2",
  "focus:border-red/50 focus:ring-[3px] focus:ring-red/10",
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-surface-muted",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger/10"
);

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(base, "h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(base, "min-h-[110px] py-3", className)} {...props} />;
}

export function Select({
  className,
  selectClassName,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { selectClassName?: string }) {
  return (
    <span className={cn("relative block min-w-0", className)}>
      <select
        className={cn(base, "h-11 cursor-pointer appearance-none truncate pe-10", selectClassName)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute end-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-faint"
      />
    </span>
  );
}

export function FieldLabel({
  className,
  required,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean }) {
  return (
    <label
      className={cn(
        "mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-foreground-soft",
        className
      )}
      {...props}
    >
      {props.children}
      {required && (
        <span className="ms-1 text-red" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

"use client";

import { useEffect, type ReactElement, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";

interface FilterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  title: string;
  children: ReactNode;
  onReset: () => void;
  resetLabel?: string;
  applyLabel?: string;
  closeLabel?: string;
  dir?: "ltr" | "rtl";
}

/**
 * Feuille de filtres mobile : les champs restent contrôlés par la page.
 * Appliquer ne crée pas d'état intermédiaire et ferme seulement la feuille.
 * Radix gère le voile, Échap, le focus piégé et le retour au déclencheur.
 */
export function FilterSheet({
  open,
  onOpenChange,
  trigger,
  title,
  children,
  onReset,
  resetLabel = "Réinitialiser",
  applyLabel = "Appliquer",
  closeLabel = "Fermer",
  dir = "ltr",
}: FilterSheetProps) {
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) onOpenChange(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [open, onOpenChange]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          data-slot="filter-sheet-overlay"
          className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-[var(--ck-dur-2)] [--tw-ease:var(--ck-ease)] lg:hidden"
        />
        <DialogPrimitive.Content
          data-slot="filter-sheet-content"
          aria-describedby={undefined}
          dir={dir}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-3xl border-t border-ck-line bg-ck-surface font-sans text-ck-ink tabular-nums outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom duration-[var(--ck-dur-2)] [--tw-ease:var(--ck-ease)] lg:hidden"
        >
          <div className="shrink-0 px-4 pt-3">
            <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-ck-line" />
            <div className="mt-2 flex items-center justify-between gap-3">
              <DialogPrimitive.Title className="text-base font-semibold text-ck-ink">
                {title}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  aria-label={closeLabel}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-ck-muted hover:bg-ck-hover focus-visible:ring-2 focus-visible:ring-ck-brand-ink focus-visible:outline-none"
                >
                  <AppIcon name="close" size="sm" />
                </button>
              </DialogPrimitive.Close>
            </div>
          </div>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-5 pt-2">
            {children}
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-ck-line px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <Button
              type="button"
              variant="outline"
              onClick={onReset}
              className="h-11 rounded-xl border border-ck-line bg-ck-surface text-ck-ink hover:bg-ck-hover"
            >
              {resetLabel}
            </Button>
            <DialogPrimitive.Close asChild>
              <Button
                type="button"
                variant="brand"
                className="h-11 rounded-xl"
              >
                {applyLabel}
              </Button>
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

import * as React from "react";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { cn } from "@/lib/utils";

/**
 * État vide unique (phase 3).
 *
 * Fusion de `shared/empty-state.tsx` (API `description`, utilisée par
 * 10 vues) et de `cockpit/ck-primitives.tsx: EmptyState` (API `hint` +
 * `compact`, utilisée par le cockpit) : UN seul rendu — bordure en
 * pointillés, icône 16 px en pastille neutre, titre + texte utile +
 * action optionnelle. Le rendu Carte de l'ancienne version partagée
 * disparaît (il créait des cartes dans des cartes, interdit par la
 * direction « Le registre ») ; les sites d'appel des vues gardent
 * la même API (`icon`, `title`, `description`, `action`).
 */
export function EmptyState({
  icon = "check",
  title,
  description,
  hint,
  action,
  compact = false,
  className,
}: {
  icon?: AppIconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Alias cockpit de `description`. */
  hint?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  const text = description ?? hint;
  return (
    <div
      className={cn(
        "dispatch-empty flex flex-col items-center justify-center rounded-ck-md border border-dashed border-ds-line text-center",
        compact ? "gap-1 px-4 py-6" : "gap-1.5 px-6 py-10",
        className,
      )}
    >
      <span className="dispatch-empty-icon mb-1 flex size-8 items-center justify-center rounded-full bg-ds-sunken text-ds-subtle">
        <AppIcon name={icon} size="sm" />
      </span>
      <p className="text-ds-sm font-medium text-ds-ink">{title}</p>
      {text ? <p className="max-w-[42ch] text-ds-xs leading-5 text-ds-subtle">{text}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

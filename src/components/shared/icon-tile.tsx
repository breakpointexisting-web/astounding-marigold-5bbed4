"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AppIcon, AppIconPill, type AppIconName } from "@/components/shared/app-icon";
import type { IconTone } from "@/lib/icon-tokens";

/* ============================================================
   Tons sémantiques partagés — une seule grammaire pour les
   badges (StatusBadge), les pastilles d'icône (IndicatorIcon)
   et les tuiles (IconTile).

   ⚠️ Les couleurs ne vivent QUE dans src/lib/icon-tokens.ts.
   `StatusTone` reste le vocabulaire historique des badges ; les
   icônes, elles, sont normalisées vers les 6 tons officiels par
   `resolveTone()`.
   ============================================================ */

export type StatusTone =
  | "success"
  | "info"
  | "warning"
  | "amber"
  | "danger"
  | "neutral"
  | "teal"
  | "violet"
  | "admin"
  | "brand";

/* ============================================================
   ICON TILE — pastille arrondie 36–40 px, fond teinté du ton
   sémantique, icône 20 px en currentColor.
   À utiliser pour les KPI, les sections, les alertes et les
   actions. Délègue entièrement à <AppIconPill />.
   ============================================================ */

export function IconTile({
  name,
  tone = "neutral",
  className,
}: {
  name: AppIconName;
  tone?: StatusTone | IconTone;
  className?: string;
}) {
  return <AppIconPill name={name} tone={tone} pill="lg" className={className} />;
}

/* ============================================================
   INDICATEUR — petite icône colorée avec aria-label.
   Règle « 2 badges max par ligne » : les indicateurs
   secondaires (nouveau, signature, paiement) deviennent des
   icônes, jamais la couleur seule.
   ============================================================ */

export function IndicatorIcon({
  name,
  label,
  tone = "neutral",
  className,
}: {
  name: AppIconName;
  label: string;
  tone?: StatusTone | IconTone;
  className?: string;
}) {
  return <AppIcon name={name} tone={tone} size="sm" label={label} className={className} />;
}

/* ============================================================
   Couleur d'avatar douce et stable par client (6 teintes).
   Le hash du nom garantit la stabilité d'un écran à l'autre.
   ============================================================ */

export function avatarTintClass(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return `avatar-tint-${hash % 6}`;
}

/* ============================================================
   PEEK LIST — 3 éléments maximum, puis « Voir tout ».
   Règle mobile : aucun défilement interne à l'intérieur d'une
   carte ; la feuille / la page défile, jamais la liste.
   ============================================================ */

export function PeekList<T>({
  items,
  limit = 3,
  children,
  className,
}: {
  items: T[];
  limit?: number;
  children: (item: T, index: number) => React.ReactNode;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, limit);
  return (
    <div className={cn("space-y-2", className)}>
      {shown.map((item, i) => children(item, i))}
      {items.length > limit && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full gap-1 text-xs text-[#475569] hover:text-[#0F172A]"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? "Réduire" : `Voir tout (${items.length})`}
          <AppIcon name="chevron-right" size="sm" className={cn("transition-transform", expanded && "rotate-90")} />
        </Button>
      )}
    </div>
  );
}

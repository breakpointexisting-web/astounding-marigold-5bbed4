"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* ============================================================
   Tons sémantiques partagés — une seule grammaire pour les
   badges (StatusBadge), les pastilles d'icône (IndicatorIcon)
   et les tuiles (IconTile).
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
   ICON TILE — carré arrondi 40 px, fond teinté de la couleur
   sémantique, icône 20 px de la couleur correspondante.
   À utiliser pour les KPI, les sections, les alertes et les
   actions (styles .icon-tile-* dans globals.css).
   ============================================================ */

export function IconTile({
  icon: Icon,
  tone = "neutral",
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span className={cn("icon-tile", `icon-tile-tone-${tone}`, className)} aria-hidden="true">
      <Icon />
    </span>
  );
}

/* ============================================================
   INDICATEUR — petite icône colorée avec aria-label.
   Règle « 2 badges max par ligne » : les indicateurs
   secondaires (nouveau, signature, paiement) deviennent des
   icônes, jamais la couleur seule.
   ============================================================ */

export function IndicatorIcon({
  icon: Icon,
  label,
  tone = "neutral",
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span
      className={cn("indicator-dot", `indicator-tone-${tone}`, className)}
      role="img"
      aria-label={label}
      title={label}
    >
      <Icon />
    </span>
  );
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
          className="w-full gap-1 text-xs text-muted-foreground"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? "Réduire" : `Voir tout (${items.length})`}
          <ChevronRight className={cn("h-3 w-3 transition-transform", expanded && "rotate-90")} />
        </Button>
      )}
    </div>
  );
}

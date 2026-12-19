"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import {
  RESERVATION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHOD,
  MAINTENANCE_TYPES,
  MAINTENANCE_FAMILY_TONE,
  type MaintenanceFamily,
} from "@/lib/constants";
import type { StatusTone } from "@/components/shared/icon-tile";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { useI18n } from "@/lib/i18n";

const statusIcons: Record<string, AppIconName> = {
  success: "success",
  available: "available",
  info: "info",
  warning: "warning",
  amber: "warning",
  danger: "danger",
  neutral: "info",
  slate: "info",
  teal: "info",
  violet: "deadline",
  admin: "security",
  brand: "info",
};

function StatusIcon({ tone, icon }: { tone: string; icon?: AppIconName }) {
  const name = icon ?? statusIcons[tone.replace(/^tone-/, "")] ?? "info";
  return <AppIcon name={name} size="sm" style={{ width: "var(--type-label-size)", height: "var(--type-label-size)" }} />;
}

/* ============================================================
   STATUS BADGE — composant unique de statut (phase 3).
   ------------------------------------------------------------
   Fusion de `shared/badges.tsx: StatusBadge/StatusChip` et de
   `cockpit/ck-primitives.tsx: StatusBadge` : UN seul mapping
   statut → (couleur + point + libellé), UN seul rendu
   (pastille `status-chip` + point, jamais la couleur seule).

   Les deux tailles historiques ont convergé : le rendu partagé
   (~20 px, 11 px/600) et le `sm` cockpit (h-5, 13 px) sont
   visuellement équivalents — la prop `size` est conservée pour
   la compatibilité des sites d'appel, sans variante visuelle.
   Les wrappers métier ci-dessous survivent comme fines
   correspondances domaine → StatusBadge unique.

   Mapping sémantique (cf. constants.ts) :
     Vert   : Confirmée, Payée, Contrat signé, Disponible, KYC vérifié
     Bleu   : En cours, Loué
     Orange : En attente, Signature attendue, KYC en attente, Retour imminent
     Rouge  : Impayée, En retard, Blacklisté, Maintenance en retard
     Gris   : Terminée, Annulée
   ============================================================ */

export function StatusBadge({
  tone,
  label,
  children,
  dot = true,
  icon,
  size = "sm",
  className,
}: {
  tone: StatusTone;
  label?: string;
  children?: React.ReactNode;
  dot?: boolean;
  icon?: AppIconName;
  className?: string;
  /** Conservée pour compatibilité (cockpit) — les deux tailles ont convergé. */
  size?: "sm" | "md";
}) {
  void size;
  return (
    <span className={cn("status-chip h-badge", `tone-${tone}`, className)}>
      {dot && !icon && <span className="status-dot" aria-hidden="true" />}
      <StatusIcon tone={tone} icon={icon} />
      {label ?? children}
    </span>
  );
}

/* Compatibilité : les vues existantes appellent StatusChip avec un
   tone déjà résolu ("tone-success", …) — même rendu que StatusBadge. */
export function StatusChip({
  tone,
  label,
  dot = true,
  icon,
  className,
}: {
  tone: string;
  label: string;
  dot?: boolean;
  icon?: AppIconName;
  className?: string;
}) {
  return (
    <span className={cn("status-chip h-badge", tone, className)}>
      {dot && !icon && <span className="status-dot" aria-hidden="true" />}
      <StatusIcon tone={tone} icon={icon} />
      {label}
    </span>
  );
}

export function ReservationStatusBadge({ status }: { status: keyof typeof RESERVATION_STATUS }) {
  const { t } = useI18n();
  const s = RESERVATION_STATUS[status];
  if (!s) return null;
  return <StatusBadge tone={s.color.replace("tone-", "") as StatusTone} label={t(`rstatus.${status}`)} />;
}

export function PaymentStatusBadge({ status }: { status: keyof typeof PAYMENT_STATUS }) {
  const { t } = useI18n();
  const s = PAYMENT_STATUS[status];
  if (!s) return null;
  return <StatusBadge tone={s.color.replace("tone-", "") as StatusTone} label={t(`payment.${status}`)} dot={status === "unpaid"} />;
}

export function PaymentMethodBadge({ method }: { method?: keyof typeof PAYMENT_METHOD | null }) {
  const { t } = useI18n();
  if (!method) return <span className="h-meta">—</span>;
  return (
    <span className="status-chip h-badge tone-neutral">
      {Object.hasOwn(PAYMENT_METHOD, method) ? t(`payment_method.${method}`) : method}
    </span>
  );
}

/* Type d'intervention de maintenance — icône + libellé + ton de famille.
   Le nom d'icône vient de MAINTENANCE_TYPES (constants.ts) et pointe
   directement sur le registre sémantique : un type = une icône, partout. */
export function MaintenanceTypeChip({ type, className }: { type: string; className?: string }) {
  const { t: translateLabel } = useI18n();
  const t = MAINTENANCE_TYPES[type as keyof typeof MAINTENANCE_TYPES];
  if (!t) return null;
  const tone = MAINTENANCE_FAMILY_TONE[t.family as MaintenanceFamily];
  return (
    <span className={cn("status-chip h-badge maintenance-type-chip", tone, className)}>
      <AppIcon name={(t.icon as AppIconName) ?? "maintenance"} size="sm" />
      {translateLabel(`maintenance_type.${type}`)}
    </span>
  );
}

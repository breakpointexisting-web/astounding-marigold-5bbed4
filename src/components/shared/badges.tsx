"use client";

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
import {
  Droplet,
  FlaskConical,
  Disc,
  Disc3,
  ClipboardCheck,
  ShieldCheck,
  Receipt,
  Wrench,
  Settings,
} from "lucide-react";

/* ============================================================
   STATUS BADGE — composant unique de statut.
   Toujours : pastille (point) + texte, jamais la couleur seule.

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
  dot = true,
  icon: Icon,
  className,
}: {
  tone: StatusTone;
  label: string;
  dot?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <span className={cn("status-chip h-badge", `tone-${tone}`, className)}>
      {Icon ? <Icon className="h-3 w-3 shrink-0" /> : dot ? <span className="status-dot" /> : null}
      {label}
    </span>
  );
}

/* Compatibilité : les vues existantes appellent StatusChip avec un
   tone déjà résolu ("tone-success", …) — même rendu que StatusBadge. */
export function StatusChip({
  tone,
  label,
  dot = true,
  icon: Icon,
  className,
}: {
  tone: string;
  label: string;
  dot?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <span className={cn("status-chip h-badge", tone, className)}>
      {Icon ? <Icon className="h-3 w-3 shrink-0" /> : dot ? <span className="status-dot" /> : null}
      {label}
    </span>
  );
}

export function ReservationStatusBadge({ status }: { status: keyof typeof RESERVATION_STATUS }) {
  const s = RESERVATION_STATUS[status];
  if (!s) return null;
  return <StatusBadge tone={s.color.replace("tone-", "") as StatusTone} label={s.label} />;
}

export function PaymentStatusBadge({ status }: { status: keyof typeof PAYMENT_STATUS }) {
  const s = PAYMENT_STATUS[status];
  if (!s) return null;
  return <StatusBadge tone={s.color.replace("tone-", "") as StatusTone} label={s.label} dot={status === "unpaid"} />;
}

export function PaymentMethodBadge({ method }: { method?: keyof typeof PAYMENT_METHOD | null }) {
  if (!method) return <span className="h-meta">—</span>;
  return (
    <span className="status-chip h-badge tone-neutral">
      {PAYMENT_METHOD[method]}
    </span>
  );
}

/* Type d'intervention de maintenance — icône + libellé + ton de famille
   (mécanique neutre · entretien bleu · administratif violet). */
const FAMILY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Droplet,
  FlaskConical,
  Disc,
  Disc3,
  ClipboardCheck,
  ShieldCheck,
  Receipt,
  Wrench,
  Settings,
};

export function MaintenanceTypeChip({ type, className }: { type: string; className?: string }) {
  const t = MAINTENANCE_TYPES[type as keyof typeof MAINTENANCE_TYPES];
  if (!t) return null;
  const Icon = FAMILY_ICONS[t.icon] || Wrench;
  const tone = MAINTENANCE_FAMILY_TONE[t.family as MaintenanceFamily];
  return (
    <span className={cn("status-chip h-badge", tone, className)}>
      <Icon className="h-3 w-3 shrink-0" />
      {t.label}
    </span>
  );
}

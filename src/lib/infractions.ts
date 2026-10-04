// =============================================================================
// Module « Infractions » — règles métier centralisées.
//
// Fichier strictement ADDITIF : il ne modifie aucun module existant.
// Les statuts sont des chaînes (convention du schéma existant :
// `status String` + commentaire), la source de vérité est ici.
// =============================================================================

import { randomBytes } from "crypto";

// ----------------------------- Statuts Infraction ---------------------------

export const INFRACTION_STATUSES = [
  "NEW",
  "DRIVER_IDENTIFICATION",
  "TASRIH_PENDING",
  "TASRIH_DECLARED",
  "IN_REVIEW",
  "CONTESTED",
  "PAYMENT_PENDING",
  "PAID",
  "CLOSED",
  "CANCELLED",
] as const;

export type InfractionStatus = (typeof INFRACTION_STATUSES)[number];

export const INFRACTION_STATUS_LABELS: Record<InfractionStatus, string> = {
  NEW: "Nouvelle",
  DRIVER_IDENTIFICATION: "Conducteur à identifier",
  TASRIH_PENDING: "Déclaration Tasrih en attente",
  TASRIH_DECLARED: "Conducteur déclaré",
  IN_REVIEW: "En cours de traitement",
  CONTESTED: "Réclamation",
  PAYMENT_PENDING: "Paiement en attente",
  PAID: "Payée",
  CLOSED: "Clôturée",
  CANCELLED: "Annulée",
};

/** Couleur de badge (classes du design system existant). */
export const INFRACTION_STATUS_COLORS: Record<InfractionStatus, string> = {
  NEW: "bg-warning-bg dark:bg-warning/15 text-warning",
  DRIVER_IDENTIFICATION: "bg-warning-bg dark:bg-warning/15 text-warning",
  TASRIH_PENDING: "bg-info/10 text-info",
  TASRIH_DECLARED: "bg-info/10 text-info",
  IN_REVIEW: "bg-info/10 text-info",
  CONTESTED: "bg-destructive/15 text-destructive",
  PAYMENT_PENDING: "bg-warning-bg dark:bg-warning/15 text-warning",
  PAID: "bg-success/10 text-success",
  CLOSED: "bg-muted text-muted-foreground",
  CANCELLED: "bg-muted text-muted-foreground",
};

/**
 * Transitions autorisées. Les statuts « finaux » (CLOSED, CANCELLED)
 * n'acceptent aucune transition.
 */
export const INFRACTION_TRANSITIONS: Record<InfractionStatus, InfractionStatus[]> = {
  NEW: ["DRIVER_IDENTIFICATION", "TASRIH_PENDING", "TASRIH_DECLARED", "IN_REVIEW", "CANCELLED"],
  DRIVER_IDENTIFICATION: ["TASRIH_PENDING", "TASRIH_DECLARED", "IN_REVIEW", "CANCELLED"],
  TASRIH_PENDING: ["TASRIH_DECLARED", "IN_REVIEW", "CONTESTED", "CANCELLED"],
  TASRIH_DECLARED: ["IN_REVIEW", "CONTESTED", "CANCELLED"],
  IN_REVIEW: ["PAYMENT_PENDING", "CONTESTED", "CANCELLED"],
  CONTESTED: ["IN_REVIEW", "PAYMENT_PENDING", "CLOSED", "CANCELLED"],
  PAYMENT_PENDING: ["PAID", "CONTESTED", "CANCELLED"],
  PAID: ["CLOSED"],
  CLOSED: [],
  CANCELLED: [],
};

export function isInfractionStatus(value: string): value is InfractionStatus {
  return (INFRACTION_STATUSES as readonly string[]).includes(value);
}

export function canTransition(from: string, to: string): boolean {
  if (!isInfractionStatus(from) || !isInfractionStatus(to)) return false;
  return INFRACTION_TRANSITIONS[from].includes(to);
}

/** Un dossier « nécessite une action » tant qu'il n'est pas clos/annulé/payé. */
export function needsAction(status: string): boolean {
  return (
    isInfractionStatus(status) &&
    !["CLOSED", "CANCELLED", "PAID"].includes(status)
  );
}

// ------------------------------ Statuts Tasrih ------------------------------

export const TASRIH_STATUSES = [
  "NOT_REQUIRED",
  "PENDING",
  "PREPARED",
  "DECLARED",
  "FAILED",
  "CANCELLED",
] as const;

export type TasrihStatus = (typeof TASRIH_STATUSES)[number];

export const TASRIH_STATUS_LABELS: Record<TasrihStatus, string> = {
  NOT_REQUIRED: "Non requise",
  PENDING: "En attente",
  PREPARED: "Données préparées",
  DECLARED: "Déclarée",
  FAILED: "Échec",
  CANCELLED: "Annulée",
};

export const TASRIH_STATUS_COLORS: Record<TasrihStatus, string> = {
  NOT_REQUIRED: "bg-muted text-muted-foreground",
  PENDING: "bg-warning-bg dark:bg-warning/15 text-warning",
  PREPARED: "bg-info/10 text-info",
  DECLARED: "bg-success/10 text-success",
  FAILED: "bg-destructive/15 text-destructive",
  CANCELLED: "bg-muted text-muted-foreground",
};

export function isTasrihStatus(value: string): value is TasrihStatus {
  return (TASRIH_STATUSES as readonly string[]).includes(value);
}

// ------------------------------ Types d'infraction --------------------------

export const INFRACTION_TYPES = [
  "speeding",
  "red_light",
  "parking",
  "accident",
  "overload",
  "document",
  "other",
] as const;

export type InfractionType = (typeof INFRACTION_TYPES)[number];

export const INFRACTION_TYPE_LABELS: Record<InfractionType, string> = {
  speeding: "Excès de vitesse",
  red_light: "Feu rouge",
  parking: "Stationnement",
  accident: "Accident",
  overload: "Surcharge",
  document: "Document / assurance",
  other: "Autre",
};

export function isInfractionType(value: string): value is InfractionType {
  return (INFRACTION_TYPES as readonly string[]).includes(value);
}

// ------------------------------ Documents -----------------------------------

export const INFRACTION_DOC_TYPES = [
  "NOTICE",
  "TASRIH_PROOF",
  "PAYMENT_PROOF",
  "CONTESTATION",
  "OTHER",
] as const;

export type InfractionDocType = (typeof INFRACTION_DOC_TYPES)[number];

export const INFRACTION_DOC_TYPE_LABELS: Record<InfractionDocType, string> = {
  NOTICE: "Avis de contravention",
  TASRIH_PROOF: "Preuve de déclaration Tasrih",
  PAYMENT_PROOF: "Preuve de paiement",
  CONTESTATION: "Document de contestation",
  OTHER: "Autre",
};

// ------------------------------ Références ----------------------------------

/**
 * Référence unique d'infraction : INF-AAAA-XXXXXX (même convention que
 * les réservations : suffixe hex 24 bits, collision quasi impossible,
 * la contrainte unique en base reste la garantie finale).
 */
export function generateInfractionReference(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `INF-${year}-${suffix}`;
}

// ------------------------------ Paiement ------------------------------------

/**
 * Récapitulatif de paiement — les montants restent ceux du dossier
 * (rattachés au module financier existant, pas de 2ᵉ comptabilité).
 */
export function paymentSummary(
  amount: number,
  amountPaid: number
): { total: number; paid: number; remaining: number; fullyPaid: boolean } {
  const total = Math.max(0, amount || 0);
  const paid = Math.min(Math.max(0, amountPaid || 0), total);
  return { total, paid, remaining: total - paid, fullyPaid: total > 0 && paid >= total };
}

// ------------------------------ Permissions fines ---------------------------

/**
 * Actions fines du module. La visibilité de la page elle-même passe par
 * `canAccess(role, "infractions")` (permissions.ts, non modifié ici).
 *
 * - admin : tout.
 * - agent : travail opérationnel courant (créer, éditer, statuts, tasrih,
 *   documents, contrat) — pas de paiement ni de clôture/annulation.
 * - comptable : paiement uniquement (rattachement au module financier).
 */
export type InfractionAction =
  | "create"
  | "edit"
  | "changeStatus"
  | "confirmContract"
  | "prepareTasrih"
  | "declareTasrih"
  | "uploadDocument"
  | "recordPayment"
  | "close"
  | "cancel";

const ROLE_ACTIONS: Record<string, InfractionAction[]> = {
  admin: [
    "create",
    "edit",
    "changeStatus",
    "confirmContract",
    "prepareTasrih",
    "declareTasrih",
    "uploadDocument",
    "recordPayment",
    "close",
    "cancel",
  ],
  agent: [
    "create",
    "edit",
    "changeStatus",
    "confirmContract",
    "prepareTasrih",
    "declareTasrih",
    "uploadDocument",
  ],
  comptable: ["recordPayment"],
};

export function canInfraction(role: string, action: InfractionAction): boolean {
  return (ROLE_ACTIONS[role] || []).includes(action);
}

// ------------------------------ Détection de contrat ------------------------

export interface ContractMatch {
  /** Contrat unique recouvrant la date d'infraction (auto-assignable). */
  single: string | null; // reservationId
  /** Tous les contrats candidats (pour confirmation manuelle si > 1). */
  candidates: {
    id: string;
    reference: string;
    startDate: Date;
    endDate: Date;
  }[];
}

/**
 * Détection du contrat : réservations du véhicule dont la période recouvre
 * la date de l'infraction.
 *
 * Règle impérative : AUCUNE auto-attribution s'il y a plusieurs
 * correspondances — c'est l'utilisateur qui choisit (« Correspondance à
 * confirmer »).
 */
export function findMatchingContracts(
  reservations: { id: string; reference: string; startDate: Date; endDate: Date }[],
  offenseDate: Date
): ContractMatch {
  const date = new Date(offenseDate);
  const candidates = reservations
    .filter((r) => {
      const start = new Date(r.startDate);
      const end = new Date(r.endDate);
      return date >= start && date <= end;
    })
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

  return {
    single: candidates.length === 1 ? candidates[0].id : null,
    candidates: candidates.map((r) => ({
      id: r.id,
      reference: r.reference,
      startDate: r.startDate,
      endDate: r.endDate,
    })),
  };
}

// ------------------------------ Aides d'affichage ---------------------------

/** Noms d'affichage des clients (individu ou société). */
export function clientDisplayName(c: {
  type?: string;
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
} | null | undefined): string {
  if (!c) return "—";
  if (c.type === "company" && c.companyName) return c.companyName;
  return [c.firstName, c.lastName].filter(Boolean).join(" ") || "—";
}

/** Véhicule lisible : « Renault Clio (12345-A-6) ». */
export function vehicleLabel(v: {
  brand?: string | null;
  model?: string | null;
  plate?: string | null;
} | null | undefined): string {
  if (!v) return "—";
  const base = [v.brand, v.model].filter(Boolean).join(" ");
  return v.plate ? `${base} · ${v.plate}` : base || "—";
}

import { clientPortalAddress, resolveClientIdentity, type ClientTasrihProfile } from "./client-profile";
// =============================================================================
// Tasrih Saeq — « Déclaration préalable » (Phase 1)
//
// Règles du guide officiel NARSA appliquées ici :
//  - Le portail est 100% MANUEL : aucune API, aucun scraping, aucun
//    identifiant du portail stocké ou demandé par l'application. Le code de
//    validation envoyé par email par le portail n'est JAMAIS manipulé ici.
//  - La déclaration préalable se fait dès que le client récupère le véhicule,
//    AVANT toute infraction.
//  - Les statuts ci-dessous sont confirmés MANUELLEMENT par l'utilisateur :
//    ils reflètent ce que l'utilisateur a vu sur le portail, ils ne sont pas
//    synchronisés (cf. UNSYNCED_NOTICE).
//  - Aucun délai légal n'est codé en dur : la fenêtre « Nécessite votre
//    attention » est un paramètre configurable (TasrihSettings).
//
// Fichier strictement ADDITIF : il ne modifie pas le module infractions
// existant (src/lib/infractions.ts, src/lib/tasrih/index.ts).
// =============================================================================

import { portalPlate } from "@/lib/tasrih/vehicles";

/** Portail officiel — lien exact, ouvert manuellement par l'utilisateur. */
export const TASRIH_PORTAL_URL =
  "https://tasrih-saeq.narsa.gov.ma/InfractionPro/login";

/** Contact officiel NARSA pour le portail Tasrih-Saeq. */
export const TASRIH_CONTACT_EMAIL = "tasrih-saeq@narsa.gov.ma";

/** Valeurs par défaut des paramètres configurables (table TasrihSettings). */
export const TASRIH_DEFAULT_SETTINGS = {
  portalUrl: TASRIH_PORTAL_URL,
  contactEmail: TASRIH_CONTACT_EMAIL,
  /** Fenêtre de la section « Nécessite votre attention » (heures). */
  attentionWindowHours: 24,
  /** Taille max du PDF de déclaration conducteur (Mo) — utilisé en phase 2. */
  driverDeclarationMaxMb: 2,
  /**
   * Phase 3 — documents. documentRetentionDays : NULL = aucune durée
   * imposée (AUCUNE durée légale de conservation n'est inventée).
   */
  documentRetentionDays: null as number | null,
  /** Phase 3 — taille max d'un fichier téléversé (Mo). */
  maxFileMb: 10,
  /** Phase 3 — taille max du dossier PDF unique (Mo), reprise du guide. */
  maxBundleMb: 2,
  /** Aucun type légal confirmé : note libre facultative. */
  preDeclarationDocNote: null as string | null,
};

/**
 * Libellé affiché partout où un statut est présenté : l'application ne
 * dialogue jamais avec le portail.
 */
export const TASRIH_UNSYNCED_NOTICE =
  "Statut confirmé par vous, non synchronisé avec le portail";

export const TASRIH_UNSYNCED_NOTICE_AR =
  "الحالة مؤكدة من طرفكم، غير متزامنة مع البوابة";

// ------------------------------- Statuts ------------------------------------

export const PRE_DECLARATION_STATUSES = [
  "A_DECLARER",
  "EN_ATTENTE_TRANSMISSION",
  "ACTIVE",
  "REJETEE",
  "CLOTUREE",
  "ANNULEE",
] as const;

export type PreDeclarationStatus = (typeof PRE_DECLARATION_STATUSES)[number];

/** Libellés FR — « En attente de transmission », « Active », « Clôturée »,
 *  « Rejetée » sont les libellés du portail ; « À déclarer » et « Annulée »
 *  sont internes à l'application. */
export const PRE_DECLARATION_STATUS_LABELS: Record<PreDeclarationStatus, string> = {
  A_DECLARER: "À déclarer",
  EN_ATTENTE_TRANSMISSION: "En attente de transmission",
  ACTIVE: "Active",
  REJETEE: "Rejetée",
  CLOTUREE: "Clôturée",
  ANNULEE: "Annulée",
};

export const PRE_DECLARATION_STATUS_LABELS_AR: Record<PreDeclarationStatus, string> = {
  A_DECLARER: "في انتظار التصريح",
  EN_ATTENTE_TRANSMISSION: "في انتظار الإرسال",
  ACTIVE: "نشط",
  REJETEE: "مرفوض",
  CLOTUREE: "مغلق",
  ANNULEE: "ملغى",
};

/**
 * Couleurs du design system existant (mêmes tokens que les infractions).
 * Sémantique retenue pour le portail :
 *   bleu   « À déclarer »               — information, rien n'est encore parti
 *   ambre « En attente de transmission » — action en cours, à surveiller
 *   vert   « Active »                    — la période est réellement couverte
 *   rouge  « Rejetée »                   — anomalie à corriger
 *   gris   « Clôturée » / « Annulée »    — dossier sans suite
 */
export const PRE_DECLARATION_STATUS_COLORS: Record<PreDeclarationStatus, string> = {
  A_DECLARER: "bg-info-bg dark:bg-info/15 text-info",
  EN_ATTENTE_TRANSMISSION: "bg-warning-bg dark:bg-warning/15 text-warning",
  ACTIVE: "bg-success/10 text-success",
  REJETEE: "bg-destructive/15 text-destructive",
  CLOTUREE: "bg-muted text-muted-foreground",
  ANNULEE: "bg-muted text-muted-foreground",
};

/**
 * Transitions manuelles autorisées. Le portail va :
 *   En attente de transmission (modifiable) → Active → Clôturée
 *   Rejetée (modifiable, avec motif) → peut repartir en attente de transmission.
 */
export const PRE_DECLARATION_TRANSITIONS: Record<PreDeclarationStatus, PreDeclarationStatus[]> = {
  A_DECLARER: ["EN_ATTENTE_TRANSMISSION", "ACTIVE", "ANNULEE"],
  EN_ATTENTE_TRANSMISSION: ["ACTIVE", "REJETEE", "CLOTUREE", "ANNULEE"],
  ACTIVE: ["CLOTUREE", "REJETEE", "ANNULEE"],
  REJETEE: ["EN_ATTENTE_TRANSMISSION", "ACTIVE", "ANNULEE"],
  CLOTUREE: [],
  ANNULEE: [],
};

export function isPreDeclarationStatus(value: string): value is PreDeclarationStatus {
  return (PRE_DECLARATION_STATUSES as readonly string[]).includes(value);
}

export function canPreDeclarationTransition(from: string, to: string): boolean {
  if (!isPreDeclarationStatus(from) || !isPreDeclarationStatus(to)) return false;
  return PRE_DECLARATION_TRANSITIONS[from].includes(to);
}

/** Le motif est OBLIGATOIRE pour un passage en « Rejetée ». */
export function requiresReason(to: string): boolean {
  return to === "REJETEE";
}

/** Statuts « ouverts » (la déclaration demande encore un suivi). */
export function isOpenStatus(status: string): boolean {
  return isPreDeclarationStatus(status) && !["CLOTUREE", "ANNULEE"].includes(status);
}

/** Seule une déclaration ACTIVE couvre réellement la période sur le portail. */
export function isCoveringStatus(status: string): boolean {
  return status === "ACTIVE";
}

// ----------------------------- Permissions ----------------------------------

export type PreDeclarationAction =
  | "view"
  | "create"
  | "edit"
  | "changeStatus"
  | "cancel";

const ROLE_ACTIONS: Record<string, PreDeclarationAction[]> = {
  admin: ["view", "create", "edit", "changeStatus", "cancel"],
  agent: ["view", "create", "edit", "changeStatus"],
  comptable: ["view"],
};

export function canPreDeclaration(role: string, action: PreDeclarationAction): boolean {
  return (ROLE_ACTIONS[role] || []).includes(action);
}

// ------------------------------- Snapshot -----------------------------------

/**
 * Données exactes utilisées pour la saisie manuelle sur le portail, figées
 * au moment de la déclaration (traçabilité : on saura toujours ce qui a été
 * saisi, même si le client ou la réservation change ensuite).
 *
 * Champs conformes au guide : période, plaque, déclaré (personne physique ou
 * morale). Aucun identifiant de portail, aucun code de validation.
 */
export interface PreDeclarationSnapshot extends Partial<ReturnType<typeof clientPortalAddress>> {
  periodStart: string; // ISO
  periodEnd: string; // ISO
  plate: string;
  /**
   * Plaque au FORMAT DU PORTAIL « numéro - lettre arabe - préfecture »
   * (phase 2 : plateNumber / plateLetterAr / plateWilaya du véhicule).
   * Repli sur la plaque d'origine si l'un des champs manque.
   */
  platePortal: string;
  vehicleLabel: string;
  reservationReference: string;
  /** individual | company */
  declaredType: string;
  firstName: string;
  lastName: string;
  /** cin | passport | residence_permit */
  idType: string;
  idNumber: string;
  email: string;
  gsm: string;
  // Personne morale
  companyName?: string;
  ice?: string;
  addressFr?: string;
  city?: string;
  legalRepresentative?: string;
  takenAt: string; // ISO — date de création du snapshot
}

export interface SnapshotSourceReservation {
  reference: string;
  startDate: Date | string;
  endDate: Date | string;
  vehicle: {
    brand: string;
    model: string;
    plate: string;
    /** Champs Tasrih phase 2 (facultatifs) : plaque au format portail. */
    plateNumber?: string | null;
    plateLetterAr?: string | null;
    plateWilaya?: string | null;
  };
  client: ClientTasrihProfile & {
    type?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    companyName?: string | null;
    cin?: string | null;
    passportNumber?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

/** Type et numéro de pièce d'identité : CIN si présente, sinon passeport. */
export function resolveIdentityDocument(client: SnapshotSourceReservation["client"]): {
  idType: string;
  idNumber: string;
} {
  return resolveClientIdentity(client);
}

/** Construit le snapshot pré-rempli à partir de la réservation. */
export function buildSnapshot(
  reservation: SnapshotSourceReservation,
  now: Date = new Date()
): PreDeclarationSnapshot {
  const { idType, idNumber } = resolveIdentityDocument(reservation.client);
  const isCompany = reservation.client.type === "company";
  // Plaque au format du portail (phase 2) avec repli sur la plaque
  // d'origine tant que les trois champs ne sont pas renseignés.
  const platePortal = portalPlate(reservation.vehicle, reservation.vehicle.plate);
  return {
    periodStart: iso(reservation.startDate),
    periodEnd: iso(reservation.endDate),
    plate: reservation.vehicle.plate,
    platePortal,
    vehicleLabel: `${reservation.vehicle.brand} ${reservation.vehicle.model} (${platePortal || reservation.vehicle.plate})`,
    reservationReference: reservation.reference,
    declaredType: isCompany ? "company" : "individual",
    firstName: reservation.client.firstName || "",
    lastName: reservation.client.lastName || "",
    idType,
    idNumber,
    email: reservation.client.email || "",
    gsm: reservation.client.phone || "",
    companyName: isCompany ? reservation.client.companyName || "" : undefined,
    ice: undefined, // ICE non stocké côté client : saisi manuellement sur le portail
    addressFr: reservation.client.address || undefined,
    ...clientPortalAddress(reservation.client),
    city: reservation.client.city || undefined,
    legalRepresentative: isCompany
      ? `${reservation.client.firstName || ""} ${reservation.client.lastName || ""}`.trim() || undefined
      : undefined,
    takenAt: iso(now),
  };
}

/**
 * Les dates de la réservation ont changé depuis la déclaration :
 * il faut mettre la période à jour SUR LE PORTAIL (manuellement).
 */
export function periodNeedsPortalUpdate(
  declaration: { periodStart: Date | string; periodEnd: Date | string; status: string },
  reservation: { startDate: Date | string; endDate: Date | string }
): boolean {
  if (!isOpenStatus(declaration.status)) return false;
  return (
    iso(declaration.periodStart) !== iso(reservation.startDate) ||
    iso(declaration.periodEnd) !== iso(reservation.endDate)
  );
}

export const PERIOD_UPDATE_NOTICE = "Période à mettre à jour sur le portail";
export const PERIOD_UPDATE_NOTICE_AR = "يجب تحديث الفترة على البوابة";

/**
 * « Nécessite votre attention » : réservation qui commence dans la fenêtre
 * configurée (24 h par défaut, paramétrable) sans déclaration ACTIVE.
 * Aucun délai légal n'est codé en dur.
 */
export function needsAttention(
  reservation: { startDate: Date | string; status?: string | null },
  declarations: { status: string }[],
  now: Date = new Date(),
  windowHours: number = TASRIH_DEFAULT_SETTINGS.attentionWindowHours
): boolean {
  if (reservation.status === "cancelled") return false;
  const start = new Date(iso(reservation.startDate)).getTime();
  const limit = now.getTime() + windowHours * 3600 * 1000;
  if (start > limit) return false;
  return !declarations.some((d) => isCoveringStatus(d.status));
}

/**
 * Réservations exclues de « Nécessite votre attention » : une location
 * annulée, terminée ou non honorée n'a plus besoin de déclaration.
 */
export const ATTENTION_IGNORED_RESERVATION_STATUSES = [
  "cancelled",
  "completed",
  "no_show",
] as const;

/**
 * Deux urgences distinctes dans « Nécessite votre attention » :
 *   ONGOING  — la location a DÉJÀ commencé et n'est pas terminée : le
 *              véhicule roule sans déclaration Active (priorité maximale).
 *   UPCOMING — la location commence dans la fenêtre paramétrable.
 */
export type AttentionGroup = "ONGOING" | "UPCOMING";

interface AttentionCandidate {
  startDate: Date | string;
  endDate?: Date | string | null;
  status?: string | null;
}

/** Groupe d'urgence d'une réservation, ou null si elle doit être ignorée. */
export function attentionGroupOf(
  reservation: AttentionCandidate,
  now: Date = new Date()
): AttentionGroup | null {
  if (
    reservation.status &&
    (ATTENTION_IGNORED_RESERVATION_STATUSES as readonly string[]).includes(reservation.status)
  ) {
    return null;
  }
  const start = new Date(iso(reservation.startDate)).getTime();
  if (Number.isNaN(start)) return null;
  const current = now.getTime();
  if (start > current) return "UPCOMING";
  // Déjà commencée : on ignore celles dont la période est terminée.
  if (reservation.endDate) {
    const end = new Date(iso(reservation.endDate)).getTime();
    if (!Number.isNaN(end) && end < current) return null;
  }
  return "ONGOING";
}

/**
 * Sépare la liste « Nécessite votre attention » en deux groupes, chacun trié
 * de la plus ancienne date de début à la plus récente. Purement présentatif :
 * la sélection des réservations reste faite par `needsAttention`.
 */
export function splitAttention<T extends AttentionCandidate>(
  items: T[],
  now: Date = new Date()
): { ongoing: T[]; upcoming: T[] } {
  const ongoing: T[] = [];
  const upcoming: T[] = [];
  for (const item of items) {
    const group = attentionGroupOf(item, now);
    if (group === "ONGOING") ongoing.push(item);
    else if (group === "UPCOMING") upcoming.push(item);
  }
  const oldestFirst = (a: T, b: T) =>
    new Date(iso(a.startDate)).getTime() - new Date(iso(b.startDate)).getTime();
  return { ongoing: ongoing.sort(oldestFirst), upcoming: upcoming.sort(oldestFirst) };
}

/** Compteurs par statut, utilisés par la page « Déclarations préalables ». */
export function countByStatus(
  declarations: { status: string }[]
): Record<PreDeclarationStatus, number> {
  const counts = Object.fromEntries(
    PRE_DECLARATION_STATUSES.map((s) => [s, 0])
  ) as Record<PreDeclarationStatus, number>;
  for (const d of declarations) {
    if (isPreDeclarationStatus(d.status)) counts[d.status] += 1;
  }
  return counts;
}

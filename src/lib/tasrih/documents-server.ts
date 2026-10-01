// =============================================================================
// Tasrih Saeq — documents : aides serveur (Phase 3) — ROUTES SERVEUR ONLY.
//
// Partagé entre les routes /api/tasrih/documents*, /api/infractions/[id]/bundle :
// projection SÛRE (aucune URL de stockage, aucun contenu), validation du
// périmètre (dossier / fiche client) et sélection de la dernière version
// active d'un kind pour le dossier PDF unique.
// =============================================================================

import { db } from "@/lib/db";
import { type TasrihDocumentKind } from "@/lib/tasrih/documents";

/** Périmètre d'attachement d'un document (tous facultatifs, au moins un). */
export interface DocumentScope {
  infractionId?: string | null;
  preDeclarationId?: string | null;
  reservationId?: string | null;
  clientId?: string | null;
}

/**
 * Projection d'une ligne TasrihDocument pour les réponses JSON : UNIQUEMENT
 * id, kind, identityType, originalName, taille, version, date, replacesId
 * (+ deletedAt pour l'admin). JAMAIS storagePath, JAMAIS d'URL, JAMAIS de
 * contenu — aucune Data URL ne doit subsister dans l'état client.
 */
export function toSafeDocument(doc: {
  id: string;
  kind: string;
  identityType?: string | null;
  originalName: string;
  sizeBytes: number;
  version: number;
  createdAt: Date;
  replacesId?: string | null;
  deletedAt?: Date | null;
}) {
  return {
    id: doc.id,
    kind: doc.kind,
    identityType: doc.identityType ?? null,
    originalName: doc.originalName,
    sizeBytes: doc.sizeBytes,
    version: doc.version,
    createdAt: doc.createdAt,
    replacesId: doc.replacesId ?? null,
    deletedAt: doc.deletedAt ?? null,
  };
}

/** Champs SELECT Prisma alignés sur toSafeDocument (rien de plus). */
export const TASRIH_DOCUMENT_SELECT = {
  id: true,
  kind: true,
  identityType: true,
  originalName: true,
  sizeBytes: true,
  version: true,
  createdAt: true,
  replacesId: true,
  deletedAt: true,
} as const;

/**
 * Valide l'existence des entités d'un périmètre (404 si l'une d'elles
 * n'existe pas). Retourne aussi, pour une infraction, le conducteur et le
 * contrat rattachés (les documents de la FICHE CLIENT comptent pour le
 * dossier — ils sont réutilisables).
 */
export async function validateDocumentScope(scope: DocumentScope): Promise<{
  ok: true;
  /** Infraction (si fournie) : conducteur identifié + contrat rattaché. */
  infraction?: { id: string; driverClientId: string | null; reservationId: string | null };
  /** Déclaration préalable (si fournie) : client concerné. */
  preDeclaration?: { id: string; clientId: string; reservationId: string };
  /** Réservation (si fournie) : client concerné. */
  reservation?: { id: string; clientId: string };
  client?: { id: string };
} | { ok: false; error: string; status: number }> {
  if (scope.infractionId) {
    const infraction = await db.infraction.findUnique({
      where: { id: scope.infractionId },
      select: { id: true, driverClientId: true, reservationId: true },
    });
    if (!infraction) {
      return { ok: false, error: "Infraction introuvable.", status: 404 };
    }
    return { ok: true, infraction };
  }
  if (scope.preDeclarationId) {
    const declaration = await (db as any).tasrihPreDeclaration.findUnique({
      where: { id: scope.preDeclarationId },
      select: { id: true, clientId: true, reservationId: true },
    });
    if (!declaration) {
      return { ok: false, error: "Déclaration préalable introuvable.", status: 404 };
    }
    return { ok: true, preDeclaration: declaration };
  }
  if (scope.reservationId) {
    const reservation = await db.reservation.findUnique({
      where: { id: scope.reservationId },
      select: { id: true, clientId: true },
    });
    if (!reservation) {
      return { ok: false, error: "Réservation introuvable.", status: 404 };
    }
    return { ok: true, reservation };
  }
  if (scope.clientId) {
    const client = await db.client.findUnique({
      where: { id: scope.clientId },
      select: { id: true },
    });
    if (!client) {
      return { ok: false, error: "Client introuvable.", status: 404 };
    }
    return { ok: true, client };
  }
  return { ok: false, error: "Périmètre manquant (dossier ou fiche client requis).", status: 400 };
}

/** Dossier journalisé dans l'audit (type + id, jamais de nom). */
export function dossierOfScope(scope: DocumentScope) {
  if (scope.infractionId) return { type: "infraction" as const, id: scope.infractionId };
  if (scope.preDeclarationId) return { type: "preDeclaration" as const, id: scope.preDeclarationId };
  if (scope.reservationId) return { type: "reservation" as const, id: scope.reservationId };
  if (scope.clientId) return { type: "client" as const, id: scope.clientId };
  return null;
}

export interface StoredDocumentRow {
  id: string;
  kind: string;
  identityType: string | null;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  version: number;
  replacesId: string | null;
  originalName: string;
  infractionId: string | null;
  preDeclarationId: string | null;
  reservationId: string | null;
  clientId: string | null;
  uploadedById: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

/**
 * Dernière version ACTIVE d'un kind dans un périmètre (OR) — utilisée par
 * le dossier PDF unique (pièce d'identité, permis, justificatif).
 */
export async function findLatestActiveDocByKind(
  kind: TasrihDocumentKind,
  scope: DocumentScope
): Promise<StoredDocumentRow | null> {
  const or: Record<string, string>[] = [];
  if (scope.infractionId) or.push({ infractionId: scope.infractionId });
  if (scope.preDeclarationId) or.push({ preDeclarationId: scope.preDeclarationId });
  if (scope.reservationId) or.push({ reservationId: scope.reservationId });
  if (scope.clientId) or.push({ clientId: scope.clientId });
  if (or.length === 0) return null;

  const docs = (await (db as any).tasrihDocument.findMany({
    where: { kind, deletedAt: null, OR: or },
    orderBy: { version: "desc" },
  })) as StoredDocumentRow[];
  if (docs.length === 0) return null;
  // La plus haute version de la lignée la plus récente.
  return docs[0];
}

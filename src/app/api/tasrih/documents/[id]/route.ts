import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canTasrihDocument, documentAuditDetails, type TasrihDocumentKind } from "@/lib/tasrih/documents";
import { dossierOfScope, toSafeDocument, type DocumentScope } from "@/lib/tasrih/documents-server";

// =============================================================================
// DELETE /api/tasrih/documents/[id] — suppression LOGIQUE (Phase 3).
//
// Réservée à l'ADMINISTRATEUR (seul rôle avec l'action « delete »). La
// ligne reçoit deletedAt (jamais de suppression physique) : l'objet reste
// dans le bucket privé, les anciennes versions et l'historique restent
// intacts (le traitement de fin de vie est un paramètre configurable —
// documentRetentionDays — AUCUNE durée légale n'est inventée).
//
// Journalisation : action, id du document, kind, id du dossier,
// utilisateur — jamais de nom de fichier.
// =============================================================================

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "delete")) {
    return NextResponse.json(
      { error: "La suppression d'une pièce est réservée à l'administrateur." },
      { status: 403 }
    );
  }

  const { id } = await params;
  let document: any;
  try {
    document = await (db as any).tasrihDocument.findUnique({ where: { id } });
  } catch {
    document = null;
  }
  if (!document) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }
  if (document.deletedAt) {
    // Idempotent : déjà supprimé logiquement.
    return NextResponse.json({ document: toSafeDocument(document) });
  }

  const updated = await (db as any).tasrihDocument.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  const scope: DocumentScope = {
    infractionId: document.infractionId,
    preDeclarationId: document.preDeclarationId,
    reservationId: document.reservationId,
    clientId: document.clientId,
  };
  await logAction({
    action: "delete",
    entity: "tasrih_document",
    entityId: id,
    details: documentAuditDetails("deleted", document.kind as TasrihDocumentKind, document.version, dossierOfScope(scope)),
  });

  return NextResponse.json({ document: toSafeDocument(updated) }, { headers: { "Cache-Control": "no-store" } });
}

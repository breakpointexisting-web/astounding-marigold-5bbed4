import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canTasrihDocument, documentAuditDetails, type TasrihDocumentKind } from "@/lib/tasrih/documents";
import { createSignedReadUrl, tasrihStorageConfigured } from "@/lib/tasrih/storage";
import { dossierOfScope, type DocumentScope } from "@/lib/tasrih/documents-server";

// =============================================================================
// POST /api/tasrih/documents/[id]/view — consultation sécurisée (Phase 3).
//
// Le clic sur « Voir » appelle cette route (jamais d'URL de stockage dans
// le HTML ni dans l'état client avant le clic). Le serveur :
//   1. vérifie la session et la permission de consultation des pièces
//      sensibles (CNIE, passeport, permis, justificatif) ;
//   2. JOURNALISE l'accès — id du document et kind uniquement ;
//   3. renvoie une URL signée valable 60 SECONDES (en-têtes no-store).
//
// Les versions remplacées restent consultables (jamais écrasées) ; les
// documents supprimés logiquement ne sont consultables que par l'admin.
// =============================================================================

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "view")) {
    return NextResponse.json(
      { error: "Consultation des pièces non autorisée (permission requise)." },
      { status: 403 }
    );
  }
  if (!tasrihStorageConfigured()) {
    return NextResponse.json(
      { error: "Stockage des documents non configuré (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)." },
      { status: 503 }
    );
  }

  const { id } = await params;
  let document: any;
  try {
    document = await (db as any).tasrihDocument.findUnique({ where: { id } });
  } catch {
    document = null;
  }
  if (!document || (document.deletedAt && guard.user.role !== "admin")) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }

  let url: string;
  try {
    url = await createSignedReadUrl(document.storagePath, 60);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Lecture impossible." }, { status: 503 });
  }

  const scope: DocumentScope = {
    infractionId: document.infractionId,
    preDeclarationId: document.preDeclarationId,
    reservationId: document.reservationId,
    clientId: document.clientId,
  };

  // Journal d'accès : action, id du document, kind, id du dossier,
  // utilisateur — uniquement (aucun nom de fichier, aucun numéro de pièce).
  await logAction({
    action: "view",
    entity: "tasrih_document",
    entityId: document.id,
    details: documentAuditDetails("viewed", document.kind as TasrihDocumentKind, document.version, dossierOfScope(scope)),
  });

  return NextResponse.json(
    { url, expiresAt: new Date(Date.now() + 60 * 1000).toISOString() },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        Pragma: "no-cache",
      },
    }
  );
}

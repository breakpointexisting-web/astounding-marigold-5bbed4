// =============================================================================
// POST   /api/sinistres/[id]/documents/[docId]  — URL de lecture signée
// DELETE /api/sinistres/[id]/documents/[docId]  — suppression d'une pièce
//
// La CONSULTATION est un POST, volontairement :
//   * elle a un effet de bord (journalisation de l'accès) ;
//   * aucune URL de stockage ne doit pouvoir être pré-chargée, mise en
//     cache ni figurer dans le HTML, l'historique du navigateur ou un
//     en-tête Referer. L'URL signée n'existe que 60 secondes et n'est
//     produite qu'après le clic de l'utilisateur.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import {
  canSinistreDocument,
  documentAuditDetails,
  isValidSinistreStoragePath,
  libelleTypeDocument,
} from "@/lib/sinistres/documents";
import { sinistreBucket } from "@/lib/sinistres/documents-server";

export const runtime = "nodejs";

/** Durée de vie de l'URL signée : juste de quoi ouvrir l'onglet. */
const DUREE_URL_S = 60;

async function chargerPiece(docId: string, sinistreId: string, agency: string) {
  return db.sinistreDocument.findFirst({
    where: { id: docId, sinistreId, agencyId: agency },
    select: {
      id: true,
      sinistreId: true,
      typeDocument: true,
      vuePhoto: true,
      storagePath: true,
      mimeType: true,
      tailleOctets: true,
    },
  });
}

// ----------------------------------------------------------------------------
// POST — consultation
// ----------------------------------------------------------------------------
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canSinistreDocument(guard.user.role, "voir")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }
  const { id, docId } = await params;

  const doc = await chargerPiece(docId, id, guard.user.agency);
  if (!doc) return NextResponse.json({ error: "Pièce introuvable" }, { status: 404 });

  // Le chemin vient de la base, mais on le revalide : une ligne corrompue
  // ne doit pas permettre d'atteindre le bucket d'une autre agence.
  if (!isValidSinistreStoragePath(doc.storagePath, guard.user.agency)) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  try {
    const url = await sinistreBucket.createSignedReadUrl(doc.storagePath, DUREE_URL_S);

    // Tout accès à une pièce est tracé (identifiants et type seulement).
    await logAction({
      action: "view",
      entity: "sinistre_document",
      entityId: doc.id,
      entityLabel: libelleTypeDocument(doc.typeDocument, "fr"),
      details: documentAuditDetails("consulte", {
        id: doc.id,
        sinistreId: doc.sinistreId,
        type: doc.typeDocument,
        vue: doc.vuePhoto,
      }),
    });

    return NextResponse.json(
      { url, expiresIn: DUREE_URL_S, mimeType: doc.mimeType },
      // L'URL signée ne doit jamais être mise en cache.
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[sinistres] URL de lecture", error);
    return NextResponse.json({ error: "Ouverture de la pièce impossible." }, { status: 502 });
  }
}

// ----------------------------------------------------------------------------
// DELETE — suppression
// ----------------------------------------------------------------------------
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  // Un agent peut déposer une pièce mais pas l'effacer : une pièce déjà
  // transmise à l'assureur ne disparaît pas d'un clic.
  if (!canSinistreDocument(guard.user.role, "supprimer")) {
    return NextResponse.json(
      { error: "Votre rôle ne permet pas de supprimer une pièce du dossier." },
      { status: 403 }
    );
  }
  const { id, docId } = await params;

  const doc = await chargerPiece(docId, id, guard.user.agency);
  if (!doc) return NextResponse.json({ error: "Pièce introuvable" }, { status: 404 });

  try {
    // La ligne part d'abord : si la suppression de l'objet échoue, le
    // dossier reste cohérent et il ne subsiste qu'un orphelin dans le bucket
    // (l'inverse laisserait une pièce illisible visible dans l'interface).
    await db.sinistreDocument.delete({ where: { id: doc.id } });
    await sinistreBucket.deleteObject(doc.storagePath);

    await db.sinistreHistorique.create({
      data: {
        agencyId: guard.user.agency,
        sinistreId: doc.sinistreId,
        action: "document_supprime",
        commentaire: `Pièce retirée : ${libelleTypeDocument(doc.typeDocument, "fr")}.`,
        actorId: guard.user.id,
      },
    });

    await logAction({
      action: "delete",
      entity: "sinistre_document",
      entityId: doc.id,
      entityLabel: libelleTypeDocument(doc.typeDocument, "fr"),
      details: documentAuditDetails("supprime", {
        id: doc.id,
        sinistreId: doc.sinistreId,
        type: doc.typeDocument,
        vue: doc.vuePhoto,
        tailleOctets: Number(doc.tailleOctets),
      }),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[sinistres] suppression de la pièce", error);
    return NextResponse.json({ error: "Suppression impossible." }, { status: 500 });
  }
}

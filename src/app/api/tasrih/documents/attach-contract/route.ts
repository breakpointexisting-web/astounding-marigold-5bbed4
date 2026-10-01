import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  buildStoragePath,
  canTasrihDocument,
  documentAuditDetails,
} from "@/lib/tasrih/documents";
import { generateContractPdf } from "@/lib/tasrih/bundle";
import { uploadObject } from "@/lib/tasrih/storage";
import { dossierOfScope, toSafeDocument, type DocumentScope } from "@/lib/tasrih/documents-server";

// =============================================================================
// POST /api/tasrih/documents/attach-contract — Phase 3, déclaration préalable.
//
// Le guide n'indique PAS le type de pièce justificative demandé par le
// portail : on utilise le CONTRAT DE LOCATION signé par défaut (point marqué
// « à vérifier avec NARSA » dans l'interface). Ce bouton génère le contrat
// PDF de la réservation via la GÉNÉRATION EXISTANTE
// (/api/reservations/[id]/contract) et l'enregistre comme pièce
// JUSTIFICATIF_AFFECTATION dans le bucket privé — sans transiter par le
// navigateur (le fichier ne dépasse jamais la limite des fonctions Vercel).
//
// Si un justificatif du même périmètre existe déjà, la nouvelle version le
// REMPLACE (replacesId, version + 1) sans jamais écraser l'ancienne.
// =============================================================================

export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "upload")) {
    return NextResponse.json(
      { error: "Vous n'êtes pas autorisé à ajouter une pièce." },
      { status: 403 }
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const reservationId = String(body?.reservationId || "");
  if (!reservationId) {
    return NextResponse.json({ error: "Réservation requise." }, { status: 400 });
  }

  const reservation = await db.reservation.findUnique({
    where: { id: reservationId },
    select: { id: true, reference: true, clientId: true },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
  }

  // Périmètre : la pièce est réutilisable depuis la fiche client, et liée
  // à la réservation (et à la déclaration préalable si fournie).
  const scope: DocumentScope = {
    reservationId: reservation.id,
    clientId: reservation.clientId,
    preDeclarationId: body?.preDeclarationId ? String(body.preDeclarationId) : null,
  };
  if (scope.preDeclarationId) {
    const declaration = await (db as any).tasrihPreDeclaration.findUnique({
      where: { id: scope.preDeclarationId },
      select: { id: true },
    });
    if (!declaration) {
      return NextResponse.json({ error: "Déclaration préalable introuvable." }, { status: 404 });
    }
  }

  // Contrat PDF via la génération existante (pdfkit, signatures incluses).
  const bytes = await generateContractPdf(reservation.id);
  if (!bytes || bytes.length === 0) {
    return NextResponse.json(
      { error: "Impossible de générer le contrat de la réservation." },
      { status: 500 }
    );
  }

  // Chemin d'objet : fiche client (réutilisable) — <ownerType>/<ownerId>/<uuid>.<ext>.
  const path = buildStoragePath("client", scope.clientId!, randomUUID(), "pdf");
  if (!path) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  try {
    await uploadObject(path, bytes, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Stockage indisponible." }, { status: 503 });
  }

  // Remplacement de l'ancien justificatif du même périmètre (nouvelle
  // version — l'ancienne reste consultable, jamais écrasée).
  let replaced: { id: string; version: number; deletedAt: Date | null } | null = null;
  try {
    const previous = await (db as any).tasrihDocument.findFirst({
      where: {
        kind: "JUSTIFICATIF_AFFECTATION",
        deletedAt: null,
        OR: [{ clientId: scope.clientId }, { reservationId: scope.reservationId }],
      },
      orderBy: { version: "desc" },
    });
    if (previous) replaced = previous;
  } catch {
    replaced = null;
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");

  let document: any;
  try {
    document = await (db as any).tasrihDocument.create({
      data: {
        kind: "JUSTIFICATIF_AFFECTATION",
        identityType: null,
        storagePath: path,
        mimeType: "application/pdf",
        sizeBytes: bytes.length,
        sha256,
        version: replaced ? replaced.version + 1 : 1,
        replacesId: replaced?.id || null,
        originalName: `contrat-${reservation.reference}.pdf`,
        reservationId: scope.reservationId,
        preDeclarationId: scope.preDeclarationId || null,
        clientId: scope.clientId,
        uploadedById: guard.user.id,
      },
    });
  } catch (e) {
    console.error("[tasrih-documents] attach-contract :", e);
    return NextResponse.json(
      { error: "Enregistrement impossible (base de données)." },
      { status: 500 }
    );
  }

  await logAction({
    action: "create",
    entity: "tasrih_document",
    entityId: document.id,
    details: documentAuditDetails(replaced ? "replaced" : "added", "JUSTIFICATIF_AFFECTATION", document.version, dossierOfScope(scope)),
  });

  return NextResponse.json(
    { document: toSafeDocument(document) },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

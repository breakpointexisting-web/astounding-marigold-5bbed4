import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  canTasrihDocument,
  detectRealFileType,
  documentAuditDetails,
  isTasrihDocumentKind,
  isTasrihIdentityType,
  isValidStoragePath,
  type TasrihDocumentKind,
} from "@/lib/tasrih/documents";
import { verifyUploadToken } from "@/lib/tasrih/upload-token";
import { deleteObject, downloadObject } from "@/lib/tasrih/storage";
import {
  dossierOfScope,
  toSafeDocument,
  validateDocumentScope,
  type DocumentScope,
} from "@/lib/tasrih/documents-server";

// =============================================================================
// /api/tasrih/documents/confirm — ÉTAPE 2 du téléversement direct (Phase 3).
//
// Après l'envoi direct du fichier au bucket privé, le navigateur confirme.
// Le serveur :
//   1. vérifie session + permission + jeton signé (chemin, utilisateur,
//      périmètre — impossible de confirmer le fichier d'un autre ou de
//      l'attacher à un autre dossier) ;
//   2. TÉLÉCHARGE l'objet et vérifie le type RÉEL par les premiers octets
//      (PDF %PDF, JPEG, PNG, WebP — JAMAIS le type déclaré par le client) ;
//   3. vérifie la taille réelle (maxFileMb, 10 Mo par défaut) ;
//   4. calcule le sha256 ;
//   5. SUPPRIME l'objet si la vérification échoue, AVANT toute écriture ;
//   6. crée la ligne TasrihDocument (version = version remplacée + 1,
//      replacesId — l'ancienne n'est jamais écrasée) ;
//   7. journalise : action, id du document, kind, id du dossier, utilisateur
//      — JAMAIS de nom de fichier ni de numéro de pièce.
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

  const kind = String(body?.kind || "");
  if (!isTasrihDocumentKind(kind)) {
    return NextResponse.json({ error: "Type de document invalide." }, { status: 400 });
  }
  const identityType = body?.identityType ? String(body.identityType) : null;
  if (kind === "PIECE_IDENTITE" && !identityType) {
    return NextResponse.json(
      { error: "Précisez le type de pièce d'identité (CNIE, carte de séjour ou passeport)." },
      { status: 400 }
    );
  }
  if (identityType && !isTasrihIdentityType(identityType)) {
    return NextResponse.json({ error: "Type de pièce d'identité invalide." }, { status: 400 });
  }

  const scope: DocumentScope = {
    infractionId: body?.infractionId ? String(body.infractionId) : null,
    preDeclarationId: body?.preDeclarationId ? String(body.preDeclarationId) : null,
    reservationId: body?.reservationId ? String(body.reservationId) : null,
    clientId: body?.clientId ? String(body.clientId) : null,
  };
  const path = String(body?.path || "");
  if (!path || !isValidStoragePath(path)) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  // Jeton signé : chemin + utilisateur + périmètre exacts.
  const token = verifyUploadToken(body?.token, { path, userId: guard.user.id, scope });
  if (!token) {
    return NextResponse.json(
      { error: "Jeton de téléversement invalide ou expiré — recommencez l'ajout de la pièce." },
      { status: 400 }
    );
  }

  const validated = await validateDocumentScope(scope);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: validated.status });
  }

  const originalName = String(body?.originalName || "").trim().slice(0, 180) || "document";

  // Remplacement : même type, pièce active, périmètre partagé.
  let replaced: { id: string; kind: string; version: number; deletedAt: Date | null; clientId: string | null; infractionId: string | null; preDeclarationId: string | null; reservationId: string | null } | null = null;
  if (body?.replacesId) {
    try {
      replaced = await (db as any).tasrihDocument.findUnique({ where: { id: String(body.replacesId) } });
    } catch {
      replaced = null;
    }
    if (!replaced || replaced.deletedAt) {
      return NextResponse.json({ error: "Document à remplacer introuvable." }, { status: 404 });
    }
    if (replaced.kind !== kind) {
      return NextResponse.json(
        { error: "Un remplacement doit conserver le même type de document." },
        { status: 400 }
      );
    }
    const shared =
      (replaced.clientId && replaced.clientId === scope.clientId) ||
      (replaced.infractionId && replaced.infractionId === scope.infractionId) ||
      (replaced.preDeclarationId && replaced.preDeclarationId === scope.preDeclarationId) ||
      (replaced.reservationId && replaced.reservationId === scope.reservationId);
    if (!shared) {
      return NextResponse.json(
        { error: "Le remplacement doit concerner le même dossier ou la même fiche client." },
        { status: 400 }
      );
    }
  }

  // ------- Téléchargement de l'objet et vérification RÉELLE du contenu -------
  const bytes = await downloadObject(path);
  if (!bytes) {
    return NextResponse.json(
      { error: "Fichier introuvable dans le stockage : le lien de téléversement a peut-être expiré. Recommencez l'ajout." },
      { status: 400 }
    );
  }

  const settings = await getTasrihSettings();
  const maxBytes = settings.maxFileMb * 1024 * 1024;

  const realType = detectRealFileType(bytes);
  if (!realType) {
    // Type réel non autorisé : l'objet est supprimé AVANT toute écriture.
    await deleteObject(path);
    return NextResponse.json(
      {
        error:
          "Fichier refusé : son contenu réel n'est ni un PDF, ni un JPEG, ni un PNG, ni un WebP (détection par les premiers octets, sans tenir compte du type déclaré).",
      },
      { status: 400 }
    );
  }
  if (bytes.length > maxBytes) {
    await deleteObject(path);
    return NextResponse.json(
      { error: `Fichier trop volumineux : ${settings.maxFileMb} Mo maximum (taille réelle mesurée).` },
      { status: 400 }
    );
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");

  // ------- Enregistrement (nouvelle version si remplacement) -------
  let document: any;
  try {
    document = await (db as any).tasrihDocument.create({
      data: {
        kind,
        identityType: kind === "PIECE_IDENTITE" ? identityType : null,
        storagePath: path,
        mimeType: realType.mime, // type RÉEL — jamais le type déclaré
        sizeBytes: bytes.length,
        sha256,
        version: replaced ? replaced.version + 1 : 1,
        replacesId: replaced?.id || null,
        originalName,
        infractionId: scope.infractionId || null,
        preDeclarationId: scope.preDeclarationId || null,
        reservationId: scope.reservationId || null,
        clientId: scope.clientId || null,
        uploadedById: guard.user.id,
      },
    });
  } catch (e) {
    // Échec d'écriture : aucun objet orphelin ne reste dans le bucket.
    await deleteObject(path);
    console.error("[tasrih-documents] échec d'enregistrement :", e);
    return NextResponse.json(
      { error: "Enregistrement impossible (base de données). Le fichier téléversé a été supprimé." },
      { status: 500 }
    );
  }

  // Audit : action, id du document, kind, id du dossier, utilisateur.
  // JAMAIS de nom de fichier, JAMAIS de numéro de CNIE / passeport / permis.
  await logAction({
    action: "create",
    entity: "tasrih_document",
    entityId: document.id,
    details: documentAuditDetails(
      replaced ? "replaced" : "added",
      kind as TasrihDocumentKind,
      document.version,
      dossierOfScope(scope)
    ),
  });

  return NextResponse.json(
    { document: toSafeDocument(document) },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

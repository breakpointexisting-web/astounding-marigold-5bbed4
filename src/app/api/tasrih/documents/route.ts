import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  buildStoragePath,
  canTasrihDocument,
  isTasrihDocumentKind,
  isTasrihIdentityType,
} from "@/lib/tasrih/documents";
import { signUploadToken } from "@/lib/tasrih/upload-token";
import { createUploadSignedUrl, tasrihStorageConfigured } from "@/lib/tasrih/storage";
import {
  TASRIH_DOCUMENT_SELECT,
  toSafeDocument,
  validateDocumentScope,
  type DocumentScope,
} from "@/lib/tasrih/documents-server";

// =============================================================================
// /api/tasrih/documents — pièces sécurisées du module Tasrih (Phase 3).
//
// GET  : liste les documents d'un périmètre (?infractionId= / ?preDeclarationId=
//        / ?reservationId= / ?clientId=, combinables). Les documents de la
//        FICHE CLIENT du dossier sont inclus (réutilisables). Réponse :
//        UNIQUEMENT id, kind, identityType, originalName, taille, version,
//        date, replacesId (+ deletedAt pour l'admin). AUCUNE URL de stockage,
//        AUCUN contenu : la consultation passe par /view (URL signée 60 s).
//
// POST : ÉTAPE 1 du téléversement direct. La limite de 4,5 Mo des fonctions
//        Vercel interdit d'envoyer le fichier par l'API : le serveur vérifie
//        la session + la permission, attribue un chemin
//        <ownerType>/<ownerId>/<uuid>.<ext> (jamais de nom de fichier ni de
//        numéro de pièce) et renvoie une URL de téléversement signée à durée
//        courte. Le navigateur enverra ensuite le fichier DIRECTEMENT au
//        bucket privé, puis confirmera (/api/tasrih/documents/confirm) où le
//        type réel (magic bytes), la taille et le sha256 sont vérifiés.
// =============================================================================

/** Résout le propriétaire du chemin de stockage : la fiche client d'abord
 *  (document réutilisable), sinon le dossier le plus précis. */
function resolveOwner(scope: DocumentScope): { ownerType: "client" | "infraction" | "pre-declaration" | "reservation"; ownerId: string } | null {
  if (scope.clientId) return { ownerType: "client", ownerId: scope.clientId };
  if (scope.infractionId) return { ownerType: "infraction", ownerId: scope.infractionId };
  if (scope.preDeclarationId) return { ownerType: "pre-declaration", ownerId: scope.preDeclarationId };
  if (scope.reservationId) return { ownerType: "reservation", ownerId: scope.reservationId };
  return null;
}

/** Extension cosmétique du chemin, déduite du type DÉCLARÉ (vérification
 *  réelle par magic bytes à la confirmation — jamais le type déclaré). */
function extFromHint(declaredMime: unknown, originalName: unknown): string {
  const byMime: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  if (typeof declaredMime === "string" && byMime[declaredMime]) return byMime[declaredMime];
  const byExt: Record<string, string> = { pdf: "pdf", jpg: "jpg", jpeg: "jpg", png: "png", webp: "webp" };
  const ext = String(originalName || "").split(".").pop()?.toLowerCase() || "";
  return byExt[ext] || "bin";
}

// ------------------------------- GET (liste) ---------------------------------

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  // Permission DÉDIÉE des pièces sensibles : voir une infraction ne suffit
  // pas (le comptable voit les dossiers mais aucune pièce).
  if (!canTasrihDocument(guard.user.role, "view")) {
    return NextResponse.json(
      { error: "Consultation des pièces non autorisée (permission requise)." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const scope: DocumentScope = {
    infractionId: searchParams.get("infractionId") || null,
    preDeclarationId: searchParams.get("preDeclarationId") || null,
    reservationId: searchParams.get("reservationId") || null,
    clientId: searchParams.get("clientId") || null,
  };
  if (!scope.infractionId && !scope.preDeclarationId && !scope.reservationId && !scope.clientId) {
    return NextResponse.json({ error: "Périmètre requis (dossier ou fiche client)." }, { status: 400 });
  }

  const validated = await validateDocumentScope(scope);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: validated.status });
  }

  // Les documents de la fiche client du dossier comptent (réutilisables),
  // ainsi que ceux du contrat rattaché à l'infraction.
  const or: Record<string, string>[] = [];
  if (scope.infractionId) {
    or.push({ infractionId: scope.infractionId });
    if (validated.infraction?.driverClientId) or.push({ clientId: validated.infraction.driverClientId });
    if (validated.infraction?.reservationId) or.push({ reservationId: validated.infraction.reservationId });
  }
  if (scope.preDeclarationId) {
    or.push({ preDeclarationId: scope.preDeclarationId });
    if (validated.preDeclaration?.clientId) or.push({ clientId: validated.preDeclaration.clientId });
  }
  if (scope.reservationId) {
    or.push({ reservationId: scope.reservationId });
    if (validated.reservation?.clientId) or.push({ clientId: validated.reservation.clientId });
  }
  if (scope.clientId) or.push({ clientId: scope.clientId });

  // Supprimés logiquement : visibles de l'ADMIN seul (historique complet).
  const includeDeleted = searchParams.get("includeDeleted") === "1" && guard.user.role === "admin";
  const where: any = { OR: or };
  // Un justificatif d’affectation n’est pas interchangeable entre locations.
  // La préparation du portail ne montre que celui de l’infraction courante
  // ou de sa réservation ; les pièces d'identité restent réutilisables.
  if (searchParams.get("portalPreparation") === "1" && scope.infractionId && validated.infraction) {
    where.AND = [{ OR: [
      { kind: { not: "JUSTIFICATIF_AFFECTATION" } },
      { infractionId: scope.infractionId },
      ...(validated.infraction.reservationId ? [{ reservationId: validated.infraction.reservationId }] : []),
    ] }];
  }
  if (searchParams.get("portalPreparation") === "1" && !scope.infractionId) {
    const declaration = validated.preDeclaration;
    const reservationId = declaration?.reservationId ?? validated.reservation?.id;
    where.AND = [{ OR: [
      { kind: { not: "JUSTIFICATIF_AFFECTATION" } },
      ...(declaration ? [{ preDeclarationId: declaration.id }] : []),
      ...(reservationId ? [{ reservationId }] : []),
    ] }];
  }
  if (!includeDeleted) where.deletedAt = null;

  let items: any[] = [];
  try {
    items = await (db as any).tasrihDocument.findMany({
      where,
      select: TASRIH_DOCUMENT_SELECT,
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  } catch {
    // Table absente (migration non appliquée) : liste vide, l'UI affiche
    // les pièces manquantes de la checklist.
    items = [];
  }

  const settings = await getTasrihSettings();
  return NextResponse.json(
    {
      items: items.map(toSafeDocument),
      canUpload: canTasrihDocument(guard.user.role, "upload"),
      canDelete: canTasrihDocument(guard.user.role, "delete"),
      settings: { maxFileMb: settings.maxFileMb, maxBundleMb: settings.maxBundleMb },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

// --------------------------- POST (initier le téléversement) ------------------

export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "upload")) {
    return NextResponse.json(
      { error: "Vous n'êtes pas autorisé à ajouter une pièce." },
      { status: 403 }
    );
  }
  if (!tasrihStorageConfigured()) {
    return NextResponse.json(
      { error: "Stockage des documents non configuré (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)." },
      { status: 503 }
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
  const owner = resolveOwner(scope);
  if (!owner) {
    return NextResponse.json(
      { error: "Périmètre manquant : liez la pièce à un dossier ou à une fiche client." },
      { status: 400 }
    );
  }

  const validated = await validateDocumentScope(scope);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: validated.status });
  }

  // Remplacement : la pièce remplacée doit être active, du même type, et
  // partager un lien de périmètre avec la nouvelle (fiche client ou dossier).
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

  const settings = await getTasrihSettings();
  const maxBytes = settings.maxFileMb * 1024 * 1024;
  // Pré-contrôle (taille déclarée par le navigateur) : la vérification
  // réelle se fera sur l'objet téléchargé à la confirmation.
  if (typeof body?.sizeBytes === "number" && body.sizeBytes > maxBytes) {
    return NextResponse.json(
      { error: `Fichier trop volumineux : ${settings.maxFileMb} Mo maximum.` },
      { status: 400 }
    );
  }

  // Chemin d'objet : <ownerType>/<ownerId>/<uuid>.<ext> — UUID aléatoire,
  // AUCUN nom de fichier, AUCUN numéro de pièce dans le chemin.
  const path = buildStoragePath(owner.ownerType, owner.ownerId, randomUUID(), extFromHint(body?.mimeType, body?.originalName));
  if (!path) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  let upload: { url: string; token: string; path: string };
  try {
    upload = await createUploadSignedUrl(path, 300);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Stockage indisponible." }, { status: 503 });
  }

  // Jeton signé : lie le chemin, l'utilisateur et le périmètre. La
  // confirmation refusera toute incohérence.
  const token = signUploadToken({ path, userId: guard.user.id, scope });

  return NextResponse.json(
    {
      upload: { url: upload.url, path },
      token,
      expiresAt: new Date(Date.now() + 300 * 1000).toISOString(),
      maxFileMb: settings.maxFileMb,
      replacesId: replaced?.id || null,
      nextVersion: replaced ? replaced.version + 1 : 1,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createHash } from "crypto";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  buildStoragePath,
  bundleOversize,
  canTasrihDocument,
  documentAuditDetails,
  TASRIH_DOCUMENT_KIND_LABELS,
} from "@/lib/tasrih/documents";
import {
  buildBundlePdf,
  generateContractPdf,
  type BundleSource,
} from "@/lib/tasrih/bundle";
import {
  deleteObject,
  downloadObject,
  tasrihStorageConfigured,
  uploadObject,
} from "@/lib/tasrih/storage";
import {
  dossierOfScope,
  findLatestActiveDocByKind,
  toSafeDocument,
  type DocumentScope,
  type StoredDocumentRow,
} from "@/lib/tasrih/documents-server";

// =============================================================================
// POST /api/infractions/[id]/bundle — dossier PDF UNIQUE pour le portail
// (Phase 3). Bouton « Générer le PDF unique pour le portail ».
//
// Règle du guide NARSA : UN SEUL PDF de 2 Mo maximum, fusionnant dans
// cet ordre :
//   1. le justificatif d'affectation = le CONTRAT SIGNÉ de la réservation
//      rattachée (génération existante /api/reservations/[id]/contract),
//      ou à défaut une pièce JUSTIFICATIF_AFFECTATION téléversée ;
//   2. la pièce d'identité du conducteur déclaré ;
//   3. son permis de conduire.
//
// Images compressées via sharp (1600 px max, JPEG 70, progressive). Si le
// résultat dépasse maxBundleMb, la réponse signale la taille réelle et
// l'UI propose une compression plus forte (compression="strong") — le PDF
// n'est JAMAIS tronqué.
//
// Le fichier est enregistré comme DOSSIER_UNIQUE (bucket privé) puis
// téléchargé par URL signée 60 s : c'est l'utilisateur qui le téléverse
// ensuite LUI-MÊME sur le portail (100 % manuel, aucune API, aucun scraping).
// =============================================================================

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "upload")) {
    return NextResponse.json(
      { error: "Vous n'êtes pas autorisé à générer le dossier PDF unique." },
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
    body = {};
  }
  const compression: "standard" | "strong" = body?.compression === "strong" ? "strong" : "standard";
  const force = body?.force === true;

  const { id } = await params;
  const infraction = await db.infraction.findUnique({
    where: { id },
    select: {
      id: true,
      reference: true,
      reservationId: true,
      driverClientId: true,
      offenseDate: true,
      driverClient: { select: { firstName: true, lastName: true, companyName: true } },
      reservation: { select: { startDate: true, endDate: true } },
      vehicle: { select: { plate: true, plateNumber: true, plateLetterAr: true, plateWilaya: true } },
    },
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }
  if (!infraction.driverClientId) {
    return NextResponse.json(
      { error: "Identifiez d'abord le conducteur : la pièce d'identité et le permis du déclaré sont obligatoires." },
      { status: 400 }
    );
  }

  // Périmètre de recherche des pièces : dossier OU fiche client du conducteur
  // (documents réutilisables).
  const scope: DocumentScope = { infractionId: id, clientId: infraction.driverClientId };

  // Pièces disponibles (dernière version active de chaque kind).
  const [identityDoc, licenseDoc, justificatifDoc] = await Promise.all([
    findLatestActiveDocByKind("PIECE_IDENTITE", scope),
    findLatestActiveDocByKind("PERMIS", scope),
    // Dans le parcours portail, un contrat doit concerner ce dossier ou sa réservation.
    // Le mode historique conserve son périmètre existant.
    findLatestActiveDocByKind("JUSTIFICATIF_AFFECTATION", body?.portalPreparation === true
      ? { infractionId: id, reservationId: infraction.reservationId }
      : scope),
  ]);

  // Contrat signé de la réservation rattachée (génération existante).
  let contractBytes: Uint8Array | null = null;
  if (infraction.reservationId) {
    contractBytes = await generateContractPdf(infraction.reservationId);
  }

  const missing: string[] = [];
  if (!contractBytes && !justificatifDoc) {
    missing.push(TASRIH_DOCUMENT_KIND_LABELS.JUSTIFICATIF_AFFECTATION);
  }
  if (!identityDoc) missing.push(TASRIH_DOCUMENT_KIND_LABELS.PIECE_IDENTITE);
  if (!licenseDoc) missing.push(TASRIH_DOCUMENT_KIND_LABELS.PERMIS);
  if (missing.length > 0) {
    return NextResponse.json(
      {
        error: `Pièces manquantes pour le dossier PDF unique : ${missing.join(", ")}.`,
        missing,
      },
      { status: 400 }
    );
  }
  if (infraction.reservationId && !contractBytes) {
    return NextResponse.json(
      { error: "Impossible de générer le contrat signé de la réservation rattachée (génération existante)." },
      { status: 500 }
    );
  }

  // Téléchargement des pièces depuis le bucket privé (clé de service,
  // utilisée UNIQUEMENT pour le stockage — jamais pour la base).
  async function sourceOf(doc: StoredDocumentRow): Promise<BundleSource | null> {
    const bytes = await downloadObject(doc.storagePath);
    if (!bytes) return null;
    return { bytes, mime: doc.mimeType };
  }
  const [identitySrc, licenseSrc, justificatifSrc] = await Promise.all([
    sourceOf(identityDoc!),
    sourceOf(licenseDoc!),
    contractBytes ? Promise.resolve(null) : sourceOf(justificatifDoc!),
  ]);
  if (!identitySrc || !licenseSrc || (!contractBytes && !justificatifSrc)) {
    return NextResponse.json(
      { error: "Une pièce est illisible dans le stockage privé — retéléversez-la." },
      { status: 500 }
    );
  }

  // Fusion dans l'ordre du guide : justificatif (contrat signé), pièce
  // d'identité, permis.
  const settings = await getTasrihSettings();
  let pdfBytes: Uint8Array;
  try {
    pdfBytes = await buildBundlePdf({
      justificatif: contractBytes
        ? { bytes: contractBytes, mime: "application/pdf" }
        : justificatifSrc!,
      identity: identitySrc,
      license: licenseSrc,
      compression,
      cover: body?.cover === false ? undefined : {
        plate: infraction.vehicle?.plateNumber || infraction.vehicle?.plate || "—",
        periodStart: infraction.reservation?.startDate ? new Date(infraction.reservation.startDate).toLocaleDateString("fr-FR") : "—",
        periodEnd: infraction.reservation?.endDate ? new Date(infraction.reservation.endDate).toLocaleDateString("fr-FR") : "—",
        declaredName: infraction.driverClient?.companyName || `${infraction.driverClient?.firstName || ""} ${infraction.driverClient?.lastName || ""}`.trim(),
        selectedLabels: ["Contrat de location signé", "Pièce d'identité du conducteur", "Permis du conducteur"],
      },
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Fusion impossible (documents illisibles ?)." },
      { status: 500 }
    );
  }

  // Dépassement de la limite : AVERTISSEMENT + proposition de compression
  // plus forte. JAMAIS de troncature.
  const oversize = bundleOversize(pdfBytes.length, settings.maxBundleMb);
  if (oversize && !force) {
    return NextResponse.json(
      {
        oversized: true,
        sizeBytes: pdfBytes.length,
        maxBundleMb: settings.maxBundleMb,
        strong: compression === "strong",
        error:
          compression === "strong"
            ? `Le dossier fait toujours plus de ${settings.maxBundleMb} Mo après compression renforcée. Vous pouvez le conserver tel quel (sans troncature) ou remplacer les pièces par des fichiers plus légers.`
            : `Le dossier dépasse ${settings.maxBundleMb} Mo. Générez-le avec une compression plus forte, ou conservez cette version telle quelle.`,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Enregistrement comme DOSSIER_UNIQUE (nouvelle version si regeneration).
  const path = buildStoragePath("infraction", id, randomUUID(), "pdf");
  if (!path) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }
  try {
    await uploadObject(path, pdfBytes, "application/pdf");
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Stockage indisponible." }, { status: 503 });
  }

  let previous: { id: string; version: number } | null = null;
  try {
    previous = await (db as any).tasrihDocument.findFirst({
      where: { kind: "DOSSIER_UNIQUE", deletedAt: null, infractionId: id },
      orderBy: { version: "desc" },
    });
  } catch {
    previous = null;
  }

  const sha256 = createHash("sha256").update(pdfBytes).digest("hex");
  let document: any;
  try {
    document = await (db as any).tasrihDocument.create({
      data: {
        kind: "DOSSIER_UNIQUE",
        identityType: null,
        storagePath: path,
        mimeType: "application/pdf",
        sizeBytes: pdfBytes.length,
        sha256,
        version: previous ? previous.version + 1 : 1,
        replacesId: previous?.id || null,
        originalName: `dossier-tasrih-${infraction.reference}.pdf`,
        infractionId: id,
        clientId: infraction.driverClientId,
        uploadedById: guard.user.id,
      },
    });
  } catch (e) {
    await deleteObject(path);
    console.error("[tasrih-bundle] enregistrement :", e);
    return NextResponse.json(
      { error: "Enregistrement impossible (base de données). Le fichier généré a été supprimé." },
      { status: 500 }
    );
  }

  await logAction({
    action: "create",
    entity: "tasrih_document",
    entityId: document.id,
    details: documentAuditDetails(
      "generated",
      "DOSSIER_UNIQUE",
      document.version,
      dossierOfScope({ infractionId: id })
    ),
  });

  return NextResponse.json(
    {
      document: toSafeDocument(document),
      oversized: oversize,
      sizeBytes: pdfBytes.length,
      maxBundleMb: settings.maxBundleMb,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

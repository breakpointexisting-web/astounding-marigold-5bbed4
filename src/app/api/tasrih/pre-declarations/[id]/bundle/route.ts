import { NextRequest, NextResponse } from "next/server";
import { randomUUID, createHash } from "crypto";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import { canTasrihDocument, bundleOversize, buildStoragePath, documentAuditDetails } from "@/lib/tasrih/documents";
import { buildBundlePdf, generateContractPdf, type BundleSource } from "@/lib/tasrih/bundle";
import { downloadObject, deleteObject, tasrihStorageConfigured, uploadObject } from "@/lib/tasrih/storage";
import { dossierOfScope, findLatestActiveDocByKind, toSafeDocument } from "@/lib/tasrih/documents-server";

const labels = { contract: "Contrat de location signé", identity: "Pièce d'identité du conducteur", license: "Permis du conducteur" };
type Selection = { contract: boolean; identity: boolean; license: boolean };

/** POST — même service de fusion que l'infraction, avec une sélection propre à cette génération. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canTasrihDocument(guard.user.role, "upload")) return NextResponse.json({ error: "Génération non autorisée." }, { status: 403 });
  if (!tasrihStorageConfigured()) return NextResponse.json({ error: "Stockage des documents non configuré." }, { status: 503 });
  const { id } = await params;
  let body: any = {}; try { body = await req.json(); } catch {}
  const selection: Selection = { contract: body?.contents?.contract !== false, identity: body?.contents?.identity === true, license: body?.contents?.license === true };
  const compression = body?.compression === "strong" ? "strong" : "standard";
  const force = body?.force === true;
  const declaration = await (db as any).tasrihPreDeclaration.findUnique({
    where: { id },
    select: { id: true, clientId: true, reservationId: true, periodStart: true, periodEnd: true, snapshot: true, reservation: { select: { id: true, clientSignature: true, reference: true } }, client: { select: { firstName: true, lastName: true, companyName: true } }, vehicle: { select: { plate: true, plateNumber: true, plateLetterAr: true, plateWilaya: true } } },
  });
  if (!declaration) return NextResponse.json({ error: "Déclaration préalable introuvable." }, { status: 404 });
  // The portal workflow also accepts an externally signed contract attached
  // to this rental. A contract stored only against the client is not reusable.
  const importedContract = selection.contract && body?.portalPreparation === true
    ? await findLatestActiveDocByKind("JUSTIFICATIF_AFFECTATION", { preDeclarationId: id, reservationId: declaration.reservationId })
    : null;
  if (selection.contract && !importedContract && !declaration.reservation?.clientSignature) return NextResponse.json({ error: "Ajoutez le contrat de location signé de cette réservation." }, { status: 400 });
  const [identityDoc, licenseDoc] = await Promise.all([
    selection.identity ? findLatestActiveDocByKind("PIECE_IDENTITE", { preDeclarationId: id, clientId: declaration.clientId }) : Promise.resolve(null),
    selection.license ? findLatestActiveDocByKind("PERMIS", { preDeclarationId: id, clientId: declaration.clientId }) : Promise.resolve(null),
  ]);
  const missing: string[] = [];
  if (selection.identity && !identityDoc) missing.push(labels.identity);
  if (selection.license && !licenseDoc) missing.push(labels.license);
  if (missing.length) return NextResponse.json({ error: `Récapitulatif : pièces sélectionnées absentes : ${missing.join(", ")}.`, missing, selection }, { status: 400 });
  if (!selection.contract && !selection.identity && !selection.license) return NextResponse.json({ error: "Sélectionnez au moins une pièce." }, { status: 400 });
  const source = async (doc: any): Promise<BundleSource | null> => doc ? ((b) => b ? { bytes: b, mime: doc.mimeType } : null)(await downloadObject(doc.storagePath)) : null;
  let contract: BundleSource | null = null;
  let identity: BundleSource | null = null;
  let license: BundleSource | null = null;
  try {
    const generated = selection.contract && !importedContract
      ? await generateContractPdf(declaration.reservationId)
      : null;
    [identity, license, contract] = await Promise.all([
      source(identityDoc), source(licenseDoc),
      importedContract ? source(importedContract) : Promise.resolve(generated ? { bytes: generated, mime: "application/pdf" } : null),
    ]);
  } catch {
    return NextResponse.json({ error: "Stockage des pièces indisponible. Veuillez réessayer." }, { status: 503 });
  }
  if ((importedContract && !contract) || (selection.identity && !identity) || (selection.license && !license)) {
    return NextResponse.json({ error: "Une pièce est illisible dans le stockage privé. Veuillez la téléverser à nouveau." }, { status: 503 });
  }
  if (selection.contract && !contract) return NextResponse.json({ error: "Le contrat signé est indisponible ; génération bloquée." }, { status: 400 });
  const snap: any = declaration.snapshot || {};
  const plate = snap.platePortal || snap.plate || declaration.vehicle?.plate || "—";
  const declaredName = snap.declaredType === "company" ? snap.companyName : `${declaration.client?.firstName || ""} ${declaration.client?.lastName || ""}`.trim();
  let pdf: Uint8Array;
  try {
    pdf = await buildBundlePdf({
      justificatif: contract,
      identity: selection.identity ? identity : null,
      license: selection.license ? license : null,
      compression,
      cover: body?.cover === false ? undefined : { plate, periodStart: new Date(declaration.periodStart).toLocaleDateString("fr-FR"), periodEnd: new Date(declaration.periodEnd).toLocaleDateString("fr-FR"), declaredName, selectedLabels: [selection.contract && labels.contract, selection.identity && labels.identity, selection.license && labels.license].filter(Boolean) as string[] },
    });
  } catch (e: any) { return NextResponse.json({ error: e?.message || "Fusion impossible." }, { status: 500 }); }
  const settings = await getTasrihSettings();
  const oversized = bundleOversize(pdf.length, settings.maxBundleMb);
  if (oversized && !force) return NextResponse.json({ oversized: true, sizeBytes: pdf.length, maxBundleMb: settings.maxBundleMb, strong: compression === "strong", error: `Le dossier dépasse ${settings.maxBundleMb} Mo. Compression renforcée disponible.`, selection }, { status: 200 });
  const path = buildStoragePath("pre-declaration", id, randomUUID(), "pdf");
  if (!path) return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  try { await uploadObject(path, pdf, "application/pdf"); } catch { return NextResponse.json({ error: "Stockage indisponible." }, { status: 503 }); }
  let doc: any;
  try {
    const previous = await (db as any).tasrihDocument.findFirst({ where: { kind: "DOSSIER_UNIQUE", preDeclarationId: id, deletedAt: null }, orderBy: { version: "desc" } });
    doc = await (db as any).tasrihDocument.create({ data: { kind: "DOSSIER_UNIQUE", storagePath: path, mimeType: "application/pdf", sizeBytes: pdf.length, sha256: createHash("sha256").update(pdf).digest("hex"), version: previous ? previous.version + 1 : 1, replacesId: previous?.id || null, originalName: `dossier-tasrih-pre-${id}.pdf`, preDeclarationId: id, reservationId: declaration.reservationId, clientId: declaration.clientId, uploadedById: guard.user.id } });
  } catch { await deleteObject(path); return NextResponse.json({ error: "Enregistrement impossible." }, { status: 500 }); }
  await logAction({ action: "create", entity: "tasrih_document", entityId: doc.id, details: documentAuditDetails("generated", "DOSSIER_UNIQUE", doc.version, dossierOfScope({ preDeclarationId: id })) });
  return NextResponse.json({ document: toSafeDocument(doc), oversized, sizeBytes: pdf.length, maxBundleMb: settings.maxBundleMb, selection }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

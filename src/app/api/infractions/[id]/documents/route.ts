import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  canInfraction,
  INFRACTION_DOC_TYPES,
  INFRACTION_DOC_TYPE_LABELS,
} from "@/lib/infractions";

const MAX_INPUT_BYTES = 10_000_000; // 10 Mo
const MAX_DIMENSION = 1600;
const MAX_OUTPUT_BYTES = 600_000;
const JPEG_QUALITIES = [85, 72, 58, 45, 35];

async function compressToDataUrl(file: File): Promise<{ dataUrl: string } | { error: string }> {
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_INPUT_BYTES) {
    return { error: "Fichier trop volumineux (10 Mo maximum)." };
  }
  let image;
  try {
    image = sharp(buffer).rotate();
  } catch {
    return { error: "Fichier illisible : seules les images (JPEG, PNG, WebP) sont acceptées." };
  }

  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height) {
    return { error: "Image invalide." };
  }

  const resized = metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION
    ? image.resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside" })
    : image;

  for (const quality of JPEG_QUALITIES) {
    const jpeg = await resized.jpeg({ quality, mozjpeg: true }).toBuffer();
    if (jpeg.length <= MAX_OUTPUT_BYTES) {
      return { dataUrl: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
    }
  }
  return { error: "Compression impossible : image trop volumineuse." };
}

// POST /api/infractions/[id]/documents — Upload d'un document (multipart).
// Champs : file (image), type (NOTICE | TASRIH_PROOF | PAYMENT_PROOF |
// CONTESTATION | OTHER). Mécanisme de l'existant : image compressée (sharp)
// stockée en data URL, comme les photos de véhicules et signatures.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "uploadDocument")) {
    return NextResponse.json({ error: "Vous n'êtes pas autorisé à ajouter un document." }, { status: 403 });
  }

  const { id } = await params;
  const infraction = await db.infraction.findUnique({
    where: { id },
    select: { id: true, reference: true },
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Requête invalide : envoyez le document en multipart/form-data (champs « file » et « type »)." },
      { status: 400 }
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Aucun fichier reçu (champ « file » attendu)." }, { status: 400 });
  }

  const type = String(form.get("type") || "OTHER");
  if (!(INFRACTION_DOC_TYPES as readonly string[]).includes(type)) {
    return NextResponse.json({ error: "Type de document invalide." }, { status: 400 });
  }

  const result = await compressToDataUrl(file);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const document = await db.infractionDocument.create({
    data: {
      infractionId: id,
      type,
      name: file.name || `document-${Date.now()}.jpg`,
      url: result.dataUrl,
      uploadedById: guard.user.id,
    },
  });

  await logAction({
    action: "create",
    entity: "infraction",
    entityId: id,
    entityLabel: infraction.reference,
    details: `Document ajouté : ${INFRACTION_DOC_TYPE_LABELS[type as keyof typeof INFRACTION_DOC_TYPE_LABELS] || type} (${file.name})`,
  });

  return NextResponse.json({ document }, { status: 201 });
}

// DELETE /api/infractions/[id]/documents — Suppression (admin uniquement).
// body { documentId: "…" }
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (guard.user.role !== "admin") {
    return NextResponse.json({ error: "La suppression est réservée à l'administrateur." }, { status: 403 });
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const document = await db.infractionDocument.findFirst({
    where: { id: body?.documentId, infractionId: id },
    select: { id: true, name: true },
  });
  if (!document) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }

  await db.infractionDocument.delete({ where: { id: document.id } });
  await logAction({
    action: "delete",
    entity: "infraction",
    entityId: id,
    details: `Document supprimé : ${document.name}`,
  });

  return NextResponse.json({ ok: true });
}

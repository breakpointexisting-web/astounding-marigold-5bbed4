import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { notifySitePublic } from "@/lib/site-revalidate";

/**
 * POST /api/vehicles/[id]/photo — Import / remplacement de la photo du véhicule.
 *
 * La photo est envoyée SEULE, en multipart/form-data, et compressée côté serveur
 * (sharp → JPEG ≤ 1600 px). Fini la photo embarquée dans le PUT JSON : c'est ce
 * qui faisait échouer les imports (payload > limite plateforme → 413/400
 * silencieux, « la photo ne s'enregistre pas »).
 *
 * La miniature est stockée en data URL dans `Vehicle.imageUrl` (même colonne que
 * l'app de gestion) : le site public la sert via /api/public/vehicles/[id]/image.
 *
 * DELETE — retire la photo (imageUrl = null).
 */

const MAX_INPUT_BYTES = 25_000_000; // 25 Mo avant compression
const MAX_DIMENSION = 1600;
// Plafond du data URL final (~900 Ko binaires → ~1,2 M caractères base64),
// en-deçà du garde-fou VEHICLE_IMAGE_DATA_URL_MAX_CHARS (1,5 M).
const MAX_OUTPUT_BYTES = 900_000;
const JPEG_QUALITIES = [85, 72, 58, 45, 35];

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const vehicle = await db.vehicle.findUnique({
    where: { id },
    select: { id: true, brand: true, model: true, plate: true },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Requête invalide : envoyez la photo en multipart/form-data (champ « file »)." },
      { status: 400 },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Aucun fichier reçu (champ « file » attendu)." },
      { status: 400 },
    );
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "Fichier vide." }, { status: 400 });
  }
  if (file.size > MAX_INPUT_BYTES) {
    return NextResponse.json(
      { error: `Image trop volumineuse (${Math.round(file.size / 1_000_000)} Mo). Maximum : 25 Mo.` },
      { status: 413 },
    );
  }
  const mime = (file.type || "").toLowerCase();
  if (mime && !mime.startsWith("image/")) {
    return NextResponse.json(
      { error: "Format non pris en charge : choisissez une image (JPG, PNG, WebP, HEIC…)." },
      { status: 415 },
    );
  }

  const input = Buffer.from(await file.arrayBuffer());

  let jpeg: Buffer;
  try {
    // rotate() applique l'orientation EXIF (photos iPhone) ; fit:"inside" ne
    // jamais agrandir une petite image.
    const pipeline = sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true });

    jpeg = Buffer.alloc(0);
    for (const quality of JPEG_QUALITIES) {
      const candidate = await pipeline
        .clone()
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      jpeg = candidate;
      if (candidate.length <= MAX_OUTPUT_BYTES) break;
    }
  } catch {
    return NextResponse.json(
      {
        error:
          "Impossible de lire cette image (fichier corrompu ou format non reconnu). Essayez un JPG ou un PNG.",
      },
      { status: 400 },
    );
  }

  const dataUrl = `data:image/jpeg;base64,${jpeg.toString("base64")}`;

  const updated = await db.vehicle.update({
    where: { id },
    data: { imageUrl: dataUrl },
    include: { category: true },
  });

  await logAction({
    action: "update",
    entity: "vehicle",
    entityId: id,
    entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
    details: "Photo du véhicule mise à jour",
  });
  // updatedAt change → le site public sert une nouvelle URL versionnée : aucun
  // cache navigateur/CDN ne peut renvoyer l'ancienne photo.
  notifySitePublic("vehicle.photo");

  return NextResponse.json(updated);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const vehicle = await db.vehicle.findUnique({
    where: { id },
    select: { id: true, brand: true, model: true, plate: true },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }
  await db.vehicle.update({ where: { id }, data: { imageUrl: null } });
  await logAction({
    action: "update",
    entity: "vehicle",
    entityId: id,
    entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
    details: "Photo du véhicule retirée",
  });
  notifySitePublic("vehicle.photo.delete");
  return NextResponse.json({ success: true });
}

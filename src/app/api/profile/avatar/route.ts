import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import {
  AVATAR_MAX_DATA_URL_CHARS,
  AVATAR_MIGRATION_HINT,
  AVATAR_SIZE,
  isMissingAvatarColumnError,
  parseImageDataUrl,
} from "@/lib/avatar";
import { PROFILE_USER_SELECT } from "@/lib/profile";

/**
 * Photo de profil de l'utilisateur CONNECTÉ.
 *
 *  POST   /api/profile/avatar  — body JSON { dataUrl } (image déjà réduite
 *         côté navigateur : le corps reste ~30 Ko, loin des limites de
 *         plateforme qui font échouer les envois de photos brutes).
 *  DELETE /api/profile/avatar  — retire la photo (retour aux initiales).
 *
 * L'image est systématiquement RE-ENCODÉE côté serveur (sharp : carré 256 px,
 * JPEG) : le navigateur n'a donc pas la main sur ce qui est stocké, et la
 * colonne ne peut pas contenir autre chose qu'un JPEG minuscule.
 */

export const runtime = "nodejs";
export const maxDuration = 30;

const JPEG_QUALITY = 82;

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  let body: { dataUrl?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const raw = typeof body.dataUrl === "string" ? body.dataUrl : "";
  if (!raw) {
    return NextResponse.json({ error: "Aucune image reçue." }, { status: 400 });
  }
  if (raw.length > AVATAR_MAX_DATA_URL_CHARS) {
    return NextResponse.json(
      { error: "Image trop volumineuse après compression. Choisissez une autre photo." },
      { status: 413 },
    );
  }

  const parsed = parseImageDataUrl(raw);
  if (!parsed) {
    return NextResponse.json(
      { error: "Format non pris en charge : choisissez une image (JPG, PNG, WebP…)." },
      { status: 415 },
    );
  }

  let jpeg: Buffer;
  try {
    // rotate() applique l'orientation EXIF (photos iPhone) ; fit:"cover"
    // garantit un carré parfait, quel que soit le cadrage d'origine.
    jpeg = await sharp(Buffer.from(parsed.base64, "base64"), { failOn: "none" })
      .rotate()
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "attention" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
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

  try {
    const user = await db.user.update({
      where: { id: auth.user.id },
      data: { avatarUrl: dataUrl },
      select: PROFILE_USER_SELECT,
    });

    await logAction({
      action: "update",
      entity: "user",
      entityId: user.id,
      entityLabel: user.email,
      details: "Photo de profil mise à jour",
    });

    // `updatedAt` a changé → l'URL versionnée /api/users/<id>/avatar?v=…
    // change aussi : aucun cache navigateur ne peut renvoyer l'ancienne photo.
    return NextResponse.json({ user, hasAvatar: true });
  } catch (e) {
    if (isMissingAvatarColumnError(e)) {
      return NextResponse.json({ error: AVATAR_MIGRATION_HINT }, { status: 503 });
    }
    console.error("POST /api/profile/avatar", e);
    return NextResponse.json(
      { error: "Impossible d'enregistrer la photo pour le moment." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  try {
    const user = await db.user.update({
      where: { id: auth.user.id },
      data: { avatarUrl: null },
      select: PROFILE_USER_SELECT,
    });

    await logAction({
      action: "update",
      entity: "user",
      entityId: user.id,
      entityLabel: user.email,
      details: "Photo de profil retirée",
    });

    return NextResponse.json({ user, hasAvatar: false });
  } catch (e) {
    if (isMissingAvatarColumnError(e)) {
      return NextResponse.json({ error: AVATAR_MIGRATION_HINT }, { status: 503 });
    }
    console.error("DELETE /api/profile/avatar", e);
    return NextResponse.json(
      { error: "Impossible de retirer la photo pour le moment." },
      { status: 500 },
    );
  }
}

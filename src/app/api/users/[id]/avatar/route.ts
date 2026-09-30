import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { isMissingAvatarColumnError, parseImageDataUrl } from "@/lib/avatar";

/**
 * GET /api/users/[id]/avatar — sert la photo de profil en BINAIRE.
 *
 * Même principe que /api/vehicles/[id]/image : le data URL base64 reste dans
 * la base et ne pollue jamais les payloads JSON (egress). Les interfaces
 * utilisent `<img src="/api/users/<id>/avatar?v=<updatedAt>">`.
 *
 * Réponses :
 *  - 200 + JPEG/PNG binaire si une photo existe ;
 *  - 404 sinon (l'interface affiche alors les initiales) — y compris tant que
 *    la colonne `avatarUrl` n'existe pas en base : l'application reste utilisable.
 *
 * Accès : session valide requise (les photos des collègues sont visibles dans
 * l'application, jamais publiquement).
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// URL versionnée (?v=updatedAt) → cache long sans risque de photo périmée.
// `private` : réponse liée à un compte, jamais mise en cache par un CDN partagé.
const CACHE_VERSIONED = "private, max-age=31536000, immutable";
const CACHE_PLAIN = "private, max-age=60";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await params;

  let avatarUrl: string | null = null;
  try {
    // `select` explicite : la seule requête qui lit cette colonne.
    const user = await db.user.findUnique({
      where: { id },
      select: { avatarUrl: true },
    });
    avatarUrl = user?.avatarUrl ?? null;
  } catch (e) {
    // Colonne pas encore créée (`npm run db:push` non exécuté) : on répond
    // « pas de photo » plutôt qu'une erreur — l'affichage bascule sur les
    // initiales et aucune page n'est cassée.
    if (isMissingAvatarColumnError(e)) {
      return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
    }
    console.error("GET /api/users/[id]/avatar", e);
    return NextResponse.json({ error: "Photo indisponible" }, { status: 500 });
  }

  if (!avatarUrl) {
    return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
  }

  const parsed = parseImageDataUrl(avatarUrl);
  if (!parsed) {
    // Valeur héritée (URL http, chemin local…) : on redirige si c'est une URL.
    const value = avatarUrl.trim();
    if (/^https?:\/\//i.test(value)) return NextResponse.redirect(value, 302);
    return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
  }

  try {
    const buffer = Buffer.from(parsed.base64, "base64");
    if (buffer.length === 0) {
      return NextResponse.json({ error: "Image vide" }, { status: 404 });
    }
    const versioned = req.nextUrl.searchParams.has("v");
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": parsed.mime,
        "Content-Length": String(buffer.length),
        "Cache-Control": versioned ? CACHE_VERSIONED : CACHE_PLAIN,
      },
    });
  } catch {
    return NextResponse.json({ error: "Image illisible" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getVehicleImage } from "@/lib/repo";

/**
 * GET /api/public/vehicles/[id]/image
 * Sert la photo du véhicule stockée en base64 dans "Vehicle"."imageUrl"
 * (même base Supabase que l'application de gestion) sous forme binaire.
 * Lecture seule.
 *
 * Cache :
 *  - URL versionnée (`?v=<updatedAt_ms>`, produite par vehicleSelect()) :
 *    `immutable` 1 an — le contenu ne change jamais pour une URL donnée ;
 *    quand la photo change, `updatedAt` change → nouvelle URL → aucun
 *    blocage par le cache navigateur/CDN (l'ancienne URL n'est plus référencée).
 *  - URL non versionnée (anciennes pages en cache) : courte durée, sans
 *    stale-while-revalidate prolongé qui pouvait servir une photo périmée.
 *
 * L'ETag est un hash du contenu : deux photos différentes ne peuvent jamais
 * partager le même ETag (à la différence d'un couple updatedAt + longueur).
 */
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!id || id.length > 64) return new NextResponse(null, { status: 400 });

  const img = await getVehicleImage(id);
  if (!img) return new NextResponse(null, { status: 404 });
  if ("redirect" in img) return NextResponse.redirect(img.redirect, 302);

  const etag = `"${createHash("sha1")
    .update(img.buffer)
    .digest("base64url")
    .slice(0, 27)}"`;
  if (_req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag } });
  }

  const versioned = new URL(_req.url).searchParams.has("v");
  return new NextResponse(new Uint8Array(img.buffer), {
    status: 200,
    headers: {
      "Content-Type": img.contentType,
      "Content-Length": String(img.buffer.length),
      ETag: etag,
      "Cache-Control": versioned
        ? "public, max-age=31536000, immutable"
        : "public, max-age=60, s-maxage=60, stale-while-revalidate=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

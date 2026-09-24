import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/vehicles/[id]/image — sert la photo du véhicule SANS renvoyer le
 * data URL base64 dans les payloads JSON.
 *
 * Avant : `Vehicle.imageUrl` (~557 Ko) était renvoyé dans CHAQUE liste /
 * fiche / include de véhicule → le quota d'egress Supabase explosait.
 * Maintenant : les UI utilisent `<img src="/api/vehicles/<id>/image?v=<updatedAt>">`
 * et cette route lit la colonne en isolation, à la demande.
 *
 * Comportement :
 *  - imageUrl = data URL (data:image/...;base64,…) → image décodée,
 *    Content-Type issu du data URL, cache 1 an `immutable`
 *  - imageUrl = URL http(s) → redirection 302 vers cette URL
 *  - sinon (null, chemin local hérité, valeur illisible) → 404
 *
 * `?v=<timestamp ms>` ( updatedAt du véhicule) : la photo change quand le
 * véhicule est modifié (upload/retrait), donc l'URL versionnée invalide
 * toujours le cache navigateur/CDN — d'où le `immutable` 1 an en toute
 * sécurité.
 */

const CACHE_CONTROL = "public, max-age=31536000, s-maxage=31536000, immutable";
const HTTP_URL = /^https?:\/\//i;
// `[\s\S]` au lieu du flag `s` (target ES2017 du tsconfig)
const DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // `imageUrl` est omis GLOBALEMENT (cf. lib/db.ts) : la `select` explicite
  // le réactive uniquement pour cette requête (override documenté Prisma ≥ 6.2).
  const vehicle = await db.vehicle.findUnique({
    where: { id },
    select: { imageUrl: true, updatedAt: true },
  });

  if (!vehicle || !vehicle.imageUrl) {
    return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
  }

  const value = vehicle.imageUrl.trim();

  // 1) URL http(s) externe → redirection
  if (HTTP_URL.test(value)) {
    return NextResponse.redirect(value, 302);
  }

  // 2) data URL base64 → décodage binaire
  const match = DATA_URL.exec(value);
  if (match) {
    try {
      const buffer = Buffer.from(match[2], "base64");
      if (buffer.length === 0) {
        return NextResponse.json({ error: "Image vide" }, { status: 404 });
      }
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": match[1],
          "Cache-Control": CACHE_CONTROL,
          "Content-Length": String(buffer.length),
        },
      });
    } catch {
      return NextResponse.json({ error: "Image illisible" }, { status: 500 });
    }
  }

  // 3) Autre valeur (chemin local hérité, etc.) → 404
  return NextResponse.json({ error: "Photo introuvable" }, { status: 404 });
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractTokenFromRequest, verifySessionToken } from "@/lib/session-token";

// GET /api/auth/me — Retourne l'utilisateur connecté (ou 401).
// Le jeton est vérifié (signature HMAC + expiration) avant toute lecture.
export async function GET(req: NextRequest) {
  const payload = await verifySessionToken(extractTokenFromRequest(req));

  if (!payload) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  try {
    // `updatedAt` sert à versionner l'URL de la photo de profil
    // (/api/users/<id>/avatar?v=…) ; `avatarUrl` n'est jamais renvoyé ici.
    const user = await db.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        agency: true,
        active: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user || !user.active) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        agency: user.agency,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}

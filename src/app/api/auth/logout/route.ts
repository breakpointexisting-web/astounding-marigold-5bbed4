import { NextRequest, NextResponse } from "next/server";
import { logActionRaw } from "@/lib/audit";
import { db } from "@/lib/db";
import { SESSION_COOKIE, extractTokenFromRequest, verifySessionToken } from "@/lib/session-token";

// POST /api/auth/logout — Déconnexion
// Supprime le cookie de session et journalise l'action.
export async function POST(req: NextRequest) {
  const payload = await verifySessionToken(extractTokenFromRequest(req));

  if (payload) {
    try {
      const user = await db.user.findUnique({
        where: { id: payload.userId },
        select: { email: true, name: true },
      });
      await logActionRaw(
        { action: "logout", entity: "user", entityId: payload.userId, details: "Déconnexion" },
        user?.email,
        user?.name
      );
    } catch {
      /* la déconnexion ne doit jamais échouer à cause du journal */
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/auth/me — Retourne l'utilisateur connecté (ou 401)
// Accepte le token via cookie OU header Authorization (fallback mobile)
export async function GET(req: NextRequest) {
  // 1. Cookie
  let token = req.cookies.get("atlas-session")?.value;

  // 2. Header Authorization: Bearer xxx (fallback mobile)
  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7);
    }
  }

  // 3. URL query param ?token=xxx (fallback ultime)
  if (!token) {
    const url = new URL(req.url);
    token = url.searchParams.get("token") || undefined;
  }

  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  try {
    const decoded = Buffer.from(token, "base64").toString("utf-8");
    const [userId] = decoded.split(":");
    if (!userId) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, role: true, agency: true, active: true },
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
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { logActionRaw } from "@/lib/audit";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, signSessionToken } from "@/lib/session-token";

// POST /api/auth/login — Authentification
// Pose un cookie de session SIGNÉ (HMAC) et httpOnly.
// Le jeton renvoyé dans le corps sert uniquement aux clients API (Bearer).
export async function POST(req: NextRequest) {
  const { email, password } = await req.json();

  if (!email || !password) {
    return NextResponse.json({ error: "Email et mot de passe requis" }, { status: 400 });
  }

  const user = await db.user.findUnique({
    where: { email: email.toLowerCase() },
  });

  if (!user || !user.active) {
    return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 });
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return NextResponse.json({ error: "Identifiants invalides" }, { status: 401 });
  }

  await logActionRaw({ action: "login", entity: "user", entityId: user.id, entityLabel: user.email, details: "Connexion réussie" }, user.email, user.name);
    await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  // Jeton de session signé (HMAC-SHA256) — infalsifiable et expirable
  const token = await signSessionToken(user.id, user.role);

  const userData = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    agency: user.agency,
  };

  // Le jeton n'est plus exposé au JavaScript côté navigateur (cookie httpOnly).
  // Il reste renvoyé dans le corps pour les clients API (Bearer).
  const res = NextResponse.json({
    ok: true,
    user: userData,
    // Conservé pour les intégrations API ; ne pas stocker côté navigateur.
    token,
  });

  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, // inaccessible au JavaScript → immunisé au vol par XSS
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
    // Secure obligatoire dès que le site est servi en HTTPS
    secure: process.env.NODE_ENV === "production",
  });

  return res;
}

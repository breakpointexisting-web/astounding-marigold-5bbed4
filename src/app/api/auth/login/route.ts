import { NextRequest, NextResponse } from "next/server";
import { logActionRaw } from "@/lib/audit";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

// POST /api/auth/login — Authentification manuelle simple
// Pose un cookie `atlas-session` + retourne le token pour stockage localStorage (fallback mobile)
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

  // Token simple : base64(userId:role:timestamp)
  const payload = `${user.id}:${user.role}:${Date.now()}`;
  const token = Buffer.from(payload).toString("base64");

  const userData = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    agency: user.agency,
  };

  // Créer la réponse — on retourne aussi le token pour localStorage (fallback)
  const res = NextResponse.json({
    ok: true,
    token,
    user: userData,
  });

  // Poser le cookie avec options maximales pour compatibilité Android/HTTPS
  res.cookies.set("atlas-session", token, {
    httpOnly: false, // accessible en JS pour fallback
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60, // 30 jours
    secure: false,
  });

  return res;
}

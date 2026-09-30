import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/api-auth";

// GET /api/users — Liste des utilisateurs
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const users = await db.user.findMany({
    orderBy: { createdAt: "desc" },
    // `updatedAt` versionne l'URL de la photo (/api/users/<id>/avatar?v=…) ;
    // `avatarUrl` (data URL) n'est jamais renvoyé dans cette liste.
    select: { id: true, email: true, name: true, role: true, agency: true, active: true, lastLoginAt: true, createdAt: true, updatedAt: true },
  });
  return NextResponse.json(users);
}

// POST /api/users — Créer un utilisateur
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const body = await req.json();

  if (!body.email || !body.name || !body.password) {
    return NextResponse.json({ error: "Email, nom et mot de passe requis" }, { status: 400 });
  }

  const existing = await db.user.findUnique({ where: { email: body.email.toLowerCase() } });
  if (existing) {
    return NextResponse.json({ error: "Cet email est déjà utilisé" }, { status: 409 });
  }

  const password = await bcrypt.hash(body.password, 10);
  const user = await db.user.create({
    data: {
      email: body.email.toLowerCase(),
      name: body.name,
      password,
      role: body.role || "agent",
      agency: body.agency || "Casablanca",
      active: body.active !== false,
    },
    select: { id: true, email: true, name: true, role: true, agency: true, active: true, createdAt: true },
  });

  await logAction({ action: "create", entity: "user", entityId: user.id, entityLabel: user.email });
  return NextResponse.json(user, { status: 201 });
}

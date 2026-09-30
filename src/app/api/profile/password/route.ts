import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import { validateNewPassword } from "@/lib/profile";

/**
 * POST /api/profile/password — Changement de mot de passe par l'utilisateur
 * connecté lui-même.
 *
 * Règles :
 *  - le mot de passe ACTUEL est exigé et vérifié (bcrypt) : un poste laissé
 *    ouvert ne suffit pas à s'approprier un compte ;
 *  - le compte modifié est toujours celui de la session (cookie signé) ;
 *  - la session en cours reste valide (le jeton porte l'identifiant, pas le
 *    mot de passe) : l'utilisateur n'est pas déconnecté après le changement.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  let body: { currentPassword?: unknown; newPassword?: unknown; confirmPassword?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  if (!currentPassword) {
    return NextResponse.json({ error: "Le mot de passe actuel est requis." }, { status: 400 });
  }

  const invalid = validateNewPassword(body.newPassword, body.confirmPassword, currentPassword);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  try {
    const account = await db.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, email: true, name: true, password: true },
    });
    if (!account) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }

    const valid = await bcrypt.compare(currentPassword, account.password);
    if (!valid) {
      // Journalisé : une série d'échecs est visible dans le journal d'audit.
      await logAction({
        action: "update",
        entity: "user",
        entityId: account.id,
        entityLabel: account.email,
        details: "Échec de changement de mot de passe (mot de passe actuel incorrect)",
      });
      return NextResponse.json(
        { error: "Mot de passe actuel incorrect." },
        { status: 400 },
      );
    }

    const hashed = await bcrypt.hash(body.newPassword as string, 10);
    await db.user.update({
      where: { id: account.id },
      data: { password: hashed },
      select: { id: true },
    });

    await logAction({
      action: "update",
      entity: "user",
      entityId: account.id,
      entityLabel: account.email,
      details: "Mot de passe modifié par l'utilisateur",
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("POST /api/profile/password", e);
    return NextResponse.json(
      { error: "Impossible de changer le mot de passe pour le moment." },
      { status: 500 },
    );
  }
}

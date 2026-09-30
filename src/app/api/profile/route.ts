import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import { isMissingAvatarColumnError } from "@/lib/avatar";
import {
  PROFILE_USER_SELECT,
  normalizeEmailAddress,
  normalizeFullName,
} from "@/lib/profile";

/**
 * Profil personnel de l'utilisateur CONNECTÉ.
 *
 * Les routes /api/users/** sont réservées aux administrateurs : un agent ou un
 * comptable n'avait donc aucun moyen de corriger son nom, son e-mail ou sa
 * photo. Ces routes-ci n'agissent que sur le compte de la session en cours
 * (l'identifiant vient du cookie signé, jamais du corps de la requête), donc
 * personne ne peut modifier le compte d'un autre — ni changer son propre rôle.
 *
 *  GET  /api/profile — identité complète (rôle, agence, dernière connexion…)
 *  PUT  /api/profile — met à jour le nom et l'e-mail
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `true` si l'utilisateur a une photo, sans renvoyer le data URL au client. */
async function hasAvatar(userId: string): Promise<boolean> {
  try {
    // `select` explicite : seule requête de l'application qui lit cette colonne
    // côté profil (elle n'est jamais incluse dans les autres lectures).
    const row = await db.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
    return !!row?.avatarUrl;
  } catch (e) {
    // Colonne absente (db push pas encore exécuté) → pas de photo, sans erreur.
    if (isMissingAvatarColumnError(e)) return false;
    throw e;
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  try {
    const user = await db.user.findUnique({
      where: { id: auth.user.id },
      select: PROFILE_USER_SELECT,
    });
    if (!user) {
      return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    }

    return NextResponse.json(
      { user, hasAvatar: await hasAvatar(user.id) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("GET /api/profile", e);
    return NextResponse.json(
      { error: "Impossible de charger votre profil pour le moment." },
      { status: 500 },
    );
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;

  let body: { name?: unknown; email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const name = normalizeFullName(body.name);
  if (!name.ok) return NextResponse.json({ error: name.error }, { status: 400 });

  const email = normalizeEmailAddress(body.email);
  if (!email.ok) return NextResponse.json({ error: email.error }, { status: 400 });

  try {
    // L'e-mail est l'identifiant de connexion : il doit rester unique.
    if (email.value !== auth.user.email.toLowerCase()) {
      const taken = await db.user.findUnique({
        where: { email: email.value },
        select: { id: true },
      });
      if (taken && taken.id !== auth.user.id) {
        return NextResponse.json(
          { error: "Cet e-mail est déjà utilisé par un autre compte." },
          { status: 409 },
        );
      }
    }

    const user = await db.user.update({
      where: { id: auth.user.id },
      data: { name: name.value, email: email.value },
      select: PROFILE_USER_SELECT,
    });

    const changes: string[] = [];
    if (name.value !== auth.user.name) changes.push(`nom : « ${auth.user.name} » → « ${name.value} »`);
    if (email.value !== auth.user.email.toLowerCase()) {
      changes.push(`e-mail : ${auth.user.email} → ${email.value}`);
    }
    await logAction({
      action: "update",
      entity: "user",
      entityId: user.id,
      entityLabel: user.email,
      details: changes.length ? `Profil personnel — ${changes.join(" · ")}` : "Profil personnel enregistré",
    });

    return NextResponse.json({ user, hasAvatar: await hasAvatar(user.id) });
  } catch (e) {
    console.error("PUT /api/profile", e);
    return NextResponse.json(
      { error: "Impossible d'enregistrer vos modifications pour le moment." },
      { status: 500 },
    );
  }
}

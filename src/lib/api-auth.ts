import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";

/**
 * Contrôle d'accès des routes API de l'application de gestion.
 *
 * Avant ce module, aucune route /api/** ne vérifiait la session : toutes les
 * données (clients, réservations, véhicules, factures, utilisateurs, sauvegardes)
 * étaient accessibles sans authentification. Chaque route sensible appelle
 * désormais `requireUser()` / `requireAdmin()`.
 */

export interface ApiUser {
  id: string;
  email: string;
  name: string;
  role: string;
  agency: string;
}

/**
 * Extrait le jeton de session : cookie `atlas-session` en priorité,
 * puis en-tête `Authorization: Bearer …` (clients API).
 */
export function extractSessionToken(req: NextRequest): string | null {
  const cookie = req.cookies?.get(SESSION_COOKIE)?.value;
  if (cookie) return cookie;

  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;

  return null;
}

/** Résout l'utilisateur connecté (signature vérifiée + utilisateur actif en base). */
export async function resolveApiUser(req: NextRequest): Promise<ApiUser | null> {
  const payload = await verifySessionToken(extractSessionToken(req));
  if (!payload) return null;

  try {
    const user = await db.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, role: true, agency: true, active: true },
    });
    if (!user || !user.active) return null;
    return { id: user.id, email: user.email, name: user.name, role: user.role, agency: user.agency };
  } catch {
    return null;
  }
}

type Guard = { ok: true; user: ApiUser } | { ok: false; response: NextResponse };

/** Exige une session valide. Sinon → 401 prêt à retourner. */
export async function requireUser(req: NextRequest): Promise<Guard> {
  const user = await resolveApiUser(req);
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentification requise. Veuillez vous reconnecter." },
        { status: 401 }
      ),
    };
  }
  return { ok: true, user };
}

/** Exige une session valide **et** le rôle administrateur. Sinon → 401 / 403. */
export async function requireAdmin(req: NextRequest): Promise<Guard> {
  const guard = await requireUser(req);
  if (!guard.ok) return guard;
  if (guard.user.role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Action réservée aux administrateurs." },
        { status: 403 }
      ),
    };
  }
  return guard;
}

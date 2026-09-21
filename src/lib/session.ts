import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  agency: string;
}

// Récupère l'utilisateur connecté côté serveur (à utiliser dans les Server Components et API routes)
export async function getServerUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  // Signature HMAC + expiration vérifiées (un cookie forgé est rejeté)
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  try {
    const user = await db.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, email: true, name: true, role: true, agency: true, active: true },
    });

    if (!user || !user.active) return null;
    return user;
  } catch {
    return null;
  }
}

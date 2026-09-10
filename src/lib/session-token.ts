/**
 * Jeton de session — signé (HMAC-SHA256), avec expiration.
 *
 * Format : v1.<userId>.<role>.<timestamp>.<hmacHex>
 * - Le HMAC couvre l'intégralité des champs : un jeton forgé est rejeté.
 * - Les anciens jetons non signés (base64 de "userId:role:ts") sont refusés :
 *   il suffit de se reconnecter une fois.
 *
 * Le calcul utilise Web Crypto (`crypto.subtle`), disponible côté Node et
 * côté Edge (middleware), ce qui permet de vérifier le jeton dans les deux
 * environnements avec le même code.
 */

export const SESSION_COOKIE = "atlas-session";
export const SESSION_MAX_AGE_S = 30 * 24 * 60 * 60; // 30 jours
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_S * 1000;
export const SESSION_VERSION = "v1";

/**
 * Secret de signature. En production, NEXTAUTH_SECRET doit être défini :
 * sans lui, les sessions ne sont pas fiables (avertissement explicite).
 */
export function sessionSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (secret && secret.length > 0) return secret;

  if (process.env.NODE_ENV === "production") {
    console.error(
      "[session] NEXTAUTH_SECRET manquant en production — définissez-le dans les " +
        "variables d'environnement (Vercel) pour sécuriser les sessions."
    );
  }
  // Repli de développement uniquement (le jeton reste signé, mais avec un secret public).
  return "atlas-dev-session-secret-change-me";
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(sessionSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toHex(sig);
}

/** Comparaison à temps constant (évite les attaques par timing). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface SessionPayload {
  userId: string;
  role: string;
  issuedAt: number;
}

/**
 * Lit le jeton de session d'une requête : cookie `atlas-session`, puis
 * en-tête `Authorization: Bearer …`.
 *
 * ⚠️ Le paramètre d'URL `?token=` a volontairement été retiré : il laissait
 * fuiter la session dans les journaux et l'historique de navigation.
 */
export function extractTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const [name, ...rest] = part.trim().split("=");
      if (name === SESSION_COOKIE && rest.length) {
        return decodeURIComponent(rest.join("="));
      }
    }
  }

  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;

  return null;
}

/** Crée un jeton signé pour un utilisateur. */
export async function signSessionToken(  userId: string,
  role: string,
  issuedAt: number = Date.now()
): Promise<string> {
  const payload = `${SESSION_VERSION}.${userId}.${role}.${issuedAt}`;
  const sig = await hmacHex(payload);
  return `${payload}.${sig}`;
}

/**
 * Vérifie un jeton : signature HMAC **et** expiration (30 jours).
 * Retourne le contenu, ou null si le jeton est invalide / forgé / expiré.
 */
export async function verifySessionToken(
  token: string | undefined | null
): Promise<SessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 5) return null;

  const [version, userId, role, tsRaw, provided] = parts;
  if (version !== SESSION_VERSION || !userId || !provided) return null;

  const issuedAt = Number(tsRaw);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return null;
  if (Date.now() - issuedAt > SESSION_MAX_AGE_MS) return null;

  const expected = await hmacHex(`${version}.${userId}.${role}.${tsRaw}`);
  if (!safeEqual(provided, expected)) return null;

  return { userId, role, issuedAt };
}

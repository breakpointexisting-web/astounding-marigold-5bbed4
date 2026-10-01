// =============================================================================
// Tasrih Saeq — jeton de téléversement signé (Phase 3) — ROUTES SERVEUR.
//
// Lie une URL de téléversement signée à : l'utilisateur qui l'a demandée,
// le chemin d'objet attribué et le périmètre (dossier / fiche client).
// La route de confirmation refuse un jeton dont le chemin, l'utilisateur
// ou le périmètre ne correspondraient pas (impossible de « confirmer » le
// fichier téléversé par un autre, ou de l'attacher à un autre dossier).
//
// Format : <base64url(JSON payload)>.<HMAC-SHA256 base64url> — le JSON
// évite tout problème de séparateur (les chemins contiennent des points,
// les identifiants des caractères variés). Même secret que les sessions
// (NEXTAUTH_SECRET), expiration courte (15 minutes).
// =============================================================================

import { createHmac, timingSafeEqual } from "crypto";
import { sessionSecret } from "@/lib/session-token";

const TOKEN_VERSION = "v1";
export const UPLOAD_TOKEN_MAX_AGE_S = 15 * 60; // 15 minutes

export interface UploadTokenScope {
  infractionId?: string | null;
  preDeclarationId?: string | null;
  reservationId?: string | null;
  clientId?: string | null;
}

export interface UploadTokenPayload {
  /** Version du format. */
  v: typeof TOKEN_VERSION;
  /** Chemin d'objet attribué (<ownerType>/<ownerId>/<uuid>.<ext>). */
  path: string;
  /** Utilisateur qui a demandé l'URL de téléversement. */
  userId: string;
  scope: UploadTokenScope;
  /** Expiration (epoch ms). */
  exp: number;
}

function hmac(message: string): string {
  return createHmac("sha256", sessionSecret()).update(message).digest("base64url");
}

function toB64u(value: object): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function fromB64u<T>(value: string): T | null {
  try {
    return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** Signe un jeton de téléversement (route d'initiation). */
export function signUploadToken(
  payload: Omit<UploadTokenPayload, "v" | "exp"> & { exp?: number }
): string {
  const body: UploadTokenPayload = {
    v: TOKEN_VERSION,
    path: payload.path,
    userId: payload.userId,
    scope: payload.scope || {},
    exp: payload.exp ?? Date.now() + UPLOAD_TOKEN_MAX_AGE_S * 1000,
  };
  const encoded = toB64u(body);
  return `${encoded}.${hmac(encoded)}`;
}

/**
 * Vérifie un jeton : signature, version, expiration, et correspondance
 * EXACTE du chemin, de l'utilisateur et du périmètre. Retourne le contenu
 * ou null si invalide.
 */
export function verifyUploadToken(
  token: string | undefined | null,
  expected: { path: string; userId: string; scope: UploadTokenScope }
): UploadTokenPayload | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!encoded || !signature) return null;

  // Signature (comparaison à temps constant via buffers de même longueur).
  const expectedSig = Buffer.from(hmac(encoded));
  const providedSig = Buffer.from(signature);
  if (expectedSig.length !== providedSig.length || !timingSafeEqual(expectedSig, providedSig)) {
    return null;
  }

  const payload = fromB64u<UploadTokenPayload>(encoded);
  if (!payload) return null;
  if (payload.v !== TOKEN_VERSION) return null;
  if (typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
  if (payload.path !== expected.path || payload.userId !== expected.userId) return null;

  // Correspondance EXACTE du périmètre (champ par champ).
  const a = payload.scope || {};
  const b = expected.scope || {};
  const sameScope =
    (a.infractionId || null) === (b.infractionId || null) &&
    (a.preDeclarationId || null) === (b.preDeclarationId || null) &&
    (a.reservationId || null) === (b.reservationId || null) &&
    (a.clientId || null) === (b.clientId || null);
  if (!sameScope) return null;

  return payload;
}

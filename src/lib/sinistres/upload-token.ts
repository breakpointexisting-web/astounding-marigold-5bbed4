// =============================================================================
// Sinistres — phase 3 : jeton de téléversement signé — ROUTES SERVEUR.
//
// Même principe éprouvé que `lib/tasrih/upload-token.ts`, avec un périmètre
// propre aux sinistres. Le jeton lie une URL de téléversement signée à :
// l'utilisateur qui l'a demandée, le chemin d'objet attribué, l'agence, le
// sinistre et le TYPE de pièce annoncé.
//
// La route de confirmation refuse un jeton dont l'un de ces champs ne
// correspond pas : impossible de confirmer le fichier d'un autre, de le
// rattacher à un autre sinistre, de changer d'agence, ou de faire passer
// une pièce pour un autre type que celui validé à l'initiation.
//
// Format : <base64url(JSON)>.<HMAC-SHA256 base64url>, secret de session,
// expiration courte (15 minutes).
// =============================================================================

import { createHmac, timingSafeEqual } from "crypto";
import { sessionSecret } from "@/lib/session-token";

const TOKEN_VERSION = "s1";
export const UPLOAD_TOKEN_MAX_AGE_S = 15 * 60; // 15 minutes

export interface SinistreUploadScope {
  agencyId: string;
  sinistreId: string;
  /** Type de pièce validé à l'initiation (cf. TYPES_DOCUMENT_SINISTRE). */
  type: string;
  /** Vue de photo, le cas échéant. */
  vue?: string | null;
}

export interface SinistreUploadTokenPayload {
  v: typeof TOKEN_VERSION;
  /** Chemin attribué : <agence>/sinistres/<sinistre>/<uuid>.<ext>. */
  path: string;
  userId: string;
  scope: SinistreUploadScope;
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
export function signSinistreUploadToken(
  payload: Omit<SinistreUploadTokenPayload, "v" | "exp"> & { exp?: number }
): string {
  const body: SinistreUploadTokenPayload = {
    v: TOKEN_VERSION,
    path: payload.path,
    userId: payload.userId,
    scope: {
      agencyId: payload.scope.agencyId,
      sinistreId: payload.scope.sinistreId,
      type: payload.scope.type,
      vue: payload.scope.vue ?? null,
    },
    exp: payload.exp ?? Date.now() + UPLOAD_TOKEN_MAX_AGE_S * 1000,
  };
  const encoded = toB64u(body);
  return `${encoded}.${hmac(encoded)}`;
}

/**
 * Vérifie un jeton : signature, version, expiration, puis correspondance
 * EXACTE du chemin, de l'utilisateur et de chaque champ du périmètre.
 */
export function verifySinistreUploadToken(
  token: string | undefined | null,
  expected: { path: string; userId: string; scope: SinistreUploadScope }
): SinistreUploadTokenPayload | null {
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

  const payload = fromB64u<SinistreUploadTokenPayload>(encoded);
  if (!payload) return null;
  if (payload.v !== TOKEN_VERSION) return null;
  if (typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
  if (payload.path !== expected.path || payload.userId !== expected.userId) return null;

  const a = payload.scope || ({} as SinistreUploadScope);
  const b = expected.scope;
  const sameScope =
    a.agencyId === b.agencyId &&
    a.sinistreId === b.sinistreId &&
    a.type === b.type &&
    (a.vue || null) === (b.vue || null);
  if (!sameScope) return null;

  return payload;
}

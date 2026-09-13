// ============================================================
// Lien de signature — token stateless, HMAC-SHA256.
// Le site public expose /signature/<token> où token = <reference>.<hmac>.
// L'application de gestion génère ici le MÊME token afin de pouvoir
// envoyer le lien par email directement, sans passer par le site.
//
// ⚠️ SIGNATURE_SECRET doit être IDENTIQUE entre l'app et le site public
//    (sinon le site rejettera le lien comme « invalide ou expiré »).
// ============================================================

import { createHmac } from "crypto";

// Secret de repli (dev/démo) — identique à celui du site public pour que
// les liens restent valides même en local sans variable d'environnement.
const FALLBACK_SECRET = "ahmed-red-cars-dev-secret-change-me";

function secret(): string {
  return process.env.SIGNATURE_SECRET || FALLBACK_SECRET;
}

/** HMAC hex d'un message donné. */
function hmac(message: string): string {
  return createHmac("sha256", secret()).update(message).digest("hex");
}

/** Génère le token signé pour une référence de réservation. */
export function makeSignatureToken(reference: string): string {
  return `${reference}.${hmac(reference)}`;
}

/**
 * Construit l'URL publique de signature pour un client.
 * Retourne une chaîne vide si SITE_PUBLIC_URL n'est pas configuré.
 */
export function signatureUrl(reference: string): string {
  const base = (process.env.SITE_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (!base) return "";
  return `${base}/signature/${makeSignatureToken(reference)}`;
}

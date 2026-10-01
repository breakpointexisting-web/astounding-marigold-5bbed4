// =============================================================================
// Tasrih Saeq — Supabase Storage (Phase 3) — ROUTES SERVEUR UNIQUEMENT.
//
// Client REST minimaliste du bucket Storage PRIVÉ « tasrih-documents »
// (créé manuellement par l'agence). Aucune dépendance supplémentaire :
// des appels fetch vers l'API REST officielle de Supabase Storage.
//
// ⚠️ SÉCURITÉ :
//  - SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY ne sont lues QUE dans ce
//    fichier, utilisé uniquement par des routes serveur. Elles ne sont
//    JAMAIS envoyées au navigateur (aucune variable NEXT_PUBLIC_*) et ne
//    servent JAMAIS à des requêtes de base de données (la base passe par
//    DATABASE_URL / Prisma, comme toujours).
//  - Le bucket est privé : aucune URL publique, aucune Data URL. La
//    lecture passe par des URL signées à durée très courte (60 s).
//  - Ce fichier ne doit JAMAIS être importé depuis un composant client.
// =============================================================================

import { TASRIH_DOCUMENTS_BUCKET } from "@/lib/tasrih/documents";

/** Base de l'API Storage (ex. https://<project>.supabase.co). */
function storageBaseUrl(): string | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return url.replace(/\/+$/, "");
}

function serviceHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...extra,
  };
}

/** Vrai si le stockage documents est configuré (variables présentes). */
export function tasrihStorageConfigured(): boolean {
  return storageBaseUrl() !== null;
}

export class TasrihStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TasrihStorageError";
  }
}

function requireBaseUrl(): string {
  const base = storageBaseUrl();
  if (!base) {
    throw new TasrihStorageError(
      "Stockage des documents non configuré : définissez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (routes serveur uniquement)."
    );
  }
  return base;
}

/**
 * URL de téléversement signée (durée courte) : le NAVIGATEUR enverra le
 * fichier DIRECTEMENT au bucket — la limite de 4,5 Mo des fonctions Vercel
 * n'est jamais atteinte, la clé de service ne quitte jamais le serveur.
 *
 * Retour : { url } — URL absolue (jeton dans la query string, aucune clé).
 */
export async function createUploadSignedUrl(
  objectPath: string,
  expiresIn = 300
): Promise<{ url: string; token: string; path: string }> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/storage/v1/object/upload/sign/${TASRIH_DOCUMENTS_BUCKET}/${objectPath}`,
    {
      method: "POST",
      headers: serviceHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ expiresIn }),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new TasrihStorageError(
      `Création de l'URL de téléversement impossible (stockage, code ${res.status}).`
    );
  }
  const data = (await res.json()) as { url?: string; signedURL?: string; token?: string; path?: string };
  // Selon les versions du serveur Storage, le champ relatif est `url` ou
  // `signedURL` (ex. /object/upload/sign/<bucket>/<path>?token=…).
  const relative = data.url || data.signedURL;
  if (!relative) throw new TasrihStorageError("Réponse du stockage invalide (URL signée absente).");
  return {
    url: `${base}/storage/v1${relative.startsWith("/") ? relative : `/${relative}`}`,
    token: data.token || "",
    path: data.path || objectPath,
  };
}

/**
 * URL de LECTURE signée (60 secondes par défaut). Créée uniquement par la
 * route de consultation, après vérification de session + permission et
 * journalisation de l'accès. Jamais présente dans le HTML ni dans l'état
 * client avant le clic.
 */
export async function createSignedReadUrl(objectPath: string, expiresIn = 60): Promise<string> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/storage/v1/object/sign/${TASRIH_DOCUMENTS_BUCKET}/${objectPath}`,
    {
      method: "POST",
      headers: serviceHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ expiresIn }),
      cache: "no-store",
    }
  );
  if (!res.ok) {
    throw new TasrihStorageError(`Signature de l'URL de lecture impossible (code ${res.status}).`);
  }
  const data = (await res.json()) as { signedURL?: string };
  if (!data.signedURL) throw new TasrihStorageError("Réponse du stockage invalide (URL signée absente).");
  return `${base}/storage/v1${data.signedURL.startsWith("/") ? data.signedURL : `/${data.signedURL}`}`;
}

/** Télécharge l'objet côté serveur (vérification post-téléversement). */
export async function downloadObject(objectPath: string): Promise<Uint8Array | null> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/storage/v1/object/${TASRIH_DOCUMENTS_BUCKET}/${objectPath}`,
    { headers: serviceHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

/** Téléverse un objet côté serveur (dossier PDF unique, contrat signé). */
export async function uploadObject(
  objectPath: string,
  bytes: Uint8Array,
  contentType: string
): Promise<void> {
  const base = requireBaseUrl();
  const res = await fetch(
    `${base}/storage/v1/object/${TASRIH_DOCUMENTS_BUCKET}/${objectPath}`,
    {
      method: "POST",
      headers: serviceHeaders({
        "Content-Type": contentType,
        "x-upsert": "false", // jamais d'écrasement : chemin UUID unique
        "cache-control": "private, max-age=0, no-store",
      }),
      body: bytes as unknown as BodyInit,
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new TasrihStorageError(
      `Téléversement vers le stockage impossible (code ${res.status}${detail ? ` : ${detail.slice(0, 120)}` : ""}).`
    );
  }
}

/** Supprime l'objet (vérification post-téléversement échouée). */
export async function deleteObject(objectPath: string): Promise<void> {
  try {
    const base = requireBaseUrl();
    await fetch(`${base}/storage/v1/object/${TASRIH_DOCUMENTS_BUCKET}/${objectPath}`, {
      method: "DELETE",
      headers: serviceHeaders(),
      cache: "no-store",
    });
  } catch {
    // La suppression de l'objet est un nettoyage : ne jamais masquer
    // l'erreur de validation d'origine.
  }
}

// =============================================================================
// Tasrih Saeq — Supabase Storage — ROUTES SERVEUR UNIQUEMENT.
//
// Depuis la phase 3 du module Sinistres, l'implémentation REST est partagée :
// `lib/storage/bucket.ts` porte le code, ce fichier ne fait que le lier au
// bucket « tasrih-documents ». Les signatures exportées sont INCHANGÉES, les
// six routes qui les importent n'ont pas bougé.
//
// ⚠️ SÉCURITÉ : voir `lib/storage/bucket.ts`. Ne jamais importer depuis un
// composant client.
// =============================================================================

import { TASRIH_DOCUMENTS_BUCKET } from "@/lib/tasrih/documents";
import { StorageError, createBucketClient, storageConfigured } from "@/lib/storage/bucket";

const bucket = createBucketClient(TASRIH_DOCUMENTS_BUCKET);

/** Vrai si le stockage documents est configuré (variables présentes). */
export function tasrihStorageConfigured(): boolean {
  return storageConfigured();
}

/** Conservé pour la compatibilité des `catch (e) { e instanceof TasrihStorageError }`. */
export { StorageError as TasrihStorageError };

export const createUploadSignedUrl = bucket.createUploadSignedUrl;
export const createSignedReadUrl = bucket.createSignedReadUrl;
export const downloadObject = bucket.downloadObject;
export const uploadObject = bucket.uploadObject;
export const deleteObject = bucket.deleteObject;

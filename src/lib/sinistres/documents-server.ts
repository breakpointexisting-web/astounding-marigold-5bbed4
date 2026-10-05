// =============================================================================
// Sinistres — phase 3 : aides SERVEUR pour les pièces du dossier.
//
// Ne jamais importer depuis un composant client : ce module touche la base
// et le stockage objet.
// =============================================================================

import { createBucketClient } from "@/lib/storage/bucket";
import { SINISTRE_DOCUMENTS_BUCKET, type DocumentSinistre } from "@/lib/sinistres/documents";

/** Client lié au bucket privé des sinistres (créé par la migration phase 1). */
export const sinistreBucket = createBucketClient(SINISTRE_DOCUMENTS_BUCKET);

/**
 * Colonnes renvoyées au navigateur.
 *
 * ⚠️ `storagePath` est VOLONTAIREMENT ABSENT : aucun chemin de stockage ne
 * doit apparaître dans une réponse JSON, dans le HTML ni dans l'état client.
 * La lecture passe par POST .../documents/[docId]/view, qui journalise
 * l'accès et renvoie une URL signée de 60 secondes.
 */
export const SINISTRE_DOCUMENT_SELECT = {
  id: true,
  typeDocument: true,
  vuePhoto: true,
  nomFichier: true,
  mimeType: true,
  tailleOctets: true,
  tailleOriginaleOctets: true,
  largeurPx: true,
  hauteurPx: true,
  uploadedBy: true,
  createdAt: true,
} as const;

/** Convertit une ligne Prisma en objet sûr pour le client. */
export function toSafeDocument(row: {
  id: string;
  typeDocument: string;
  vuePhoto: string | null;
  nomFichier: string;
  mimeType: string;
  tailleOctets: bigint | number;
  tailleOriginaleOctets: bigint | number | null;
  largeurPx: number | null;
  hauteurPx: number | null;
  uploadedBy: string | null;
  createdAt: Date | string;
}): DocumentSinistre {
  return {
    id: row.id,
    type: row.typeDocument,
    vue: row.vuePhoto,
    nomFichier: row.nomFichier,
    mimeType: row.mimeType,
    // BigInt ne passe pas JSON.stringify : conversion explicite.
    tailleOctets: Number(row.tailleOctets),
    tailleOrigineOctets:
      row.tailleOriginaleOctets === null || row.tailleOriginaleOctets === undefined
        ? null
        : Number(row.tailleOriginaleOctets),
    largeurPx: row.largeurPx,
    hauteurPx: row.hauteurPx,
    createdAt:
      typeof row.createdAt === "string" ? row.createdAt : row.createdAt.toISOString(),
    uploadedBy: row.uploadedBy,
  };
}

/** Dimensions d'une image, mesurées côté serveur. Jamais bloquant. */
export async function mesurerImage(
  bytes: Uint8Array,
  mime: string
): Promise<{ largeur: number | null; hauteur: number | null }> {
  if (!mime.startsWith("image/")) return { largeur: null, hauteur: null };
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(Buffer.from(bytes)).metadata();
    return { largeur: meta.width ?? null, hauteur: meta.height ?? null };
  } catch {
    // Mesure décorative : une image non décodable par sharp reste une pièce
    // valide (le type réel a déjà été confirmé par les magic bytes).
    return { largeur: null, hauteur: null };
  }
}

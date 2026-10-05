// =============================================================================
// Détection du type RÉEL d'un fichier par ses premiers octets (magic bytes).
//
// Extrait de `lib/tasrih/documents.ts` pour être partagé avec le module
// Sinistres. Le code est inchangé ; `lib/tasrih/documents.ts` le réexporte.
//
// Le type MIME déclaré par le navigateur n'est JAMAIS pris en compte : il est
// trivialement falsifiable et un `.pdf` renommé peut contenir n'importe quoi.
// Cette fonction est la seule source de vérité, côté serveur, après
// téléchargement de l'objet effectivement déposé dans le bucket.
// =============================================================================

export interface RealFileType {
  /** Type MIME réel, déduit du contenu (jamais du type déclaré). */
  mime: string;
  /** Extension canonique utilisée dans le chemin de stockage. */
  ext: string;
}

/** Types acceptés par les buckets documents (tasrih-documents, sinistre-documents). */
export const ALLOWED_DOC_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Attribut `accept` des champs de téléversement (PDF + JPEG + PNG + WebP). */
export const DOCUMENT_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";

/**
 * Détecte le type RÉEL d'un fichier par ses premiers octets.
 * Retourne null pour tout contenu non autorisé (le type déclaré par le
 * client n'est JAMAIS pris en compte).
 *
 *  - PDF  : 25 50 44 46 (« %PDF »)            — 4 octets suffisent
 *  - JPEG : FF D8 FF                          — 3 octets
 *  - PNG  : 89 50 4E 47 0D 0A 1A 0A           — 8 octets
 *  - WebP : « RIFF » … « WEBP » (octets 8–11) — 12 octets
 */
export function detectRealFileType(bytes: Uint8Array): RealFileType | null {
  if (!bytes || bytes.length < 3) return null;

  // PDF — %PDF
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return { mime: "application/pdf", ext: "pdf" };
  }
  // JPEG — FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // PNG — 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }
  // WebP — « RIFF » + taille + « WEBP »
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

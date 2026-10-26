// =============================================================================
// Sinistres — phase 3 : COMPRESSION D'IMAGE CÔTÉ NAVIGATEUR.
//
// Pourquoi côté client et pas avec `sharp` côté serveur :
//  - le téléversement est DIRECT vers le bucket (URL signée), le fichier ne
//    transite jamais par une fonction Vercel — sa limite de corps de 4,5 Mo
//    n'est donc jamais rencontrée, mais encore faut-il que la photo parte ;
//  - une photo de smartphone marocain courante pèse 4 à 12 Mo, au-delà de la
//    limite de 10 Mo du bucket : sans compression, l'agent verrait un échec ;
//  - sur une connexion 4G d'agence, envoyer 400 Ko au lieu de 8 Mo change
//    radicalement le temps de dépôt sur le lieu du sinistre.
//
// Ce module ne s'exécute QUE dans le navigateur (canvas, createImageBitmap).
// Les PDF et les fichiers déjà légers passent tels quels.
// =============================================================================

/** Côté le plus long après redimensionnement (aligné sur le module Tasrih). */
export const PHOTO_DIMENSION_MAX = 1600;
/** Qualité JPEG : compromis lisibilité d'un dégât / poids. */
export const PHOTO_QUALITE_JPEG = 0.72;
/** En dessous, la compression n'en vaut pas la peine. */
export const SEUIL_COMPRESSION_OCTETS = 400 * 1024;

export interface ResultatCompression {
  /** Fichier à téléverser (l'original s'il n'a pas été recompressé). */
  fichier: File;
  /** Taille d'origine, pour informer l'utilisateur du gain. */
  tailleOrigine: number;
  tailleFinale: number;
  compresse: boolean;
  largeur: number | null;
  hauteur: number | null;
}

function estImage(file: File): boolean {
  return /^image\/(jpeg|png|webp)$/.test(file.type);
}

/**
 * Compresse une image : redimensionnement du côté le plus long à 1600 px
 * puis ré-encodage JPEG.
 *
 * `imageOrientation: "from-image"` applique l'orientation EXIF : sans cela,
 * une photo prise en portrait avec un téléphone ressort couchée une fois
 * passée par le canvas (le canvas ignore l'EXIF).
 */
export async function compresserImage(
  file: File,
  options: { dimensionMax?: number; qualite?: number } = {}
): Promise<ResultatCompression> {
  const tailleOrigine = file.size;
  const base: ResultatCompression = {
    fichier: file,
    tailleOrigine,
    tailleFinale: tailleOrigine,
    compresse: false,
    largeur: null,
    hauteur: null,
  };

  if (typeof window === "undefined" || !estImage(file)) return base;

  const dimensionMax = options.dimensionMax ?? PHOTO_DIMENSION_MAX;
  const qualite = options.qualite ?? PHOTO_QUALITE_JPEG;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Format exotique ou navigateur sans createImageBitmap : on envoie
    // l'original, le serveur refusera s'il dépasse la limite du bucket.
    return base;
  }

  const { width, height } = bitmap;
  const facteur = Math.min(1, dimensionMax / Math.max(width, height));
  const cible = {
    largeur: Math.max(1, Math.round(width * facteur)),
    hauteur: Math.max(1, Math.round(height * facteur)),
  };

  // Image déjà petite ET légère : inutile de la ré-encoder (on éviterait
  // surtout de dégrader une capture d'écran de document, nette par nature).
  if (facteur === 1 && tailleOrigine <= SEUIL_COMPRESSION_OCTETS) {
    bitmap.close?.();
    return { ...base, largeur: width, hauteur: height };
  }

  const canvas = document.createElement("canvas");
  canvas.width = cible.largeur;
  canvas.height = cible.hauteur;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close?.();
    return base;
  }
  // Fond blanc : un PNG transparent ré-encodé en JPEG donnerait du noir.
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, cible.largeur, cible.hauteur);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, cible.largeur, cible.hauteur);
  bitmap.close?.();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", qualite)
  );
  if (!blob || blob.size >= tailleOrigine) {
    // La « compression » a grossi le fichier (petit PNG à plat) : on garde
    // l'original, qui reste valide.
    return { ...base, largeur: width, hauteur: height };
  }

  const nom = file.name.replace(/\.[^.]+$/, "") || "photo";
  return {
    fichier: new File([blob], `${nom}.jpg`, { type: "image/jpeg", lastModified: Date.now() }),
    tailleOrigine,
    tailleFinale: blob.size,
    compresse: true,
    largeur: cible.largeur,
    hauteur: cible.hauteur,
  };
}

/** URL d'aperçu locale (à révoquer avec `revokeApercu`). */
export function creerApercu(file: File): string | null {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) return null;
  return URL.createObjectURL(file);
}

export function revokeApercu(url: string | null | undefined): void {
  if (url) URL.revokeObjectURL(url);
}

/** Convertit une data URL (croquis, signature) en File téléversable. */
export function dataUrlVersFichier(dataUrl: string, nom: string): File | null {
  const match = /^data:([^;,]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const [, mime, base64] = match;
  try {
    const binaire = atob(base64);
    const octets = new Uint8Array(binaire.length);
    for (let i = 0; i < binaire.length; i += 1) octets[i] = binaire.charCodeAt(i);
    return new File([octets], nom, { type: mime });
  } catch {
    return null;
  }
}

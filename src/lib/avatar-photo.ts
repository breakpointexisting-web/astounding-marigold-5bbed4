/**
 * Lecture + recadrage de la photo de profil (client uniquement — DOM requis).
 *
 * La photo choisie (souvent 3 à 10 Mo depuis un téléphone) est décodée, recadrée
 * au centre en carré, réduite à 256 px et ré-encodée en JPEG : le corps de la
 * requête reste sous ~30 Ko, donc très loin des limites de plateforme
 * (Vercel : 4,5 Mo) qui faisaient échouer silencieusement les imports.
 *
 * Le serveur re-traite ensuite l'image avec sharp : ce module optimise le
 * transfert et donne un aperçu immédiat, il ne remplace pas la validation.
 */

import { AVATAR_MAX_DATA_URL_CHARS, AVATAR_MAX_INPUT_BYTES, AVATAR_SIZE } from "@/lib/avatar";

/** Qualités JPEG essayées par ordre décroissant jusqu'à passer sous le plafond. */
const JPEG_QUALITIES = [0.9, 0.8, 0.65, 0.5];

export class AvatarPhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AvatarPhotoError";
  }
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) {
        reject(new AvatarPhotoError("Impossible de lire cette image."));
        return;
      }
      resolve(dataUrl);
    };
    reader.onerror = () => reject(new AvatarPhotoError("Impossible de lire cette image."));
    reader.readAsDataURL(file);
  });
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new AvatarPhotoError(
          "Impossible d'afficher cette image. Les formats HEIC/AVIF ne sont pas toujours lisibles : convertissez la photo en JPG ou PNG, puis réessayez.",
        ),
      );
    img.src = dataUrl;
  });
}

/**
 * Lit un fichier image et renvoie un data URL JPEG carré de 256 px, recadré
 * au centre (comme un avatar rond l'affichera).
 *
 * @throws {AvatarPhotoError} message prêt à afficher à l'utilisateur.
 */
export async function readAndCompressAvatar(file: File): Promise<string> {
  if (file.size > AVATAR_MAX_INPUT_BYTES) {
    throw new AvatarPhotoError(
      `Image trop volumineuse (max ${Math.round(AVATAR_MAX_INPUT_BYTES / 1_000_000)} Mo). Choisissez une photo plus légère.`,
    );
  }
  // Certains gestionnaires de fichiers ne renseignent pas le type MIME :
  // on ne bloque que si le type est explicitement autre chose qu'une image.
  if (file.type && !file.type.startsWith("image/")) {
    throw new AvatarPhotoError("Format non pris en charge : choisissez une image (JPG, PNG, WebP…).");
  }

  const sourceDataUrl = await readAsDataURL(file);
  const img = await decodeImage(sourceDataUrl);

  const { naturalWidth, naturalHeight } = img;
  if (!naturalWidth || !naturalHeight) {
    throw new AvatarPhotoError("Impossible de lire cette image.");
  }

  // Recadrage centré : on prend le plus grand carré possible dans la source.
  const side = Math.min(naturalWidth, naturalHeight);
  const sx = Math.round((naturalWidth - side) / 2);
  const sy = Math.round((naturalHeight - side) / 2);
  const target = Math.min(AVATAR_SIZE, side) || AVATAR_SIZE;

  const canvas = document.createElement("canvas");
  canvas.width = target;
  canvas.height = target;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new AvatarPhotoError("Votre navigateur ne permet pas de traiter cette image.");
  }
  // Fond blanc : évite un fond noir quand la source est transparente (PNG).
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, target, target);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);

  for (const quality of JPEG_QUALITIES) {
    const out = canvas.toDataURL("image/jpeg", quality);
    if (out.length <= AVATAR_MAX_DATA_URL_CHARS) return out;
  }
  throw new AvatarPhotoError(
    "Même après compression, l'image reste trop volumineuse. Essayez une autre photo.",
  );
}

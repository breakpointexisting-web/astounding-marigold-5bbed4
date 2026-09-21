/**
 * Lecture + normalisation des photos de véhicules (client uniquement).
 *
 * Objectifs :
 *  - Réduire systématiquement la photo (canvas → JPEG ≤ 1600 px) pour rester
 *    très loin des limites de corps de requête des plateformes (Vercel : 4,5 Mo).
 *    Un fichier de 12 Mo envoyé en base64 (~16 Mo JSON) « refusait » l'import
 *    en HTTP 413 silencieux. Après recompression, un data URL tient en < 1 Mo.
 *  - Normaliser les formats exotiques (HEIC iPhone, WebP, PNG…) en JPEG standard
 *    lisible partout. Sans cela, une photo HEIC s'affiche dans l'app de gestion
 *    (le navigateur accepte le data URL brut) mais pas sur le site public
 *    (servie avec `nosniff` et un Content-Type parfois inexact).
 *  - Produire des messages d'erreur clairs quand le navigateur ne sait pas
 *    décoder le fichier (au lieu d'un import qui « refuse » sans explication).
 *
 * Ce module utilise DOM (Image/canvas) : à n'appeler que depuis un composant client.
 */

/** Taille max du fichier brut accepté par le sélecteur (avant recompression). */
export const VEHICLE_PHOTO_MAX_INPUT_BYTES = 15_000_000;

/**
 * Plafond du data URL produit (~1,1 Mo binaires). Sert de garde-fou côté client
 * et côté API ; largement au-dessus d'une photo 1600 px compressée (~200-500 Ko).
 */
export const VEHICLE_PHOTO_MAX_DATA_URL_CHARS = 1_500_000;

/** Dimension maximale (plus grand côté) après redimensionnement. */
const MAX_DIMENSION = 1600;

/** Qualités JPEG essayées par ordre décroissant jusqu'à passer sous le plafond. */
const JPEG_QUALITIES = [0.85, 0.7, 0.55, 0.4];

export class VehiclePhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VehiclePhotoError";
  }
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) {
        reject(new VehiclePhotoError("Impossible de lire cette image"));
        return;
      }
      resolve(dataUrl);
    };
    reader.onerror = () =>
      reject(new VehiclePhotoError("Impossible de lire cette image"));
    reader.readAsDataURL(file);
  });
}

function decodeImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new VehiclePhotoError(
          "Impossible d'afficher cette image. Les formats HEIC/AVIF ne sont pas toujours lisibles : convertissez la photo en JPG ou PNG, puis réessayez.",
        ),
      );
    img.src = dataUrl;
  });
}

/**
 * Lit un fichier image, le décode (formats natifs du navigateur, HEIC compris
 * sur Safari/iOS), le redimensionne et le ré-encode en JPEG léger.
 *
 * @throws {VehiclePhotoError} message prêt à afficher à l'utilisateur.
 */
export async function readAndCompressVehiclePhoto(file: File): Promise<string> {
  if (file.size > VEHICLE_PHOTO_MAX_INPUT_BYTES) {
    throw new VehiclePhotoError(
      "Image trop volumineuse (max 15 Mo). Choisissez une photo plus légère.",
    );
  }
  // Certains fichiers (gestionnaires de fichiers Android, exports Windows)
  // n'ont pas de MIME : on tente le décodage dans tous les cas.
  if (file.type && !file.type.startsWith("image/")) {
    throw new VehiclePhotoError(
      "Format non pris en charge : choisissez une image (JPG, PNG, WebP…)",
    );
  }

  const sourceDataUrl = await readAsDataURL(file);
  const img = await decodeImage(sourceDataUrl);

  const { naturalWidth, naturalHeight } = img;
  if (!naturalWidth || !naturalHeight) {
    throw new VehiclePhotoError("Impossible de lire cette image");
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new VehiclePhotoError(
      "Votre navigateur ne permet pas de traiter cette image",
    );
  }
  // Fond blanc : évite un fond noir quand la source a de la transparence (PNG).
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  for (const quality of JPEG_QUALITIES) {
    const out = canvas.toDataURL("image/jpeg", quality);
    if (out.length <= VEHICLE_PHOTO_MAX_DATA_URL_CHARS) {
      return out;
    }
  }
  throw new VehiclePhotoError(
    "Même après compression, l'image reste trop volumineuse. Essayez une photo moins large.",
  );
}

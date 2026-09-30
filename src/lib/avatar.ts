/**
 * Photo de profil — helpers partagés (aucun DOM, aucun Prisma).
 *
 * Le même principe que la photo de véhicule est appliqué :
 *  - la photo est stockée en data URL dans `User.avatarUrl` ;
 *  - cette colonne est omise GLOBALEMENT (cf. `src/lib/db.ts`) pour ne jamais
 *    partir dans les payloads JSON (egress) ;
 *  - l'affichage passe par `<img src="/api/users/<id>/avatar?v=<updatedAt>">`,
 *    servi en binaire et mis en cache grâce à l'URL versionnée.
 *
 * Une photo de profil est petite par construction : carré de 256 px,
 * ~10 à 30 Ko en JPEG.
 */

/** Côté du carré final (photo recadrée au centre). */
export const AVATAR_SIZE = 256;

/** Taille max du fichier choisi par l'utilisateur, avant compression. */
export const AVATAR_MAX_INPUT_BYTES = 10_000_000;

/**
 * Plafond du data URL accepté par l'API (~500 Ko binaires). Très au-dessus
 * d'un carré 256 px (~30 Ko) : sert de garde-fou, pas de contrainte réelle.
 */
export const AVATAR_MAX_DATA_URL_CHARS = 700_000;

/**
 * Message affiché tant que la colonne `User.avatarUrl` n'existe pas en base
 * (schéma Prisma mis à jour mais `db push` pas encore exécuté). Le reste de
 * l'application continue de fonctionner : seules les photos sont indisponibles.
 */
export const AVATAR_MIGRATION_HINT =
  "La photo de profil n'est pas encore activée en base de données. Exécutez « npm run db:push » (une seule fois) pour ajouter la colonne, puis réessayez.";

/**
 * Détecte l'erreur Prisma « colonne inconnue » liée à la photo de profil :
 *  - P2022 : la colonne n'existe pas encore dans la base ;
 *  - erreur de validation : le client Prisma généré ne connaît pas le champ.
 */
export function isMissingAvatarColumnError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === "P2022") return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /avatarUrl/i.test(message);
}

/** `[\s\S]` plutôt que le flag `s` (cible ES2017 du tsconfig). */
const DATA_URL_RE = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i;

export interface ParsedDataUrl {
  mime: string;
  base64: string;
}

/**
 * Valide et découpe un data URL d'image. Retourne `null` si la valeur n'est
 * pas un data URL image base64 exploitable.
 */
export function parseImageDataUrl(value: unknown): ParsedDataUrl | null {
  if (typeof value !== "string") return null;
  const match = DATA_URL_RE.exec(value.trim());
  if (!match) return null;
  const base64 = match[2].trim();
  if (!base64) return null;
  return { mime: match[1].toLowerCase(), base64 };
}

/**
 * URL d'affichage de la photo d'un utilisateur.
 * `version` (updatedAt) invalide le cache dès que le compte change.
 */
export function avatarSrc(
  userId: string,
  version?: string | number | Date | null,
): string {
  if (!userId) return "";
  const base = `/api/users/${encodeURIComponent(userId)}/avatar`;
  if (version === undefined || version === null || version === "") return base;
  const stamp =
    version instanceof Date
      ? version.getTime()
      : typeof version === "number"
        ? version
        : Date.parse(version) || version;
  return `${base}?v=${encodeURIComponent(String(stamp))}`;
}

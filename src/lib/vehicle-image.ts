/**
 * Validation / normalisation de `Vehicle.imageUrl` côté API (app de gestion).
 *
 * La colonne stocke soit :
 *  - un data URL base64 `data:image/...;base64,...` (photo importée depuis la
 *    flotte) — c'est ce que le site public décode et sert en binaire ;
 *  - une URL http(s) externe ;
 *  - un chemin local commençant par « / » (données héritées).
 *
 * On refuse le reste (et on plafonne la taille) avec un message JSON clair,
 * plutôt que de laisser la plateforme répondre un 413 HTML illisible quand le
 * payload explose.
 */

export const VEHICLE_IMAGE_DATA_URL_MAX_CHARS = 1_500_000;

const DATA_URL_PREFIX = /^data:image\/[a-z0-9.+-]+;base64,/i;
const HTTP_URL = /^https?:\/\//i;
// Chemin local absolu (« /images/... »), sans protocole ni « // ».
const LOCAL_PATH = /^\/(?!\/)/;

export type VehicleImageCheck =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

/**
 * Valide une `imageUrl` reçue du formulaire.
 *  - `null` / `""` → photo retirée (`value: null`) ;
 *  - data URL image base64 (espace éventuel autour retiré) → conservée, sous
 *    réserve de passer sous le plafond de taille ;
 *  - URL http(s) ou chemin local « /… » → conservée telle quelle.
 */
export function normalizeVehicleImageUrl(input: unknown): VehicleImageCheck {
  if (input === null || input === undefined) {
    return { ok: true, value: null };
  }
  if (typeof input !== "string") {
    return {
      ok: false,
      error: "Source d'image invalide : chaîne attendue",
    };
  }
  const trimmed = input.trim();
  if (trimmed === "") {
    return { ok: true, value: null };
  }
  if (HTTP_URL.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  if (DATA_URL_PREFIX.test(trimmed.slice(0, 64))) {
    if (trimmed.length > VEHICLE_IMAGE_DATA_URL_MAX_CHARS) {
      return {
        ok: false,
        error:
          "Image trop volumineuse pour être enregistrée (max ~1 Mo après compression). Réimportez la photo : elle sera automatiquement allégée.",
      };
    }
    return { ok: true, value: trimmed };
  }
  if (LOCAL_PATH.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return {
    ok: false,
    error:
      "Format d'image non pris en charge (attendu : JPG, PNG, WebP… en data URL, ou URL http(s))",
  };
}

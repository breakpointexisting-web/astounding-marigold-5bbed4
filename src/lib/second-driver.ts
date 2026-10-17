/**
 * Option « Deuxième conducteur » — module pur, partagé entre :
 *   • POST /api/reservations (validation serveur, seule qui compte) ;
 *   • PUT  /api/reservations/[id] (mise à jour / retrait de l'option) ;
 *   • le back-office (affichage dans le détail d'une réservation) ;
 *   • les contrats PDF, emails, messages WhatsApp et notifications.
 *
 * Aucune dépendance Prisma, React ou réseau : le module reçoit des valeurs
 * brutes (corps JSON, colonne JSONB relue par Prisma) et renvoie des données
 * normalisées. Il est donc utilisable côté serveur comme côté navigateur.
 *
 * CONTRAT DU SITE PUBLIC
 * ----------------------
 * Champ optionnel `secondDriver` de la requête de réservation :
 *
 *   { firstName, lastName, idNumber, licenseNumber, phone }
 *
 * ou `null` / absent (aucun deuxième conducteur). `idNumber` regroupe la CIN
 * ET le passeport dans un seul champ. Un seul deuxième conducteur au maximum,
 * gratuit : aucun prix, aucune ligne de facturation n'est modifié.
 *
 * ⚠️ Les numéros de CIN / passeport / permis ne doivent JAMAIS être écrits
 * dans un journal (console, audit) : ils ne servent qu'à l'affichage du
 * dossier, au contrat et aux messages destinés au client.
 */

// ============================================================
// Types
// ============================================================

/** Deuxième conducteur tel que stocké et renvoyé par l'API. */
export interface ReservationSecondDriver {
  firstName: string;
  lastName: string;
  /** CIN ou passeport — un seul champ, comme le contrat du site. */
  idNumber: string;
  licenseNumber: string;
  /** Facultatif : `null` quand le site n'envoie pas de téléphone. */
  phone: string | null;
}

/** Langues disponibles pour la ligne générée (email, WhatsApp, PDF). */
export type SecondDriverLang = "fr" | "ar" | "en";

/** Résultat de la validation du champ `secondDriver` d'une requête. */
export interface SecondDriverValidation {
  /** Données normalisées, ou `null` si aucun deuxième conducteur. */
  driver: ReservationSecondDriver | null;
  /** Erreurs indexées par nom de champ (`secondDriver.firstName`, …). */
  errors: Record<string, string>;
}

// ============================================================
// Règles de validation
// ============================================================

/**
 * Le téléphone du deuxième conducteur suit la même règle que celui du
 * conducteur principal dans le formulaire de réservation du site :
 * 8 à 30 caractères (`minLength=8`, `maxLength=30`, `type="tel"`).
 * On exige en plus des caractères de téléphone et au moins 8 chiffres,
 * afin de refuser un texte libre saisi à la place d'un numéro.
 */
export const SECOND_DRIVER_PHONE_MIN_LENGTH = 8;
export const SECOND_DRIVER_PHONE_MAX_LENGTH = 30;
const PHONE_CHARS = /^[+\d\s().\-]+$/;
const PHONE_MIN_DIGITS = 8;

/** Vrai si le téléphone (déjà rempli) est un numéro plausible. */
export function isValidSecondDriverPhone(value: string): boolean {
  const phone = value.trim();
  if (phone.length < SECOND_DRIVER_PHONE_MIN_LENGTH) return false;
  if (phone.length > SECOND_DRIVER_PHONE_MAX_LENGTH) return false;
  if (!PHONE_CHARS.test(phone)) return false;
  const digits = phone.match(/\d/g);
  return (digits?.length ?? 0) >= PHONE_MIN_DIGITS;
}

/** Texte nettoyé : chaîne vide pour toute valeur non textuelle. */
function texte(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Valide et normalise le champ `secondDriver` d'une requête de réservation.
 *
 * - `undefined`, `null` ou `""` → aucun deuxième conducteur, aucune erreur
 *   (l'ancien site, qui n'envoie pas le champ, reste parfaitement valide) ;
 * - objet → `firstName`, `lastName`, `idNumber`, `licenseNumber` obligatoires
 *   et non vides après trim ; `phone` facultatif mais contrôlé s'il est rempli ;
 * - tout autre type → une erreur unique indexée `secondDriver`.
 *
 * Les erreurs ne contiennent que des messages génériques : jamais les valeurs
 * saisies (CIN, passeport, permis), conformément à la règle de non-journalisation.
 */
export function parseSecondDriverInput(raw: unknown): SecondDriverValidation {
  if (raw === undefined || raw === null) {
    return { driver: null, errors: {} };
  }

  // Certains clients sérialisent parfois le champ en chaîne JSON.
  let value = raw;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return { driver: null, errors: {} };
    try {
      value = JSON.parse(text);
    } catch {
      return {
        driver: null,
        errors: { secondDriver: "Le champ « deuxième conducteur » est invalide." },
      };
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {
      driver: null,
      errors: { secondDriver: "Le champ « deuxième conducteur » doit être un objet ou null." },
    };
  }

  const source = value as Record<string, unknown>;
  const firstName = texte(source.firstName);
  const lastName = texte(source.lastName);
  const idNumber = texte(source.idNumber);
  const licenseNumber = texte(source.licenseNumber);
  const phone = texte(source.phone);

  const errors: Record<string, string> = {};
  if (!firstName) {
    errors["secondDriver.firstName"] = "Le prénom du deuxième conducteur est obligatoire.";
  }
  if (!lastName) {
    errors["secondDriver.lastName"] = "Le nom du deuxième conducteur est obligatoire.";
  }
  if (!idNumber) {
    errors["secondDriver.idNumber"] =
      "Le numéro de CIN ou de passeport du deuxième conducteur est obligatoire.";
  }
  if (!licenseNumber) {
    errors["secondDriver.licenseNumber"] =
      "Le numéro de permis du deuxième conducteur est obligatoire.";
  }
  if (phone && !isValidSecondDriverPhone(phone)) {
    errors["secondDriver.phone"] =
      "Le téléphone du deuxième conducteur est invalide (8 à 30 caractères, chiffres et séparateurs).";
  }

  if (Object.keys(errors).length > 0) {
    return { driver: null, errors };
  }

  return {
    driver: { firstName, lastName, idNumber, licenseNumber, phone: phone || null },
    errors: {},
  };
}

// ============================================================
// Lecture des données stockées
// ============================================================

/**
 * Relit la colonne `Reservation.secondDriver` (JSONB) de façon défensive.
 *
 * - `null` / absent / objet vide → `null` : c'est le cas de toutes les
 *   réservations créées avant l'option, qui restent affichables telles quelles ;
 * - objet (ou chaîne JSON, pour les anciennes écritures du site) → objet
 *   normalisé, même si un champ manque (affichage tolérant plutôt qu'écran
 *   cassé pour un dossier importé à la main).
 */
export function parseStoredSecondDriver(raw: unknown): ReservationSecondDriver | null {
  let value = raw;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return null;
    try {
      value = JSON.parse(text);
    } catch {
      return null;
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;
  const driver: ReservationSecondDriver = {
    firstName: texte(source.firstName),
    lastName: texte(source.lastName),
    idNumber: texte(source.idNumber),
    licenseNumber: texte(source.licenseNumber),
    phone: texte(source.phone) || null,
  };

  const hasContent =
    driver.firstName ||
    driver.lastName ||
    driver.idNumber ||
    driver.licenseNumber ||
    driver.phone;
  return hasContent ? driver : null;
}

// ============================================================
// Affichage
// ============================================================

/** « Prénom Nom » (jamais vide pour un conducteur valide). */
export function displaySecondDriverName(driver: ReservationSecondDriver): string {
  return `${driver.firstName} ${driver.lastName}`.trim();
}

/**
 * Ligne unique utilisée dans les emails, messages WhatsApp, notifications et
 * documents imprimés — au format demandé par le contrat :
 *
 *   Deuxième conducteur : Prénom Nom (CIN/Passeport : …, Permis : …)
 *
 * Retourne `null` quand aucun deuxième conducteur n'est renseigné.
 */
export function formatSecondDriverLine(
  driver: ReservationSecondDriver | null | undefined,
  lang: SecondDriverLang = "fr"
): string | null {
  if (!driver) return null;

  const name = displaySecondDriverName(driver);
  const id = driver.idNumber || "—";
  const license = driver.licenseNumber || "—";
  if (!name && id === "—" && license === "—") return null;

  if (lang === "ar") {
    return `السائق الثاني: ${name} (بطاقة التعريف الوطنية/جواز السفر: ${id}، رخصة السياقة: ${license})`;
  }
  if (lang === "en") {
    return `Second driver: ${name} (ID/Passport: ${id}, Licence: ${license})`;
  }
  return `Deuxième conducteur : ${name} (CIN/Passeport : ${id}, Permis : ${license})`;
}

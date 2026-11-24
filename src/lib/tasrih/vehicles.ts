// =============================================================================
// Tasrih Saeq — « Véhicules » (Phase 2)
//
// Règles du guide officiel NARSA appliquées ici :
//  - Le portail est 100% MANUEL : aucune API, aucun scraping, aucun
//    identifiant du portail stocké. L'agence prépare un fichier Excel au
//    modèle fixe du portail, l'importe elle-même, puis recopie le statut
//    (« Accepté » / « Rejeté » + motif) affiché par le portail.
//  - Type de contrat : « achat » si l'agence est propriétaire, « location »
//    sinon (période de location obligatoire dans ce cas).
//  - Date d'achat : date de première mise en circulation au Maroc si le
//    véhicule est neuf, date de mutation s'il a été acheté après une
//    mutation. Aucune autre règle n'est inventée.
//  - La lettre arabe de la plaque se lit sur la CARTE GRISE. La table de
//    conversion latin → arabe (TasrihPlateLetterMap, vide par défaut)
//    n'est qu'une SUGGESTION non bloquante : toute lettre non reconnue est
//    signalée, et la suggestion doit toujours être confirmée à la main.
//  - Statut portail saisi MANUELLEMENT (cf. TASRIH_VEHICLE_UNSYNCED_NOTICE)
//    : jamais synchronisé.
//
// Fichier strictement ADDITIF : il ne modifie ni la phase 1
// (src/lib/tasrih/pre-declaration.ts) ni le module infractions.
// =============================================================================

/** Libellé affiché partout où le statut portail d'un véhicule est présenté. */
export const TASRIH_VEHICLE_UNSYNCED_NOTICE =
  "Statut saisi par vous, non synchronisé avec le portail";

export const TASRIH_VEHICLE_UNSYNCED_NOTICE_AR =
  "الحالة مدخلة من طرفكم، غير متزامنة مع البوابة";

/**
 * Les formats de plaque actuels de l'application (ex. « 12345-A-6 »)
 * ressemblent à des données de test : ils doivent être vérifiés sur la
 * carte grise avant toute saisie / export vers le portail.
 */
export const TASRIH_PLATE_TEST_DATA_NOTICE =
  "Attention : les formats de plaque actuels de l'application ressemblent à des données de test. Vérifiez chaque plaque sur la carte grise avant tout usage.";

export const TASRIH_PLATE_TEST_DATA_NOTICE_AR =
  "تنبيه: تنسيقات اللوحات الحالية في التطبيق تبدو كبيانات تجريبية. تحقق من كل لوحة على البطاقة الرمادية قبل أي استخدام.";

// ----------------------------- Statuts portail ------------------------------

export const TASRIH_VEHICLE_STATUSES = [
  "A_AJOUTER",
  "AJOUTE",
  "ACCEPTE",
  "REJETE",
] as const;

export type TasrihVehicleStatus = (typeof TASRIH_VEHICLE_STATUSES)[number];

/**
 * Libellés FR — « Ajouté », « Accepté », « Rejeté » sont les libellés du
 * portail ; « À ajouter » est interne à l'application (véhicule pas encore
 * ajouté sur le portail).
 */
export const TASRIH_VEHICLE_STATUS_LABELS: Record<TasrihVehicleStatus, string> = {
  A_AJOUTER: "À ajouter",
  AJOUTE: "Ajouté",
  ACCEPTE: "Accepté",
  REJETE: "Rejeté",
};

export const TASRIH_VEHICLE_STATUS_LABELS_AR: Record<TasrihVehicleStatus, string> = {
  A_AJOUTER: "للإضافة",
  AJOUTE: "مضاف",
  ACCEPTE: "مقبول",
  REJETE: "مرفوض",
};

/**
 * Couleurs du design system existant (mêmes tokens que la phase 1) :
 *   bleu   « À ajouter » — information, rien n'est encore parti
 *   ambre « Ajouté »     — en attente de la réponse du portail
 *   vert   « Accepté »    — le portail a accepté le véhicule
 *   rouge  « Rejeté »     — motif de rejet à corriger
 */
export const TASRIH_VEHICLE_STATUS_COLORS: Record<TasrihVehicleStatus, string> = {
  A_AJOUTER: "bg-warning-bg dark:bg-warning/15 text-warning",
  AJOUTE: "bg-warning-bg dark:bg-warning/15 text-warning",
  ACCEPTE: "bg-success/10 text-success",
  REJETE: "bg-destructive/15 text-destructive",
};

export function isTasrihVehicleStatus(value: string): value is TasrihVehicleStatus {
  return (TASRIH_VEHICLE_STATUSES as readonly string[]).includes(value);
}

/**
 * Le statut NULL (véhicules existants, migration additive) signifie
 * « À ajouter » : rien n'a encore été fait sur le portail.
 */
export function resolveTasrihVehicleStatus(
  status: string | null | undefined
): TasrihVehicleStatus {
  return isTasrihVehicleStatus(status || "") ? (status as TasrihVehicleStatus) : "A_AJOUTER";
}

/** Le motif est OBLIGATOIRE pour un passage en « Rejeté ». */
export function requiresVehicleRejectReason(to: string): boolean {
  return to === "REJETE";
}

// ----------------------------- Type de contrat ------------------------------

export const TASRIH_CONTRACT_TYPES = ["achat", "location"] as const;

export type TasrihContractType = (typeof TASRIH_CONTRACT_TYPES)[number];

export const TASRIH_CONTRACT_TYPE_LABELS: Record<TasrihContractType, string> = {
  achat: "Achat (l'agence est propriétaire)",
  location: "Location (l'agence est locataire)",
};

export const TASRIH_CONTRACT_TYPE_LABELS_AR: Record<TasrihContractType, string> = {
  achat: "شراء (الوكالة مالكة)",
  location: "كراء (الوكالة مستأجرة)",
};

export function isTasrihContractType(value: string): value is TasrihContractType {
  return (TASRIH_CONTRACT_TYPES as readonly string[]).includes(value);
}

// ------------------------------ Lettre arabe --------------------------------

/**
 * Alphabet arabe (28 lettres) proposé dans la liste de choix : la lettre
 * de plaque se lit sur la carte grise, elle n'est JAMAIS déduite
 * automatiquement. Aucune correspondance latin → arabe n'est codée en dur.
 */
export const ARABIC_PLATE_LETTERS = [
  "أ", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر",
  "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف",
  "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
] as const;

/** Une seule lettre de l'alphabet arabe (espaces retirés). */
export function isArabicPlateLetter(value: string | null | undefined): boolean {
  if (!value) return false;
  const v = value.replace(/\s+/g, "");
  return (ARABIC_PLATE_LETTERS as readonly string[]).includes(v);
}

/** Entrée de la table de conversion (suggestion non bloquante). */
export interface PlateLetterMapping {
  latinLetter: string;
  arabicLetter: string;
}

/**
 * Suggestion de lettre arabe pour une lettre latine, à partir de la table
 * renseignée par l'agence (VIDE par défaut). Retourne null si la lettre
 * n'est pas reconnue : l'appelant doit alors SIGNALER la lettre non
 * reconnue et faire confirmer la lettre arabe sur la carte grise.
 * Jamais bloquant.
 */
export function suggestArabicLetter(
  latinLetter: string | null | undefined,
  map: readonly PlateLetterMapping[]
): string | null {
  if (!latinLetter) return null;
  const wanted = latinLetter.trim().toUpperCase();
  if (!wanted) return null;
  const found = map.find((m) => (m.latinLetter || "").trim().toUpperCase() === wanted);
  return found ? found.arabicLetter : null;
}

// ------------------------------ Plaque --------------------------------------

/** Séparateur du format portail : « numéro - lettre arabe - préfecture ». */
export const TASRIH_PLATE_SEPARATOR = " - ";

/**
 * Analyse une plaque au format actuel de l'application
 * (« 13579-K-9 », « 12345-A-6 ») : numéro, lettre LATINE, préfecture.
 * Les plaques dans un autre format (ex. « WIAQI-12345 ») ou les données
 * de test ne sont PAS devinées : retourne null et l'utilisateur vérifie
 * la carte grise.
 */
export function parseCurrentPlate(
  plate: string | null | undefined
): { number: string; latinLetter: string; wilaya: string } | null {
  if (!plate) return null;
  const match = plate.trim().match(/^(\d{1,6})\s*-\s*([A-Za-z])\s*-\s*(\d{1,2})$/);
  if (!match) return null;
  return { number: match[1], latinLetter: match[2].toUpperCase(), wilaya: match[3] };
}

/**
 * Plaque au format du portail : « numéro - lettre arabe - préfecture ».
 * Si l'un des trois champs manque, on REVIENT sur la plaque d'origine
 * (champ `plate` de la fiche véhicule) : jamais de plaque à moitié
 * composée.
 */
export function portalPlate(
  vehicle: {
    plateNumber?: string | null;
    plateLetterAr?: string | null;
    plateWilaya?: string | null;
  },
  fallbackPlate?: string | null
): string {
  const parts = [vehicle.plateNumber, vehicle.plateLetterAr, vehicle.plateWilaya]
    .map((v) => (v || "").trim())
    .filter((v) => v.length > 0);
  if (parts.length === 3) return parts.join(TASRIH_PLATE_SEPARATOR);
  return (fallbackPlate || "").trim();
}

/** La plaque portail est-elle complète (les 3 champs renseignés) ? */
export function hasPortalPlate(
  vehicle: { plateNumber?: string | null; plateLetterAr?: string | null; plateWilaya?: string | null }
): boolean {
  return Boolean(
    (vehicle.plateNumber || "").trim() &&
      (vehicle.plateLetterAr || "").trim() &&
      (vehicle.plateWilaya || "").trim()
  );
}

// ------------------------- Complétude par véhicule --------------------------

/** Champs contrôlés pour l'ajout d'un véhicule sur le portail. */
export const TASRIH_COMPLETENESS_FIELDS = [
  "plateNumber",
  "plateLetterAr",
  "plateWilaya",
  "vin",
  "tasrihPurchaseDate",
  "tasrihContractType",
  "contractStart",
  "contractEnd",
] as const;

export type TasrihCompletenessField = (typeof TASRIH_COMPLETENESS_FIELDS)[number];

export const TASRIH_FIELD_LABELS: Record<TasrihCompletenessField, string> = {
  plateNumber: "Plaque (numéro d'enregistrement)",
  plateLetterAr: "Lettre arabe",
  plateWilaya: "Préfecture",
  vin: "Numéro de châssis (VIN)",
  tasrihPurchaseDate: "Date d'achat",
  tasrihContractType: "Type de contrat",
  contractStart: "Date de début de contrat",
  contractEnd: "Date de fin de contrat",
};

export const TASRIH_FIELD_LABELS_AR: Record<TasrihCompletenessField, string> = {
  plateNumber: "رقم التسجيل",
  plateLetterAr: "الحرف العربي",
  plateWilaya: "العمالة / الإقليم",
  vin: "رقم الهيكل (VIN)",
  tasrihPurchaseDate: "تاريخ الشراء",
  tasrihContractType: "نوع العقد",
  contractStart: "تاريخ بداية العقد",
  contractEnd: "تاريخ نهاية العقد",
};

export interface TasrihVehicleInput {
  plateNumber?: string | null;
  plateLetterAr?: string | null;
  plateWilaya?: string | null;
  vin?: string | null;
  /** Date d'achat exportée vers le portail. */
  tasrihPurchaseDate?: Date | string | null;
  firstRegistrationDate?: Date | string | null;
  mutationDate?: Date | string | null;
  tasrihContractType?: string | null;
  contractStart?: Date | string | null;
  contractEnd?: Date | string | null;
}

export interface TasrihCompleteness {
  /** true = le véhicule peut être exporté vers le portail tel quel. */
  complete: boolean;
  /** Champs manquants (clés de TASRIH_COMPLETENESS_FIELDS). */
  missing: TasrihCompletenessField[];
  /** Champs renseignés mais invalides. */
  invalid: TasrihCompletenessField[];
  /** Message prêt à afficher : libellés manquants/invalides. */
  missingLabels: string[];
}

function isValidDate(value: Date | string | null | undefined): boolean {
  if (value === null || value === undefined || value === "") return false;
  const d = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(d.getTime());
}

/**
 * Contrôle de complétude d'un véhicule pour l'ajout sur le portail :
 *  - plaque (numéro, lettre arabe VALIDE, préfecture), châssis (VIN),
 *    date d'achat (OBLIGATOIRE) et type de contrat sont requis ;
 *  - si le contrat est « location », les dates de début ET de fin sont
 *    obligatoires, et la fin doit suivre le début ;
 *  - la lettre arabe doit être une seule lettre de l'alphabet arabe.
 * Aucune autre règle n'est inventée.
 */
export function assessTasrihCompleteness(vehicle: TasrihVehicleInput): TasrihCompleteness {
  const missing: TasrihCompletenessField[] = [];
  const invalid: TasrihCompletenessField[] = [];

  if (!(vehicle.plateNumber || "").trim()) missing.push("plateNumber");
  if (!(vehicle.plateWilaya || "").trim()) missing.push("plateWilaya");

  const letter = (vehicle.plateLetterAr || "").trim();
  if (!letter) missing.push("plateLetterAr");
  else if (!isArabicPlateLetter(letter)) invalid.push("plateLetterAr");

  if (!(vehicle.vin || "").trim()) missing.push("vin");

  if (!isValidDate(vehicle.tasrihPurchaseDate)) missing.push("tasrihPurchaseDate");

  const contract = (vehicle.tasrihContractType || "").trim();
  if (!contract) missing.push("tasrihContractType");
  else if (!isTasrihContractType(contract)) invalid.push("tasrihContractType");

  if (contract === "location") {
    const hasStart = isValidDate(vehicle.contractStart);
    const hasEnd = isValidDate(vehicle.contractEnd);
    if (!hasStart) missing.push("contractStart");
    if (!hasEnd) missing.push("contractEnd");
    if (hasStart && hasEnd) {
      const start = vehicle.contractStart instanceof Date
        ? vehicle.contractStart
        : new Date(vehicle.contractStart as string);
      const end = vehicle.contractEnd instanceof Date
        ? vehicle.contractEnd
        : new Date(vehicle.contractEnd as string);
      if (end.getTime() <= start.getTime()) invalid.push("contractEnd");
    }
  }

  const missingLabels = [...missing, ...invalid].map((f) => TASRIH_FIELD_LABELS[f]);
  return { complete: missing.length === 0 && invalid.length === 0, missing, invalid, missingLabels };
}

// ------------------------------ Export Excel --------------------------------

/**
 * Colonnes du modèle fixe du portail (même intitulé, même ordre) —
 * cf. guide Tasrih-Saeq / NARSA. Ne pas réordonner.
 */
export const TASRIH_EXPORT_COLUMNS = [
  "Type d'immatriculation",
  "Numéro d'Enregistrement",
  "Lettre",
  "Préfecture",
  "Numéro de Chassis",
  "Date d'Achat",
  "Type de Contrat",
  "Date Début Contrat",
  "Date Fin Contrat",
] as const;

/** Type d'immatriculation imposé par le modèle du portail. */
export const TASRIH_EXPORT_PLATE_TYPE = "normale";

/** Date au format du modèle du portail : JJ/MM/AAAA (texte). */
export function formatDateDDMMYYYY(date: Date | string | null | undefined): string {
  if (!isValidDate(date)) return "";
  const d = date instanceof Date ? date : new Date(date as string);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${d.getFullYear()}`;
}

/** Ligne d'export au modèle exact du portail (9 colonnes, cet ordre). */
export function buildTasrihExportRow(vehicle: TasrihVehicleInput): string[] {
  const contract = isTasrihContractType((vehicle.tasrihContractType || "").trim())
    ? (vehicle.tasrihContractType as string).trim()
    : "";
  return [
    TASRIH_EXPORT_PLATE_TYPE,
    (vehicle.plateNumber || "").trim(),
    (vehicle.plateLetterAr || "").trim(),
    (vehicle.plateWilaya || "").trim(),
    (vehicle.vin || "").trim(),
    formatDateDDMMYYYY(vehicle.tasrihPurchaseDate),
    contract, // déjà en minuscules : "achat" | "location"
    contract === "location" ? formatDateDDMMYYYY(vehicle.contractStart) : "",
    contract === "location" ? formatDateDDMMYYYY(vehicle.contractEnd) : "",
  ];
}

// ------------------------------ Compteurs -----------------------------------

/** Compteurs par statut portail pour la page « Véhicules Tasrih ». */
export function countByTasrihVehicleStatus(
  vehicles: { tasrihVehicleStatus?: string | null }[]
): Record<TasrihVehicleStatus, number> {
  const counts = Object.fromEntries(
    TASRIH_VEHICLE_STATUSES.map((s) => [s, 0])
  ) as Record<TasrihVehicleStatus, number>;
  for (const v of vehicles) {
    counts[resolveTasrihVehicleStatus(v.tasrihVehicleStatus)] += 1;
  }
  return counts;
}

// ------------------------------ Permissions ---------------------------------

export type TasrihVehicleAction =
  | "view"
  | "edit"
  | "export"
  | "changeStatus"
  | "manageLetters";

const ROLE_ACTIONS: Record<string, TasrihVehicleAction[]> = {
  admin: ["view", "edit", "export", "changeStatus", "manageLetters"],
  agent: ["view", "edit", "export", "changeStatus"],
  comptable: ["view"],
};

export function canTasrihVehicle(role: string, action: TasrihVehicleAction): boolean {
  return (ROLE_ACTIONS[role] || []).includes(action);
}

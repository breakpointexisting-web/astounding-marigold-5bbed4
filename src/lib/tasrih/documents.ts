// =============================================================================
// Tasrih Saeq — « Documents et sécurité des pièces » (Phase 3)
//
// Règles du guide officiel NARSA appliquées ici :
//  - Déclaration du conducteur après un PV : UN SEUL fichier PDF, 2 Mo max,
//    contenant (1) un justificatif d'affectation du véhicule (contrat de
//    location ou ordre de mission), (2) une copie de la CNIE / carte de
//    séjour / passeport du déclaré, (3) une copie de son permis.
//  - Déclaration préalable : le portail demande « une pièce justificative »
//    à téléverser. Le type exact n'est PAS précisé dans le guide : on
//    utilise le CONTRAT DE LOCATION par défaut (kind
//    JUSTIFICATIF_AFFECTATION) et le point est marqué
//    « à vérifier avec NARSA » dans l'interface (constante ci-dessous).
//  - Le portail est 100% MANUEL : l'application prépare le PDF, l'utilisateur
//    le téléverse lui-même. Aucune API, aucun scraping.
//  - Aucune durée légale de conservation n'est inventée : elle est un
//    paramètre configurable (TasrihSettings.documentRetentionDays, NULL
//    par défaut).
//
// Sécurité :
//  - Le contenu des fichiers ne vit JAMAIS en base : bucket Supabase
//    Storage privé, chemin <ownerType>/<ownerId>/<uuid>.<ext> (aucun nom
//    de fichier, aucun numéro de pièce dans le chemin).
//  - Le type réel est détecté par les PREMIERS OCTETS (magic bytes),
//    jamais le type déclaré par le client.
//  - Les listes n'exposent que : id, kind, identityType, originalName,
//    taille, version, date (+ replacesId pour l'historique des versions).
//  - Le journal d'audit ne contient JAMAIS de numéro de CNIE / passeport /
//    permis, ni de nom de fichier (voir documentAuditDetails).
//
// Fichier strictement ADDITIF et PUR (aucun import serveur : pas de db,
// pas de fetch) — testable dans tests/tasrih.test.ts.
// =============================================================================

/** Bucket Supabase Storage privé (créé manuellement par l'agence). */
export const TASRIH_DOCUMENTS_BUCKET = "tasrih-documents";

// ------------------------------- Kinds ---------------------------------------

export const TASRIH_DOCUMENT_KINDS = [
  "JUSTIFICATIF_AFFECTATION", // contrat de location / ordre de mission
  "PIECE_IDENTITE", // CNIE, carte de séjour ou passeport
  "PERMIS", // permis de conduire
  "PREUVE_TASRIH", // preuve de la déclaration effectuée sur le portail
  "DOSSIER_UNIQUE", // PDF unique généré pour le portail (≤ 2 Mo)
  "AUTRE",
] as const;

export type TasrihDocumentKind = (typeof TASRIH_DOCUMENT_KINDS)[number];

export const TASRIH_DOCUMENT_KIND_LABELS: Record<TasrihDocumentKind, string> = {
  JUSTIFICATIF_AFFECTATION: "Justificatif d'affectation",
  PIECE_IDENTITE: "Pièce d'identité",
  PERMIS: "Permis de conduire",
  PREUVE_TASRIH: "Preuve de déclaration",
  DOSSIER_UNIQUE: "Dossier PDF unique",
  AUTRE: "Autre",
};

export const TASRIH_DOCUMENT_KIND_LABELS_AR: Record<TasrihDocumentKind, string> = {
  JUSTIFICATIF_AFFECTATION: "إثبات تكليف المركبة",
  PIECE_IDENTITE: "وثيقة الهوية",
  PERMIS: "رخصة السياقة",
  PREUVE_TASRIH: "إثبات التصريح",
  DOSSIER_UNIQUE: "الملف الموحد",
  AUTRE: "آخر",
};

/** Icônes/couleurs du design system (mêmes tokens que les phases 1–2). */
export const TASRIH_DOCUMENT_KIND_COLORS: Record<TasrihDocumentKind, string> = {
  JUSTIFICATIF_AFFECTATION: "bg-info/10 text-info",
  PIECE_IDENTITE: "bg-violet-tint text-violet",
  PERMIS: "bg-success/10 text-success",
  PREUVE_TASRIH: "bg-muted text-muted-foreground",
  DOSSIER_UNIQUE: "bg-warning/15 text-warning",
  AUTRE: "bg-muted text-muted-foreground",
};

export function isTasrihDocumentKind(value: string): value is TasrihDocumentKind {
  return (TASRIH_DOCUMENT_KINDS as readonly string[]).includes(value);
}

// ------------------------------ Identity -------------------------------------

export const TASRIH_IDENTITY_TYPES = ["CNIE", "CARTE_SEJOUR", "PASSEPORT"] as const;

export type TasrihIdentityType = (typeof TASRIH_IDENTITY_TYPES)[number];

export const TASRIH_IDENTITY_TYPE_LABELS: Record<TasrihIdentityType, string> = {
  CNIE: "CNIE",
  CARTE_SEJOUR: "Carte de séjour",
  PASSEPORT: "Passeport",
};

export const TASRIH_IDENTITY_TYPE_LABELS_AR: Record<TasrihIdentityType, string> = {
  CNIE: "البطاقة الوطنية",
  CARTE_SEJOUR: "بطاقة الإقامة",
  PASSEPORT: "جواز السفر",
};

export function isTasrihIdentityType(value: string): value is TasrihIdentityType {
  return (TASRIH_IDENTITY_TYPES as readonly string[]).includes(value);
}

// ------------------------- Types réels / magic bytes -------------------------

export interface RealFileType {
  /** Type MIME réel, déduit du contenu (jamais du type déclaré). */
  mime: string;
  /** Extension canonique utilisée dans le chemin de stockage. */
  ext: string;
}

export const TASRIH_ALLOWED_DOC_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Attribut `accept` des champs de téléversement (PDF + JPEG + PNG + WebP). */
export const TASRIH_DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";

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

// ----------------------------- Chemin de stockage -----------------------------

export const TASRIH_STORAGE_OWNER_TYPES = [
  "client",
  "infraction",
  "pre-declaration",
  "reservation",
] as const;

export type TasrihStorageOwnerType = (typeof TASRIH_STORAGE_OWNER_TYPES)[number];

/** Un identifiant de dossier est alphanumérique (cuid) — jamais de slash,
 *  de point ni de caractère de traversée. */
const OWNER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** UUID v4 canonique (utilisé comme nom d'objet : aléatoire, sans donnée). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isTasrihStorageOwnerType(value: string): value is TasrihStorageOwnerType {
  return (TASRIH_STORAGE_OWNER_TYPES as readonly string[]).includes(value);
}

/** Extensions autorisées dans le chemin de stockage (et seulement elles). */
const STORAGE_EXT_RE = /^(pdf|jpe?g|png|webp)$/;

/**
 * Construit le chemin d'objet : <ownerType>/<ownerId>/<uuid>.<ext>.
 * JAMAIS de nom de fichier ni de numéro de pièce dans le chemin —
 * uniquement un UUID aléatoire (fourni par l'appelant, crypto.randomUUID
 * côté serveur).
 */
export function buildStoragePath(
  ownerType: TasrihStorageOwnerType,
  ownerId: string,
  uuid: string,
  ext: string
): string | null {
  if (!isTasrihStorageOwnerType(ownerType)) return null;
  if (!ownerId || !OWNER_ID_RE.test(ownerId)) return null;
  if (!UUID_RE.test(uuid)) return null;
  if (!STORAGE_EXT_RE.test(ext)) return null;
  return `${ownerType}/${ownerId}/${uuid}.${ext}`;
}

/**
 * Valide un chemin d'objet reçu d'un client : format strict, aucun
 * « .. », aucun nom de fichier, aucune pièce d'identité dans le chemin.
 */
export function isValidStoragePath(path: string): boolean {
  if (typeof path !== "string" || path.length > 200 || path.includes("..")) return false;
  const parts = path.split("/");
  if (parts.length !== 3) return false;
  const [ownerType, ownerId, file] = parts;
  if (!isTasrihStorageOwnerType(ownerType)) return false;
  if (!OWNER_ID_RE.test(ownerId)) return false;
  const dot = file.lastIndexOf(".");
  if (dot <= 0) return false;
  const uuid = file.slice(0, dot);
  const ext = file.slice(dot + 1);
  return UUID_RE.test(uuid) && STORAGE_EXT_RE.test(ext);
}

// ------------------------------ Permissions -----------------------------------

export type TasrihDocumentAction =
  | "view" // consulter les pièces sensibles (CNIE, passeport, permis, justificatif)
  | "upload" // ajouter / remplacer une pièce
  | "replace"
  | "delete"; // suppression logique — ADMIN SEULEMENT

/**
 * Permission DÉDIÉE de consultation des pièces sensibles : pouvoir voir une
 * infraction ne suffit PAS pour voir ses pièces (le comptable voit les
 * dossiers d'infraction mais aucune pièce).
 *
 *  - admin  : tout (y compris la suppression — seul rôle).
 *  - agent  : consulter, ajouter, remplacer.
 *  - comptable : RIEN (aucune pièce sensible).
 */
const ROLE_DOC_ACTIONS: Record<string, TasrihDocumentAction[]> = {
  admin: ["view", "upload", "replace", "delete"],
  agent: ["view", "upload", "replace"],
  comptable: [],
};

export function canTasrihDocument(role: string, action: TasrihDocumentAction): boolean {
  return (ROLE_DOC_ACTIONS[role] || []).includes(action);
}

// --------------------------- Pièces obligatoires ------------------------------

/** Déclaration du conducteur après un PV — guide NARSA (3 pièces). */
export const REQUIRED_DRIVER_DECLARATION_KINDS: TasrihDocumentKind[] = [
  "JUSTIFICATIF_AFFECTATION",
  "PIECE_IDENTITE",
  "PERMIS",
];

/**
 * Déclaration préalable — le portail demande « une pièce justificative ».
 * Le type exact n'est PAS précisé dans le guide : contrat de location par
 * défaut (JUSTIFICATIF_AFFECTATION). Voir TASRIH_PRE_DECLARATION_DOC_NOTICE.
 */
export const REQUIRED_PRE_DECLARATION_KINDS: TasrihDocumentKind[] = [
  "JUSTIFICATIF_AFFECTATION",
];

/**
 * Point à confirmer avec la NARSA : affiché à côté de la checklist de la
 * déclaration préalable (le guide ne précise pas le type de pièce).
 */
export const TASRIH_PRE_DECLARATION_DOC_NOTICE =
  "Type de pièce justificative non précisé dans le guide : contrat de location utilisé par défaut — à vérifier avec NARSA.";

export const TASRIH_PRE_DECLARATION_DOC_NOTICE_AR =
  "نوع الوثيقة المطلوبة غير محدد في الدليل: تم اعتماد عقد الإيجار افتراضياً — يجب التأكد مع النارسة (NARSA).";

/** Document « actif » (non supprimé logiquement). */
export interface ChecklistDocumentLike {
  kind: string;
  deletedAt?: Date | string | null;
}

export interface ChecklistResult {
  complete: boolean;
  /** Pièces manquantes (libellés de kind). */
  missing: TasrihDocumentKind[];
  /** Pièces présentes. */
  present: TasrihDocumentKind[];
}

/**
 * Checklist d'une déclaration de conducteur (après un PV). Le justificatif
 * d'affectation est couvert soit par le CONTRAT SIGNÉ de la réservation
 * rattachée (généré par l'application — `hasContract`), soit par une pièce
 * JUSTIFICATIF_AFFECTATION téléversée (ordre de mission…). Les pièces
 * d'identité et le permis peuvent venir du dossier OU de la fiche client
 * (documents réutilisables).
 */
export function computeDriverDeclarationChecklist(
  docs: ChecklistDocumentLike[],
  hasContract: boolean
): ChecklistResult {
  return computeChecklist(docs, REQUIRED_DRIVER_DECLARATION_KINDS, {
    JUSTIFICATIF_AFFECTATION: hasContract,
  });
}

/** Checklist d'une déclaration préalable (une pièce justificative). */
export function computePreDeclarationChecklist(docs: ChecklistDocumentLike[]): ChecklistResult {
  return computeChecklist(docs, REQUIRED_PRE_DECLARATION_KINDS);
}

function computeChecklist(
  docs: ChecklistDocumentLike[],
  required: TasrihDocumentKind[],
  extraSatisfied: Partial<Record<TasrihDocumentKind, boolean>> = {}
): ChecklistResult {
  const present = new Set<string>();
  for (const doc of docs || []) {
    if (doc.deletedAt) continue;
    if (isTasrihDocumentKind(doc.kind)) present.add(doc.kind);
  }
  const missing: TasrihDocumentKind[] = [];
  for (const kind of required) {
    if (!present.has(kind) && !extraSatisfied[kind]) missing.push(kind);
  }
  return {
    complete: missing.length === 0,
    missing,
    present: required.filter((k) => present.has(k)),
  };
}

// ------------------------------- Versions -------------------------------------

export interface VersionedDocumentLike {
  id: string;
  replacesId?: string | null;
  version?: number | null;
  deletedAt?: Date | string | null;
}

export interface DocumentLineage<T extends VersionedDocumentLike> {
  /** Racine de la chaîne de versions (v1 ou plus ancienne visible). */
  rootId: string;
  /** Versions triées de la plus ancienne à la plus récente. */
  versions: T[];
  /** Dernière version (celle affichée par défaut). */
  latest: T;
}

/**
 * Regroupe les documents par lignée de versions (chaîne replacesId).
 * L'ancienne version n'est JAMAIS écrasée : elle reste dans la lignée et
 * consultable (bouton « Voir » par version).
 */
export function groupDocumentVersions<T extends VersionedDocumentLike>(docs: T[]): DocumentLineage<T>[] {
  const byId = new Map<string, T>();
  for (const doc of docs || []) byId.set(doc.id, doc);

  /** Remonte la chaîne des replacesId connus pour trouver la racine. */
  const rootOf = (doc: T): string => {
    let current = doc;
    const seen = new Set<string>([doc.id]);
    while (current.replacesId && byId.has(current.replacesId) && !seen.has(current.replacesId)) {
      seen.add(current.replacesId);
      current = byId.get(current.replacesId)!;
    }
    return current.id;
  };

  const groups = new Map<string, T[]>();
  for (const doc of docs || []) {
    const rootId = rootOf(doc);
    const list = groups.get(rootId) || [];
    list.push(doc);
    groups.set(rootId, list);
  }

  const versionOf = (d: T) => (typeof d.version === "number" ? d.version : 1);
  return Array.from(groups.entries())
    .map(([rootId, versions]) => {
      const sorted = [...versions].sort((a, b) => versionOf(a) - versionOf(b));
      return { rootId, versions: sorted, latest: sorted[sorted.length - 1] };
    })
    .sort((a, b) => versionOf(b.latest) - versionOf(a.latest));
}

/**
 * Version d'un remplacement : version de la pièce remplacée + 1
 * (jamais d'écrasement — une NOUVELLE ligne est créée).
 */
export function nextVersion(replaced: { version?: number | null } | null | undefined): number {
  return (typeof replaced?.version === "number" ? replaced.version : 0) + 1;
}

// ------------------------------ Journal d'audit -------------------------------

/**
 * Détail d'audit pour un document : UNIQUEMENT action, kind, version et
 * identifiant du dossier. JAMAIS de nom de fichier, JAMAIS de numéro de
 * CNIE / passeport / permis (ils ne figurent d'ailleurs dans aucune
 * métadonnée de TasrihDocument).
 */
export function documentAuditDetails(
  action: "added" | "replaced" | "viewed" | "deleted" | "generated",
  kind: TasrihDocumentKind,
  version: number,
  dossier?: { type: "infraction" | "preDeclaration" | "reservation" | "client"; id: string } | null
): string {
  const verbs: Record<typeof action, string> = {
    added: "Document ajouté",
    replaced: "Document remplacé (nouvelle version)",
    viewed: "Consultation du document",
    deleted: "Document supprimé (suppression logique)",
    generated: "Dossier PDF unique généré",
  };
  const scope = dossier ? `, dossier=${dossier.type}:${dossier.id}` : "";
  return `${verbs[action]} — kind=${kind}, version=${version}${scope}`;
}

// ------------------------------- Paramètres -----------------------------------

/** Valeurs par défaut des paramètres documents (table TasrihSettings). */
export const TASRIH_DOCUMENTS_DEFAULT_SETTINGS = {
  /** NULL = aucune durée imposée (aucune durée légale inventée). */
  documentRetentionDays: null as number | null,
  maxFileMb: 10,
  maxBundleMb: 2,
} as const;

/** Taille du PDF unique reprise du guide NARSA (2 Mo) — surchargée par
 *  TasrihSettings.maxBundleMb. */
export const TASRIH_BUNDLE_MAX_MB_FROM_GUIDE = 2;

/** Compression standard des images du dossier unique (guide). */
export const BUNDLE_IMAGE_MAX_DIMENSION = 1600;
export const BUNDLE_IMAGE_JPEG_QUALITY = 70;

/** Compression renforcée (proposée si le PDF dépasse la limite). */
export const BUNDLE_IMAGE_STRONG_MAX_DIMENSION = 1200;
export const BUNDLE_IMAGE_STRONG_JPEG_QUALITY = 50;

/** Un dossier PDF unique ne JAMAIS être tronqué : on compresse, on ne coupe pas. */
export function bundleOversize(sizeBytes: number, maxBundleMb: number): boolean {
  return sizeBytes > maxBundleMb * 1024 * 1024;
}

/** Champs exposés par les listes — RIEN d'autre (aucune URL, aucun contenu). */
export const TASRIH_DOCUMENT_LIST_FIELDS = [
  "id",
  "kind",
  "identityType",
  "originalName",
  "sizeBytes",
  "version",
  "createdAt",
  "replacesId",
] as const;

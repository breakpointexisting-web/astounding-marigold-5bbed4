// =============================================================================
// Sinistres — phase 3 : DOCUMENTS, PHOTOS ET CHECK-LIST DU DOSSIER.
//
// Module PUR (aucun import serveur, aucun accès réseau) : il est importé
// aussi bien par les routes API que par les composants client.
//
// Ce qu'il définit :
//  - le vocabulaire des pièces téléversables (aligné 1:1 sur les `id` de
//    PIECES_DECLARATION : le `type_document` stocké EST l'identifiant de
//    pièce, ce qui relie la check-list aux fichiers réellement déposés) ;
//  - les 4 vues de photos recommandées autour du véhicule ;
//  - le chemin de stockage, contraint par la politique RLS de la phase 1 ;
//  - le moteur de check-list « dossier complet ».
//
// SÉCURITÉ (mêmes règles que le module Tasrih, éprouvées) :
//  - le contenu des fichiers ne vit JAMAIS en base : bucket privé, chemin
//    <agence>/sinistres/<sinistre>/<uuid>.<ext> — aucun nom de fichier,
//    aucune immatriculation, aucun numéro de pièce dans le chemin ;
//  - le type réel est détecté par les PREMIERS OCTETS côté serveur
//    (cf. lib/storage/file-type.ts), jamais le type déclaré par le client ;
//  - le journal d'audit ne reçoit que des identifiants et un type de pièce,
//    jamais un nom de fichier (il contient souvent un nom de personne).
// =============================================================================

import {
  PIECES_DECLARATION,
  type ContextePieces,
  type DefinitionPiece,
  type Lang,
  type Libelle,
} from "@/lib/sinistres/declaration";

export { DOCUMENT_ACCEPT as SINISTRE_DOCUMENT_ACCEPT } from "@/lib/storage/file-type";

/** Bucket privé créé par la migration de phase 1. */
export const SINISTRE_DOCUMENTS_BUCKET = "sinistre-documents";

/**
 * Taille maximale ACCEPTÉE PAR LE BUCKET (phase 1 : file_size_limit).
 * La valeur doit rester synchronisée avec `phase1_sinistres.sql`.
 */
export const MAX_FICHIER_OCTETS = 10 * 1024 * 1024;
export const MAX_FICHIER_MO = MAX_FICHIER_OCTETS / (1024 * 1024);

// ----------------------------------------------------------------------------
// Types de pièces
// ----------------------------------------------------------------------------

/**
 * Pièces téléversables = pièces « justificatif: fichier » de la check-list
 * de déclaration. Les garder dérivées évite qu'une pièce ajoutée à la
 * check-list soit impossible à téléverser (ou l'inverse).
 */
export const PIECES_FICHIER: readonly DefinitionPiece[] = PIECES_DECLARATION.filter(
  (p) => p.justificatif === "fichier"
);

/**
 * Types additionnels qui ne sont pas des pièces de la check-list :
 *  - `croquis_constat` : le croquis exporté du constat amiable numérique ;
 *  - `constat_pdf`     : l'export PDF du constat amiable numérique ;
 *  - `autre`           : tout justificatif hors nomenclature.
 */
export const TYPES_DOCUMENT_HORS_CHECKLIST: readonly { id: string; label: Libelle }[] = [
  { id: "croquis_constat", label: { fr: "Croquis du constat", ar: "رسم تخطيطي للمحضر" } },
  { id: "constat_pdf", label: { fr: "Constat amiable (PDF)", ar: "المحضر الودي (PDF)" } },
  { id: "autre", label: { fr: "Autre pièce", ar: "وثيقة أخرى" } },
];

/** Tous les `type_document` acceptés en base. */
export const TYPES_DOCUMENT_SINISTRE: readonly string[] = [
  ...PIECES_FICHIER.map((p) => p.id),
  ...TYPES_DOCUMENT_HORS_CHECKLIST.map((t) => t.id),
];

export function estTypeDocumentValide(type: unknown): type is string {
  return typeof type === "string" && TYPES_DOCUMENT_SINISTRE.includes(type);
}

/** Libellé bilingue d'un type de document. */
export function libelleTypeDocument(type: string, lang: Lang): string {
  const piece = PIECES_FICHIER.find((p) => p.id === type);
  if (piece) return piece.label[lang];
  const extra = TYPES_DOCUMENT_HORS_CHECKLIST.find((t) => t.id === type);
  if (extra) return extra.label[lang];
  return type;
}

// ----------------------------------------------------------------------------
// Vues de photos
// ----------------------------------------------------------------------------

export interface VuePhoto {
  id: string;
  label: Libelle;
  aide: Libelle;
  /** Fait partie des 4 vues minimum recommandées par les experts. */
  recommandee: boolean;
}

/**
 * Les 4 VUES MINIMUM recommandées (les quatre faces du véhicule) puis les
 * vues complémentaires. Un expert mandaté par la compagnie attend au moins
 * les quatre angles : ils permettent de rattacher les dégâts au véhicule et
 * d'écarter des dommages antérieurs.
 */
export const VUES_PHOTO: readonly VuePhoto[] = [
  {
    id: "avant",
    label: { fr: "Face avant", ar: "الواجهة الأمامية" },
    aide: { fr: "Véhicule de face, plaque lisible.", ar: "المركبة من الأمام، مع وضوح اللوحة." },
    recommandee: true,
  },
  {
    id: "arriere",
    label: { fr: "Face arrière", ar: "الواجهة الخلفية" },
    aide: { fr: "Véhicule de dos, plaque lisible.", ar: "المركبة من الخلف، مع وضوح اللوحة." },
    recommandee: true,
  },
  {
    id: "lateral_conducteur",
    label: { fr: "Côté conducteur", ar: "جهة السائق" },
    aide: { fr: "Profil gauche complet.", ar: "الجانب الأيسر كاملاً." },
    recommandee: true,
  },
  {
    id: "lateral_passager",
    label: { fr: "Côté passager", ar: "جهة الراكب" },
    aide: { fr: "Profil droit complet.", ar: "الجانب الأيمن كاملاً." },
    recommandee: true,
  },
  {
    id: "degats",
    label: { fr: "Détail des dégâts", ar: "تفاصيل الأضرار" },
    aide: { fr: "Gros plan sur chaque point de choc.", ar: "لقطة قريبة لكل نقطة صدم." },
    recommandee: false,
  },
  {
    id: "contexte",
    label: { fr: "Vue d'ensemble du lieu", ar: "منظر عام لمكان الحادث" },
    aide: { fr: "Position des véhicules, signalisation, traces.", ar: "وضعية المركبات، العلامات، الآثار." },
    recommandee: false,
  },
  {
    id: "compteur",
    label: { fr: "Compteur kilométrique", ar: "عداد الكيلومترات" },
    aide: { fr: "Tableau de bord, contact mis.", ar: "لوحة القيادة، مع تشغيل المفتاح." },
    recommandee: false,
  },
];

/** Les 4 vues minimum recommandées. */
export const VUES_PHOTO_RECOMMANDEES = VUES_PHOTO.filter((v) => v.recommandee);

export function estVuePhotoValide(vue: unknown): vue is string {
  return typeof vue === "string" && VUES_PHOTO.some((v) => v.id === vue);
}

export function libelleVuePhoto(vue: string | null | undefined, lang: Lang): string {
  if (!vue) return "";
  return VUES_PHOTO.find((v) => v.id === vue)?.label[lang] ?? vue;
}

/** Le champ « vue » n'a de sens que pour les photos de dégâts. */
export function typeAccepteVue(type: string): boolean {
  return type === "photos_degats";
}

// ----------------------------------------------------------------------------
// Chemin de stockage
// ----------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEGMENT_RE = /^[A-Za-z0-9_-]+$/;
const EXT_RE = /^(pdf|jpg|png|webp)$/;

/**
 * Chemin de l'objet : `<agence>/sinistres/<sinistre>/<uuid>.<ext>`.
 *
 * ⚠️ LE PREMIER SEGMENT DOIT ÊTRE L'AGENCE. La politique RLS posée en
 * phase 1 sur `storage.objects` l'impose :
 *   (storage.foldername(name))[1] = public.current_agency()
 * C'est elle qui garantit le cloisonnement multi-agences au niveau du
 * stockage lui-même, indépendamment du code applicatif. Les helpers du
 * module Tasrih (3 segments, sans agence) ne conviennent donc pas ici.
 *
 * Le nom de fichier est un UUID ALÉATOIRE : ni le nom d'origine (qui peut
 * contenir un nom de client), ni la référence du sinistre, ni une
 * immatriculation ne doivent apparaître dans une URL de stockage.
 */
export function buildSinistreStoragePath(
  agencyId: string,
  sinistreId: string,
  uuid: string,
  ext: string
): string | null {
  if (!SEGMENT_RE.test(agencyId)) return null;
  if (!SEGMENT_RE.test(sinistreId)) return null;
  if (!UUID_RE.test(uuid)) return null;
  if (!EXT_RE.test(ext)) return null;
  return `${agencyId}/sinistres/${sinistreId}/${uuid}.${ext}`;
}

/** Contrôle défensif avant tout appel au stockage (anti-traversée). */
export function isValidSinistreStoragePath(path: string, agencyId?: string): boolean {
  if (typeof path !== "string" || path.includes("..") || path.startsWith("/")) return false;
  const parts = path.split("/");
  if (parts.length !== 4) return false;
  const [agence, litteral, sinistre, fichier] = parts;
  if (litteral !== "sinistres") return false;
  if (!SEGMENT_RE.test(agence) || !SEGMENT_RE.test(sinistre)) return false;
  if (agencyId !== undefined && agence !== agencyId) return false;
  const point = fichier.lastIndexOf(".");
  if (point <= 0) return false;
  return UUID_RE.test(fichier.slice(0, point)) && EXT_RE.test(fichier.slice(point + 1));
}

// ----------------------------------------------------------------------------
// Permissions
// ----------------------------------------------------------------------------

export type ActionDocument = "voir" | "televerser" | "supprimer";

/**
 * Permission DÉDIÉE aux pièces, volontairement distincte de l'accès au
 * dossier : consulter un sinistre n'autorise pas à en extraire les pièces
 * d'identité. Même logique que `canTasrihDocument`.
 *
 *  - admin / manager : tout ;
 *  - agent           : voir et téléverser, jamais supprimer (une pièce
 *                      transmise à l'assureur ne s'efface pas d'un clic) ;
 *  - autres rôles    : lecture seule.
 */
export function canSinistreDocument(role: string | null | undefined, action: ActionDocument): boolean {
  const r = (role || "").toLowerCase();
  if (r === "admin" || r === "manager") return true;
  if (r === "agent") return action !== "supprimer";
  return action === "voir";
}

// ----------------------------------------------------------------------------
// Journal d'audit
// ----------------------------------------------------------------------------

export type ActionAudit = "ajoute" | "consulte" | "supprime";

export interface DocumentPourAudit {
  id?: string;
  sinistreId: string;
  type: string;
  vue?: string | null;
  tailleOctets?: number | null;
}

/**
 * Ligne de journal : identifiants, type de pièce et taille UNIQUEMENT.
 * Jamais le nom du fichier (il contient souvent un nom de personne), jamais
 * un numéro de CIN ou de permis, jamais le chemin de stockage.
 *
 * Même format texte que `documentAuditDetails` du module Tasrih : le champ
 * `details` du journal d'audit est une chaîne.
 */
export function documentAuditDetails(action: ActionAudit, doc: DocumentPourAudit): string {
  const verbes: Record<ActionAudit, string> = {
    ajoute: "Pièce ajoutée au dossier sinistre",
    consulte: "Consultation d'une pièce du dossier sinistre",
    supprime: "Pièce retirée du dossier sinistre",
  };
  const morceaux = [`type=${doc.type}`, `sinistre=${doc.sinistreId}`];
  if (doc.id) morceaux.push(`document=${doc.id}`);
  if (doc.vue) morceaux.push(`vue=${doc.vue}`);
  if (typeof doc.tailleOctets === "number") morceaux.push(`taille=${doc.tailleOctets}`);
  return `${verbes[action]} — ${morceaux.join(", ")}`;
}

// ----------------------------------------------------------------------------
// Check-list « dossier complet »
// ----------------------------------------------------------------------------

/** Document tel que l'API le renvoie au navigateur (jamais le chemin). */
export interface DocumentSinistre {
  id: string;
  type: string;
  vue: string | null;
  nomFichier: string;
  mimeType: string;
  tailleOctets: number;
  tailleOrigineOctets: number | null;
  largeurPx: number | null;
  hauteurPx: number | null;
  createdAt: string;
  uploadedBy: string | null;
}

export type EtatPiece = "fournie" | "manquante" | "facultative" | "saisie";

export interface LignePiece {
  id: string;
  label: Libelle;
  aide: Libelle;
  obligatoire: boolean;
  multiple: boolean;
  /** « fichier » : à téléverser ; « saisie » : renseigné dans le dossier. */
  justificatif: "fichier" | "saisie";
  etat: EtatPiece;
  /** Documents rattachés à cette pièce (vide pour une pièce de saisie). */
  documents: DocumentSinistre[];
}

export interface EvaluationDossier {
  lignes: LignePiece[];
  /** Pièces obligatoires encore absentes. */
  manquantes: LignePiece[];
  /** Toutes les pièces obligatoires sont réunies. */
  dossierComplet: boolean;
  /** Avancement sur les seules pièces OBLIGATOIRES (0 → 100). */
  progression: number;
  obligatoiresTotal: number;
  obligatoiresFournies: number;
  /** Vues recommandées encore absentes (information, jamais bloquante). */
  vuesManquantes: VuePhoto[];
}

/**
 * Données du dossier qui peuvent satisfaire une pièce « saisie ».
 * Clé = id de pièce, valeur = la donnée est-elle présente ?
 */
export type SaisiesDossier = Record<string, boolean>;

/**
 * Confronte la check-list contextuelle aux documents RÉELLEMENT téléversés.
 *
 * Différence majeure avec la phase 2 : plus aucune case à cocher déclarative
 * pour les pièces « fichier ». Une pièce est fournie quand le fichier existe,
 * point. Les pièces « saisie » (coordonnées du tiers) restent satisfaites par
 * les données du dossier.
 */
export function evaluerDossier(
  contexte: ContextePieces,
  documents: readonly DocumentSinistre[],
  saisies: SaisiesDossier = {}
): EvaluationDossier {
  const parType = new Map<string, DocumentSinistre[]>();
  for (const doc of documents) {
    const liste = parType.get(doc.type);
    if (liste) liste.push(doc);
    else parType.set(doc.type, [doc]);
  }

  const lignes: LignePiece[] = PIECES_DECLARATION.filter((p) => p.requise(contexte)).map((p) => {
    const obligatoire = p.obligatoire(contexte);
    const docs = parType.get(p.id) ?? [];
    const fournie = p.justificatif === "fichier" ? docs.length > 0 : saisies[p.id] === true;

    let etat: EtatPiece;
    if (fournie) etat = p.justificatif === "saisie" ? "saisie" : "fournie";
    else if (obligatoire) etat = "manquante";
    else etat = "facultative";

    return {
      id: p.id,
      label: p.label,
      aide: p.aide,
      obligatoire,
      multiple: p.multiple === true,
      justificatif: p.justificatif,
      etat,
      documents: docs,
    };
  });

  const obligatoires = lignes.filter((l) => l.obligatoire);
  const fournies = obligatoires.filter((l) => l.etat === "fournie" || l.etat === "saisie");
  const manquantes = lignes.filter((l) => l.etat === "manquante");

  const photos = parType.get("photos_degats") ?? [];
  const vuesPresentes = new Set(photos.map((d) => d.vue).filter(Boolean) as string[]);
  const photosAttendues = PIECES_DECLARATION.some(
    (p) => p.id === "photos_degats" && p.requise(contexte)
  );

  return {
    lignes,
    manquantes,
    dossierComplet: manquantes.length === 0,
    progression: obligatoires.length === 0 ? 100 : Math.round((fournies.length / obligatoires.length) * 100),
    obligatoiresTotal: obligatoires.length,
    obligatoiresFournies: fournies.length,
    vuesManquantes: photosAttendues
      ? VUES_PHOTO_RECOMMANDEES.filter((v) => !vuesPresentes.has(v.id))
      : [],
  };
}

/** Libellé court de l'indicateur « dossier complet ». */
export function libelleDossier(
  evaluation: EvaluationDossier,
  lang: Lang
): { titre: string; detail: string; tone: "success" | "warning" | "danger" } {
  const { dossierComplet, obligatoiresFournies, obligatoiresTotal } = evaluation;
  if (dossierComplet) {
    return {
      titre: lang === "ar" ? "الملف مكتمل" : "Dossier complet",
      detail:
        lang === "ar"
          ? `جميع الوثائق الإلزامية متوفرة (${obligatoiresTotal}/${obligatoiresTotal}).`
          : `Toutes les pièces obligatoires sont réunies (${obligatoiresTotal}/${obligatoiresTotal}).`,
      tone: "success",
    };
  }
  const reste = obligatoiresTotal - obligatoiresFournies;
  return {
    titre: lang === "ar" ? "الملف غير مكتمل" : "Dossier incomplet",
    detail:
      lang === "ar"
        ? `${reste} وثيقة إلزامية ناقصة (${obligatoiresFournies}/${obligatoiresTotal}).`
        : `${reste} pièce${reste > 1 ? "s" : ""} obligatoire${reste > 1 ? "s" : ""} manquante${reste > 1 ? "s" : ""} (${obligatoiresFournies}/${obligatoiresTotal}).`,
    tone: reste > 2 ? "danger" : "warning",
  };
}

// =============================================================================
// Sinistres — phase 2 : ASSISTANT DE DÉCLARATION (logique pure, FR/AR).
//
// Module partagé client ET serveur : aucune dépendance Prisma, aucun accès
// réseau. Il décrit les quatre étapes de l'assistant (circonstances, tiers,
// documents, récapitulatif), normalise les données stockées en JSONB et
// construit le message prêt à envoyer à l'assureur.
//
// Les DÉLAIS ne sont PAS définis ici : la règle de calcul vit dans un seul
// fichier, `src/lib/sinistres/delais.ts`.
// =============================================================================

import {
  calculerDateLimiteDeclaration,
  delaiPourType,
  expliquerRegle,
  formaterDateLimite,
  type Libelle,
} from "@/lib/sinistres/delais";

export type Lang = "fr" | "ar";

// Réexporté : le vocabulaire bilingue est défini dans `delais.ts`, mais les
// modules de la phase 3 (documents, constat) le consomment via ce module.
export type { Libelle };

const tx = (l: Libelle, lang: Lang) => (lang === "ar" ? l.ar : l.fr);

// -----------------------------------------------------------------------------
// 1. Étapes de l'assistant
// -----------------------------------------------------------------------------
export const ETAPES_DECLARATION = [
  { id: "circonstances", titre: { fr: "Circonstances", ar: "الظروف" }, icone: "checklist" },
  { id: "tiers", titre: { fr: "Tiers", ar: "الأطراف" }, icone: "clients" },
  { id: "documents", titre: { fr: "Documents", ar: "الوثائق" }, icone: "document" },
  { id: "recapitulatif", titre: { fr: "Récapitulatif", ar: "الملخص" }, icone: "checklist-done" },
] as const;

export type EtapeDeclaration = (typeof ETAPES_DECLARATION)[number]["id"];

// -----------------------------------------------------------------------------
// 2. Référentiels de l'étape « Circonstances »
// -----------------------------------------------------------------------------
export interface OptionChoix {
  id: string;
  label: Libelle;
}

export const METEO: readonly OptionChoix[] = [
  { id: "degage", label: { fr: "Temps dégagé", ar: "جو صافٍ" } },
  { id: "pluie", label: { fr: "Pluie", ar: "مطر" } },
  { id: "brouillard", label: { fr: "Brouillard", ar: "ضباب" } },
  { id: "vent_sable", label: { fr: "Vent de sable", ar: "رياح رملية" } },
  { id: "grele_neige", label: { fr: "Grêle ou neige", ar: "برد أو ثلج" } },
];

export const LUMINOSITE: readonly OptionChoix[] = [
  { id: "jour", label: { fr: "Plein jour", ar: "وضح النهار" } },
  { id: "aube_crepuscule", label: { fr: "Aube ou crépuscule", ar: "الفجر أو الغسق" } },
  { id: "nuit_eclairee", label: { fr: "Nuit, voie éclairée", ar: "ليل، طريق مضاء" } },
  { id: "nuit_non_eclairee", label: { fr: "Nuit, voie non éclairée", ar: "ليل، طريق غير مضاء" } },
];

export const TYPE_VOIE: readonly OptionChoix[] = [
  { id: "autoroute", label: { fr: "Autoroute", ar: "طريق سيار" } },
  { id: "route_nationale", label: { fr: "Route nationale", ar: "طريق وطنية" } },
  { id: "route_regionale", label: { fr: "Route régionale ou provinciale", ar: "طريق جهوية أو إقليمية" } },
  { id: "voie_urbaine", label: { fr: "Voie urbaine", ar: "طريق حضرية" } },
  { id: "rond_point", label: { fr: "Rond-point ou carrefour", ar: "دوار أو ملتقى طرق" } },
  { id: "parking", label: { fr: "Parking ou stationnement", ar: "موقف سيارات" } },
  { id: "piste", label: { fr: "Piste non revêtue", ar: "مسلك غير معبد" } },
];

export const ETAT_CHAUSSEE: readonly OptionChoix[] = [
  { id: "sec", label: { fr: "Chaussée sèche", ar: "طريق جافة" } },
  { id: "mouille", label: { fr: "Chaussée mouillée", ar: "طريق مبللة" } },
  { id: "travaux", label: { fr: "Travaux ou obstacle", ar: "أشغال أو عائق" } },
  { id: "degradee", label: { fr: "Chaussée dégradée", ar: "طريق متضررة" } },
];

export const POINT_CHOC: readonly OptionChoix[] = [
  { id: "avant", label: { fr: "Avant", ar: "الأمام" } },
  { id: "avant_gauche", label: { fr: "Avant gauche", ar: "الأمام الأيسر" } },
  { id: "avant_droit", label: { fr: "Avant droit", ar: "الأمام الأيمن" } },
  { id: "lateral_gauche", label: { fr: "Latéral gauche", ar: "الجانب الأيسر" } },
  { id: "lateral_droit", label: { fr: "Latéral droit", ar: "الجانب الأيمن" } },
  { id: "arriere", label: { fr: "Arrière", ar: "الخلف" } },
  { id: "arriere_gauche", label: { fr: "Arrière gauche", ar: "الخلف الأيسر" } },
  { id: "arriere_droit", label: { fr: "Arrière droit", ar: "الخلف الأيمن" } },
  { id: "toit_dessous", label: { fr: "Toit ou dessous de caisse", ar: "السقف أو أسفل الهيكل" } },
  { id: "multiple", label: { fr: "Points multiples", ar: "نقاط متعددة" } },
];

export const CANAUX_DECLARATION: readonly OptionChoix[] = [
  { id: "email", label: { fr: "E-mail", ar: "بريد إلكتروني" } },
  { id: "whatsapp", label: { fr: "WhatsApp", ar: "واتساب" } },
  { id: "agence", label: { fr: "Dépôt en agence", ar: "إيداع بالوكالة" } },
  { id: "courrier", label: { fr: "Courrier recommandé", ar: "بريد مضمون" } },
  { id: "portail", label: { fr: "Portail assureur", ar: "بوابة شركة التأمين" } },
  { id: "telephone", label: { fr: "Téléphone (confirmé par écrit)", ar: "هاتف (مؤكد كتابةً)" } },
];

export const CANAUX_VALIDES = CANAUX_DECLARATION.map((c) => c.id);

/** Libellé d'une option, repli sur la valeur brute si l'option est inconnue. */
export function libelleOption(
  liste: readonly OptionChoix[],
  id: string | null | undefined,
  lang: Lang
): string {
  if (!id) return "";
  const found = liste.find((o) => o.id === id);
  return found ? tx(found.label, lang) : id;
}

// -----------------------------------------------------------------------------
// 3. Données saisies (colonnes JSONB de la table `sinistres`)
// -----------------------------------------------------------------------------
export interface DeclarationCirconstances {
  meteo: string | null;
  luminosite: string | null;
  typeVoie: string | null;
  etatChaussee: string | null;
  pointChoc: string | null;
  /** Vitesse estimée en km/h au moment des faits. */
  vitesseEstimee: number | null;
  /** Le véhicule est-il resté roulant ? */
  vehiculeRoulant: boolean | null;
  /** Le véhicule a-t-il dû être remorqué ? */
  remorquage: boolean | null;
  /** Récit libre : « ce qui s'est passé », dans les mots de l'agent. */
  recit: string;
  /** Dégâts apparents constatés sur le véhicule de l'agence. */
  degatsApparents: string;
}

export const CIRCONSTANCES_VIDES: DeclarationCirconstances = {
  meteo: null,
  luminosite: null,
  typeVoie: null,
  etatChaussee: null,
  pointChoc: null,
  vitesseEstimee: null,
  vehiculeRoulant: null,
  remorquage: null,
  recit: "",
  degatsApparents: "",
};

export interface DeclarationTiers {
  typePartie: "tiers" | "temoin" | "blesse";
  nom: string;
  cin: string;
  telephone: string;
  adresse: string;
  vehicleImmatriculation: string;
  assureur: string;
  numeroPolice: string;
  observations: string;
}

export const TIERS_VIDE: DeclarationTiers = {
  typePartie: "tiers",
  nom: "",
  cin: "",
  telephone: "",
  adresse: "",
  vehicleImmatriculation: "",
  assureur: "",
  numeroPolice: "",
  observations: "",
};

export const TYPES_PARTIE: readonly OptionChoix[] = [
  { id: "tiers", label: { fr: "Tiers impliqué", ar: "طرف معني" } },
  { id: "temoin", label: { fr: "Témoin", ar: "شاهد" } },
  { id: "blesse", label: { fr: "Blessé", ar: "مصاب" } },
];

/** État d'une pièce de la check-list « Documents ». */
export interface DeclarationPiece {
  id: string;
  /** Pièce réunie et prête à être jointe. */
  fournie: boolean;
  /** Référence libre : n° de récépissé, date du constat, nom du fichier… */
  reference: string;
}

// -----------------------------------------------------------------------------
// 4. Check-list des pièces à joindre
// -----------------------------------------------------------------------------
// `condition` décide si la pièce est demandée pour CE sinistre, et si elle
// est obligatoire. Rien n'est inventé : ce sont les pièces habituellement
// réclamées par les compagnies marocaines.
//
// ⚠️ À VALIDER AVEC L'ASSUREUR : la liste exacte figure dans les conditions
// particulières du contrat et peut varier d'une compagnie à l'autre.
export interface ContextePieces {
  type: string;
  blesses: boolean;
  pvPolice: boolean;
  constatAmiable: boolean;
  /** Au moins un tiers identifié. */
  avecTiers: boolean;
}

export interface DefinitionPiece {
  id: string;
  label: Libelle;
  aide: Libelle;
  /** Pièce demandée pour ce sinistre ? */
  requise: (c: ContextePieces) => boolean;
  /** Pièce bloquante pour un dossier complet ? */
  obligatoire: (c: ContextePieces) => boolean;
  /**
   * Comment la pièce est justifiée (phase 3) :
   *  - « fichier » : satisfaite par un DOCUMENT TÉLÉVERSÉ dont le
   *    `type_document` vaut cet `id` (plus aucune case à cocher manuelle) ;
   *  - « saisie »  : satisfaite par des données du dossier (ex. les
   *    coordonnées du tiers), il n'y a rien à téléverser.
   */
  justificatif: "fichier" | "saisie";
  /** Plusieurs fichiers attendus (photos, factures…). */
  multiple?: boolean;
}

export const PIECES_DECLARATION: readonly DefinitionPiece[] = [
  {
    id: "constat_amiable",
    label: { fr: "Constat amiable signé", ar: "محضر ودي موقع" },
    aide: { fr: "Les deux exemplaires, recto et verso.", ar: "النسختان، الوجه والظهر." },
    requise: (c) => c.constatAmiable || c.avecTiers,
    obligatoire: (c) => c.constatAmiable,
    justificatif: "fichier",
  },
  {
    id: "pv_autorite",
    label: { fr: "PV de police ou de gendarmerie", ar: "محضر الشرطة أو الدرك" },
    aide: { fr: "Obligatoire en cas de blessés, de délit de fuite ou de vol.", ar: "إلزامي في حالة الإصابات أو الفرار أو السرقة." },
    requise: (c) => c.pvPolice || c.blesses || c.type === "vol",
    obligatoire: (c) => c.pvPolice || c.blesses,
    justificatif: "fichier",
  },
  {
    id: "recepisse_plainte",
    label: { fr: "Récépissé de dépôt de plainte", ar: "وصل إيداع الشكاية" },
    aide: { fr: "Vol et vandalisme : la plainte conditionne l'indemnisation.", ar: "السرقة والتخريب: الشكاية شرط للتعويض." },
    requise: (c) => c.type === "vol" || c.type === "vandalisme",
    obligatoire: (c) => c.type === "vol",
    justificatif: "fichier",
  },
  {
    id: "carte_grise",
    label: { fr: "Carte grise du véhicule", ar: "البطاقة الرمادية للمركبة" },
    aide: { fr: "Copie lisible recto-verso.", ar: "نسخة واضحة من الوجهين." },
    requise: () => true,
    obligatoire: () => true,
    justificatif: "fichier",
  },
  {
    id: "attestation_assurance",
    label: { fr: "Attestation d'assurance en cours", ar: "شهادة التأمين السارية" },
    aide: { fr: "Doit couvrir la date du sinistre.", ar: "يجب أن تغطي تاريخ الحادث." },
    requise: () => true,
    obligatoire: () => true,
    justificatif: "fichier",
  },
  {
    id: "permis_conducteur",
    label: { fr: "Permis du conducteur au moment des faits", ar: "رخصة سياقة السائق وقت الحادث" },
    aide: { fr: "Copie du permis du locataire ou du conducteur désigné.", ar: "نسخة من رخصة المكتري أو السائق المعين." },
    requise: () => true,
    obligatoire: () => true,
    justificatif: "fichier",
  },
  {
    id: "contrat_location",
    label: { fr: "Contrat de location signé", ar: "عقد الكراء الموقع" },
    aide: { fr: "Justifie l'affectation du véhicule au conducteur.", ar: "يثبت إسناد المركبة إلى السائق." },
    requise: () => true,
    obligatoire: () => true,
    justificatif: "fichier",
  },
  {
    id: "photos_degats",
    label: { fr: "Photos des dégâts", ar: "صور الأضرار" },
    aide: { fr: "Vue d'ensemble + détails, avant toute réparation.", ar: "صورة عامة + تفاصيل، قبل أي إصلاح." },
    requise: (c) => c.type !== "vol",
    obligatoire: () => false,
    justificatif: "fichier",
    multiple: true,
  },
  {
    id: "devis_reparation",
    label: { fr: "Devis de réparation", ar: "تقدير تكلفة الإصلاح" },
    aide: { fr: "À ne faire exécuter qu'après le passage de l'expert.", ar: "لا يُنفذ إلا بعد مرور الخبير." },
    requise: (c) => c.type !== "vol",
    obligatoire: () => false,
    justificatif: "fichier",
    multiple: true,
  },
  {
    id: "certificat_medical",
    label: { fr: "Certificat médical initial", ar: "الشهادة الطبية الأولية" },
    aide: { fr: "Un certificat par personne blessée.", ar: "شهادة لكل شخص مصاب." },
    requise: (c) => c.blesses,
    obligatoire: (c) => c.blesses,
    justificatif: "fichier",
    multiple: true,
  },
  {
    id: "coordonnees_tiers",
    label: { fr: "Coordonnées et assurance du tiers", ar: "معطيات الطرف الآخر وتأمينه" },
    aide: { fr: "Nom, CIN, immatriculation, compagnie et n° de police.", ar: "الاسم، البطاقة الوطنية، رقم التسجيل، الشركة ورقم الوثيقة." },
    requise: (c) => c.avecTiers,
    obligatoire: (c) => c.avecTiers,
    justificatif: "saisie",
  },
  {
    id: "cin_conducteur",
    label: { fr: "CIN du conducteur", ar: "البطاقة الوطنية للسائق" },
    aide: { fr: "Carte nationale ou passeport, recto-verso.", ar: "البطاقة الوطنية أو جواز السفر، من الوجهين." },
    requise: () => true,
    obligatoire: () => true,
    justificatif: "fichier",
  },
  {
    id: "facture_reparation",
    label: { fr: "Factures de réparation", ar: "فواتير الإصلاح" },
    aide: { fr: "Après accord de l'assureur, pour le remboursement.", ar: "بعد موافقة المؤمن، من أجل الاسترجاع." },
    requise: (c) => c.type !== "vol",
    obligatoire: () => false,
    justificatif: "fichier",
    multiple: true,
  },
  {
    id: "rapport_expert",
    label: { fr: "Rapport d'expertise", ar: "تقرير الخبرة" },
    aide: { fr: "Remis par l'expert mandaté par la compagnie.", ar: "يسلمه الخبير المنتدب من طرف الشركة." },
    requise: () => true,
    obligatoire: () => false,
    justificatif: "fichier",
  },
];

/** Pièces réellement demandées pour ce sinistre, dans l'ordre d'affichage. */
export function piecesAttendues(contexte: ContextePieces): DefinitionPiece[] {
  return PIECES_DECLARATION.filter((p) => p.requise(contexte));
}

/** Identifiants des pièces obligatoires non encore réunies. */
export function piecesManquantes(
  contexte: ContextePieces,
  etat: readonly DeclarationPiece[]
): DefinitionPiece[] {
  const fournies = new Set(etat.filter((p) => p.fournie).map((p) => p.id));
  return piecesAttendues(contexte).filter((p) => p.obligatoire(contexte) && !fournies.has(p.id));
}

// -----------------------------------------------------------------------------
// 5. Normalisation (les colonnes JSONB peuvent contenir n'importe quoi)
// -----------------------------------------------------------------------------
function texte(v: unknown, max = 2000): string {
  return typeof v === "string" ? v.slice(0, max).trim() : "";
}

function choix(v: unknown, liste: readonly OptionChoix[]): string | null {
  return typeof v === "string" && liste.some((o) => o.id === v) ? v : null;
}

function booleenOuNul(v: unknown): boolean | null {
  return typeof v === "boolean" ? v : null;
}

export function normaliserCirconstances(input: unknown): DeclarationCirconstances {
  const o = (input ?? {}) as Record<string, unknown>;
  const vitesse = Number(o.vitesseEstimee);
  return {
    meteo: choix(o.meteo, METEO),
    luminosite: choix(o.luminosite, LUMINOSITE),
    typeVoie: choix(o.typeVoie, TYPE_VOIE),
    etatChaussee: choix(o.etatChaussee, ETAT_CHAUSSEE),
    pointChoc: choix(o.pointChoc, POINT_CHOC),
    vitesseEstimee: Number.isFinite(vitesse) && vitesse >= 0 && vitesse <= 400 ? Math.round(vitesse) : null,
    vehiculeRoulant: booleenOuNul(o.vehiculeRoulant),
    remorquage: booleenOuNul(o.remorquage),
    recit: texte(o.recit, 4000),
    degatsApparents: texte(o.degatsApparents, 1000),
  };
}

export function normaliserPieces(input: unknown): DeclarationPiece[] {
  if (!Array.isArray(input)) return [];
  const connues = new Set(PIECES_DECLARATION.map((p) => p.id));
  const vues = new Set<string>();
  const out: DeclarationPiece[] = [];
  for (const item of input) {
    const o = (item ?? {}) as Record<string, unknown>;
    const id = texte(o.id, 60);
    if (!connues.has(id) || vues.has(id)) continue;
    vues.add(id);
    out.push({ id, fournie: o.fournie === true, reference: texte(o.reference, 200) });
  }
  return out;
}

export function normaliserTiers(input: unknown): DeclarationTiers[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((item) => {
      const o = (item ?? {}) as Record<string, unknown>;
      const type = texte(o.typePartie, 20);
      return {
        typePartie: (["tiers", "temoin", "blesse"].includes(type) ? type : "tiers") as DeclarationTiers["typePartie"],
        nom: texte(o.nom, 160),
        cin: texte(o.cin, 40),
        telephone: texte(o.telephone, 40),
        adresse: texte(o.adresse, 300),
        vehicleImmatriculation: texte(o.vehicleImmatriculation, 40),
        assureur: texte(o.assureur, 160),
        numeroPolice: texte(o.numeroPolice, 80),
        observations: texte(o.observations, 600),
      };
    })
    .filter((t) => t.nom.length > 0)
    .slice(0, 20);
}

// -----------------------------------------------------------------------------
// 6. Message prêt à envoyer à l'assureur
// -----------------------------------------------------------------------------
export const TYPES_SINISTRE: readonly OptionChoix[] = [
  { id: "collision", label: { fr: "Collision", ar: "اصطدام" } },
  { id: "vol", label: { fr: "Vol", ar: "سرقة" } },
  { id: "incendie", label: { fr: "Incendie", ar: "حريق" } },
  { id: "bris_glace", label: { fr: "Bris de glace", ar: "كسر الزجاج" } },
  { id: "dommage_corporel", label: { fr: "Dommage corporel", ar: "أضرار جسدية" } },
  { id: "vandalisme", label: { fr: "Vandalisme", ar: "تخريب" } },
];

export const RESPONSABILITES: readonly OptionChoix[] = [
  { id: "responsable", label: { fr: "Responsable", ar: "مسؤول" } },
  { id: "non_responsable", label: { fr: "Non responsable", ar: "غير مسؤول" } },
  { id: "partagee", label: { fr: "Partagée", ar: "مشتركة" } },
  { id: "a_determiner", label: { fr: "À déterminer", ar: "قيد التحديد" } },
];

export interface DonneesDeclaration {
  reference: string;
  dateHeure: string | Date;
  ville: string;
  adresse?: string | null;
  type: string;
  responsabilite: string;
  blesses: boolean;
  constatAmiable: boolean;
  pvPolice: boolean;
  pvNumero?: string | null;
  pvAutorite?: string | null;
  vehicule: { marque: string; modele: string; plaque: string; annee?: number | null };
  conducteurNom?: string | null;
  conducteurCin?: string | null;
  reservationReference?: string | null;
  assureurNom?: string | null;
  numeroPolice?: string | null;
  numeroDossierAssureur?: string | null;
  montantEstime?: number | null;
  franchise?: number | null;
  circonstances: DeclarationCirconstances;
  tiers: DeclarationTiers[];
  pieces: DeclarationPiece[];
  agence: {
    nom: string;
    ville?: string | null;
    adresse?: string | null;
    telephone?: string | null;
    email?: string | null;
    ice?: string | null;
  };
}

function formaterDateHeure(value: string | Date, lang: Lang): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
    timeZone: "Africa/Casablanca",
    dateStyle: "long",
    timeStyle: "short",
  }).format(d);
}

function formaterMontant(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(lang === "ar" ? "ar-MA" : "fr-MA", {
    style: "currency",
    currency: "MAD",
    maximumFractionDigits: 2,
  }).format(value);
}

/** Objet du courriel / en-tête du message. */
export function objetMessageAssureur(d: DonneesDeclaration, lang: Lang): string {
  const nature = libelleOption(TYPES_SINISTRE, d.type, lang);
  if (lang === "ar") {
    return `تصريح بحادث — ${d.reference} — ${nature} — المركبة ${d.vehicule.plaque}${d.numeroPolice ? ` — الوثيقة رقم ${d.numeroPolice}` : ""}`;
  }
  return `Déclaration de sinistre — ${d.reference} — ${nature} — Véhicule ${d.vehicule.plaque}${d.numeroPolice ? ` — Police n° ${d.numeroPolice}` : ""}`;
}

/**
 * Message prêt à envoyer (e-mail, WhatsApp, dépôt en agence).
 * Il reprend l'intégralité des éléments attendus par une compagnie
 * marocaine et rappelle l'échéance calculée par `delais.ts`.
 */
export function construireMessageAssureur(d: DonneesDeclaration, lang: Lang): string {
  const dateLimite = calculerDateLimiteDeclaration(d.dateHeure, d.type);
  const lignes: string[] = [];
  const nature = libelleOption(TYPES_SINISTRE, d.type, lang);
  const responsabilite = libelleOption(RESPONSABILITES, d.responsabilite, lang);
  const lieu = [d.ville, d.adresse].filter(Boolean).join(", ");
  const vehicule = `${d.vehicule.marque} ${d.vehicule.modele} (${d.vehicule.plaque})`;
  const tiers = d.tiers.filter((t) => t.typePartie === "tiers");
  const temoins = d.tiers.filter((t) => t.typePartie === "temoin");
  const blesses = d.tiers.filter((t) => t.typePartie === "blesse");
  const piecesFournies = d.pieces.filter((p) => p.fournie);
  const c = d.circonstances;

  const detailsCirconstances = [
    libelleOption(METEO, c.meteo, lang),
    libelleOption(LUMINOSITE, c.luminosite, lang),
    libelleOption(TYPE_VOIE, c.typeVoie, lang),
    libelleOption(ETAT_CHAUSSEE, c.etatChaussee, lang),
    c.vitesseEstimee !== null ? (lang === "ar" ? `السرعة التقريبية ${c.vitesseEstimee} كلم/س` : `vitesse estimée ${c.vitesseEstimee} km/h`) : "",
    c.pointChoc ? (lang === "ar" ? `نقطة الصدم: ${libelleOption(POINT_CHOC, c.pointChoc, lang)}` : `point de choc : ${libelleOption(POINT_CHOC, c.pointChoc, lang)}`) : "",
  ].filter(Boolean);

  if (lang === "ar") {
    lignes.push(`الموضوع: ${objetMessageAssureur(d, lang)}`, "");
    lignes.push("السيد(ة) المسؤول(ة) عن قسم الحوادث،", "");
    lignes.push(
      `بصفتنا وكالة لكراء السيارات، نصرح لديكم بالحادث الذي وقع يوم ${formaterDateHeure(d.dateHeure, lang)} بـ ${lieu || "—"}، والذي تعرضت له مركبتنا ${vehicule}${d.numeroPolice ? `، المؤمنة لديكم بموجب الوثيقة رقم ${d.numeroPolice}` : ""}.`
    );
    lignes.push("");
    lignes.push("• طبيعة الحادث: " + nature);
    lignes.push("• المسؤولية: " + responsabilite);
    if (d.conducteurNom) lignes.push(`• السائق وقت الحادث: ${d.conducteurNom}${d.conducteurCin ? ` (ب.ت.و ${d.conducteurCin})` : ""}`);
    if (d.reservationReference) lignes.push(`• عقد الكراء: ${d.reservationReference}`);
    lignes.push(`• محضر ودي: ${d.constatAmiable ? "نعم" : "لا"}`);
    lignes.push(
      `• محضر السلطات: ${d.pvPolice ? `نعم${d.pvNumero ? ` (رقم ${d.pvNumero})` : ""}${d.pvAutorite ? ` — ${d.pvAutorite === "police" ? "الشرطة" : "الدرك الملكي"}` : ""}` : "لا"}`
    );
    lignes.push(`• إصابات: ${d.blesses ? "نعم" : "لا"}`);
    if (detailsCirconstances.length) lignes.push(`• الظروف: ${detailsCirconstances.join(" ، ")}`);
    if (c.degatsApparents) lignes.push(`• الأضرار الظاهرة: ${c.degatsApparents}`);
    if (c.remorquage !== null) lignes.push(`• جر المركبة: ${c.remorquage ? "نعم" : "لا"}`);
    if (d.montantEstime) lignes.push(`• التقدير الأولي للأضرار: ${formaterMontant(d.montantEstime, lang)}`);
    if (c.recit) lignes.push("", "وصف الحادث:", c.recit);

    if (tiers.length) {
      lignes.push("", "الأطراف المعنية:");
      tiers.forEach((t, i) =>
        lignes.push(
          `${i + 1}. ${t.nom}${t.cin ? ` — ب.ت.و ${t.cin}` : ""}${t.vehicleImmatriculation ? ` — المركبة ${t.vehicleImmatriculation}` : ""}${t.assureur ? ` — ${t.assureur}` : ""}${t.numeroPolice ? ` — الوثيقة ${t.numeroPolice}` : ""}${t.telephone ? ` — ${t.telephone}` : ""}`
        )
      );
    }
    if (temoins.length) {
      lignes.push("", "الشهود:");
      temoins.forEach((t, i) => lignes.push(`${i + 1}. ${t.nom}${t.telephone ? ` — ${t.telephone}` : ""}`));
    }
    if (blesses.length) {
      lignes.push("", "المصابون:");
      blesses.forEach((t, i) => lignes.push(`${i + 1}. ${t.nom}${t.observations ? ` — ${t.observations}` : ""}`));
    }
    if (piecesFournies.length) {
      lignes.push("", "الوثائق المرفقة:");
      piecesFournies.forEach((p) => {
        const def = PIECES_DECLARATION.find((x) => x.id === p.id);
        lignes.push(`- ${def ? tx(def.label, lang) : p.id}${p.reference ? ` (${p.reference})` : ""}`);
      });
    }

    lignes.push(
      "",
      `يندرج هذا التصريح ضمن أجل ${delaiPourType(d.type)} أيام عمل المعمول به (آخر أجل: ${formaterDateLimite(dateLimite, lang)}).`,
      "",
      "نبقى رهن إشارتكم لتقديم أي وثيقة إضافية، وتفضلوا بقبول فائق الاحترام.",
      "",
      d.agence.nom,
      [d.agence.telephone, d.agence.email].filter(Boolean).join(" — "),
      d.agence.ice ? `المعرف الموحد للمقاولة: ${d.agence.ice}` : ""
    );
    return lignes.filter((l) => l !== undefined).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  lignes.push(`Objet : ${objetMessageAssureur(d, lang)}`, "");
  lignes.push("Madame, Monsieur,", "");
  lignes.push(
    `En qualité d'agence de location de véhicules, nous vous déclarons le sinistre survenu le ${formaterDateHeure(d.dateHeure, lang)} à ${lieu || "—"}, impliquant notre véhicule ${vehicule}${d.numeroPolice ? `, assuré auprès de vous sous la police n° ${d.numeroPolice}` : ""}.`
  );
  lignes.push("");
  lignes.push(`• Nature du sinistre : ${nature}`);
  lignes.push(`• Responsabilité : ${responsabilite}`);
  if (d.conducteurNom) lignes.push(`• Conducteur au moment des faits : ${d.conducteurNom}${d.conducteurCin ? ` (CIN ${d.conducteurCin})` : ""}`);
  if (d.reservationReference) lignes.push(`• Contrat de location : ${d.reservationReference}`);
  lignes.push(`• Constat amiable : ${d.constatAmiable ? "oui" : "non"}`);
  lignes.push(
    `• PV des autorités : ${d.pvPolice ? `oui${d.pvNumero ? ` (n° ${d.pvNumero})` : ""}${d.pvAutorite ? ` — ${d.pvAutorite === "police" ? "police" : "gendarmerie royale"}` : ""}` : "non"}`
  );
  lignes.push(`• Blessés : ${d.blesses ? "oui" : "non"}`);
  if (detailsCirconstances.length) lignes.push(`• Circonstances : ${detailsCirconstances.join(", ")}`);
  if (c.degatsApparents) lignes.push(`• Dégâts apparents : ${c.degatsApparents}`);
  if (c.remorquage !== null) lignes.push(`• Remorquage : ${c.remorquage ? "oui" : "non"}`);
  if (d.montantEstime) lignes.push(`• Estimation provisoire des dommages : ${formaterMontant(d.montantEstime, lang)}`);
  if (c.recit) lignes.push("", "Déroulé des faits :", c.recit);

  if (tiers.length) {
    lignes.push("", "Tiers impliqué(s) :");
    tiers.forEach((t, i) =>
      lignes.push(
        `${i + 1}. ${t.nom}${t.cin ? ` — CIN ${t.cin}` : ""}${t.vehicleImmatriculation ? ` — véhicule ${t.vehicleImmatriculation}` : ""}${t.assureur ? ` — ${t.assureur}` : ""}${t.numeroPolice ? ` — police n° ${t.numeroPolice}` : ""}${t.telephone ? ` — ${t.telephone}` : ""}`
      )
    );
  }
  if (temoins.length) {
    lignes.push("", "Témoin(s) :");
    temoins.forEach((t, i) => lignes.push(`${i + 1}. ${t.nom}${t.telephone ? ` — ${t.telephone}` : ""}`));
  }
  if (blesses.length) {
    lignes.push("", "Blessé(s) :");
    blesses.forEach((t, i) => lignes.push(`${i + 1}. ${t.nom}${t.observations ? ` — ${t.observations}` : ""}`));
  }
  if (piecesFournies.length) {
    lignes.push("", "Pièces jointes :");
    piecesFournies.forEach((p) => {
      const def = PIECES_DECLARATION.find((x) => x.id === p.id);
      lignes.push(`- ${def ? tx(def.label, lang) : p.id}${p.reference ? ` (${p.reference})` : ""}`);
    });
  }

  lignes.push(
    "",
    `Cette déclaration vous est adressée dans le délai de ${delaiPourType(d.type)} jours ouvrables retenu pour ce type de sinistre (échéance : ${formaterDateLimite(dateLimite, lang)} — ${expliquerRegle(d.type, lang)}).`,
    "",
    "Nous restons à votre disposition pour toute pièce complémentaire et vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées.",
    "",
    d.agence.nom,
    [d.agence.telephone, d.agence.email].filter(Boolean).join(" — "),
    d.agence.ice ? `ICE : ${d.agence.ice}` : ""
  );

  return lignes.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Constantes partagées — libellés, tons sémantiques et icônes des statuts.
//
// Grammaire visuelle (une couleur = une réponse à « pourquoi c'est coloré ? ») :
//   success (vert)   → disponible, payé, vérifié, terminé, confirmé
//   info    (bleu)   → loué, en cours de location, planifié, entretien
//   warning (ambre)  → en attente, partiel, intervention en cours, échéance proche
//   danger  (rouge)  → impayé, annulé, hors service, retard, blacklist
//   admin   (violet) → obligation administrative / légale (vignette, assurance, CT)
//   neutral (gris)   → terminé/archivé sans enjeu, contexte
//
// Les tons sont des classes `.tone-*` définies dans globals.css : fond très
// léger + texte coloré + filet discret. Jamais de bloc saturé.

export const VEHICLE_STATUS = {
  available: { label: "Disponible", color: "tone-success", dot: "bg-success" },
  rented: { label: "Loué", color: "tone-info", dot: "bg-info" },
  maintenance: { label: "En maintenance", color: "tone-warning", dot: "bg-warning" },
  reserved: { label: "Réservé", color: "tone-neutral", dot: "bg-ink-mute" },
  out_of_service: { label: "Hors service", color: "tone-danger", dot: "bg-brand" },
} as const;

export const RESERVATION_STATUS = {
  pending: { label: "En attente", color: "tone-warning" },
  confirmed: { label: "Confirmée", color: "tone-success" },
  active: { label: "En cours", color: "tone-info" },
  completed: { label: "Terminée", color: "tone-neutral" },
  cancelled: { label: "Annulée", color: "tone-danger" },
  no_show: { label: "No-show", color: "tone-warning" },
} as const;

export const PAYMENT_STATUS = {
  unpaid: { label: "Impayée", color: "tone-danger" },
  partial: { label: "Partiel", color: "tone-warning" },
  paid: { label: "Payée", color: "tone-success" },
} as const;

export const PAYMENT_METHOD = {
  cash: "Espèces",
  card: "Carte bancaire",
  cheque: "Chèque",
  bank_transfer: "Virement",
} as const;

export const MAINTENANCE_STATUS = {
  scheduled: { label: "Planifiée", color: "tone-info" },
  in_progress: { label: "En cours", color: "tone-warning" },
  completed: { label: "Terminée", color: "tone-success" },
  cancelled: { label: "Annulée", color: "tone-neutral" },
} as const;

// Types d'intervention — identification sémantique, pas décorative :
//   mechanical : intervention mécanique          → neutre graphite
//   service    : entretien / consommable planifié → bleu acier discret
//   admin      : obligation légale / administrative → violet assourdi
// L'urgence (retard, échéance) reste portée par la pastille d'échéance,
// jamais par le type.
export const MAINTENANCE_TYPES = {
  oil_change: { label: "Vidange", icon: "Droplet", family: "service" },
  adblue: { label: "AdBlue", icon: "FlaskConical", family: "service" },
  tires: { label: "Pneus", icon: "Disc", family: "mechanical" },
  brakes: { label: "Freinage", icon: "Disc3", family: "mechanical" },
  technical_inspection: { label: "Visite technique", icon: "ClipboardCheck", family: "admin" },
  insurance_renewal: { label: "Assurance", icon: "ShieldCheck", family: "admin" },
  vignette: { label: "Vignette", icon: "Receipt", family: "admin" },
  repair: { label: "Réparation", icon: "Wrench", family: "mechanical" },
  other: { label: "Autre", icon: "Settings", family: "mechanical" },
} as const;

export type MaintenanceFamily = (typeof MAINTENANCE_TYPES)[keyof typeof MAINTENANCE_TYPES]["family"];

// Ton visuel d'une famille d'intervention (classes `.tone-*`).
export const MAINTENANCE_FAMILY_TONE: Record<MaintenanceFamily, string> = {
  mechanical: "tone-neutral",
  service: "tone-info",
  admin: "tone-admin",
};

export const FUEL_TYPES = {
  essence: "Essence",
  diesel: "Diesel",
  hybride: "Hybride",
  électrique: "Électrique",
} as const;

export const TRANSMISSION_TYPES = {
  manuelle: "Manuelle",
  automatique: "Automatique",
} as const;

export const CLIENT_KYC_STATUS = {
  pending: { label: "En attente", color: "tone-warning" },
  verified: { label: "Vérifié", color: "tone-success" },
  rejected: { label: "Rejeté", color: "tone-danger" },
} as const;

// ============================================================
// PALETTE DATA — catégories de véhicules
// ------------------------------------------------------------
// Couleurs modernes, lumineuses et distinctes : aucune teinte terreuse
// (pas de marron, d'olive, de vert forêt ni de bleu marine). L'ordre est
// fixe et lié au nom de la catégorie : une catégorie garde la même
// couleur d'un écran à l'autre et d'une session à l'autre.
// ============================================================
export const CATEGORY_COLORS: Record<string, string> = {
  citadine: "#2563eb",   // blue
  berline: "#c8101e",    // automotive red
  suv: "#16a34a",        // green
  premium: "#7c3aed",    // violet
  economique: "#0891b2", // cyan
  utilitaire: "#f59e0b", // amber
};

// Repli : les 6 couleurs de la palette data, dans un ordre stable.
export const DATA_PALETTE = [
  "#2563eb", // blue
  "#c8101e", // red
  "#16a34a", // green
  "#7c3aed", // violet
  "#0891b2", // cyan
  "#f59e0b", // amber
];

const CATEGORY_ALIASES: Record<string, string> = {
  citadine: "citadine",
  city: "citadine",
  compacte: "citadine",
  berline: "berline",
  sedan: "berline",
  suv: "suv",
  "4x4": "suv",
  premium: "premium",
  luxe: "premium",
  luxueuse: "premium",
  economique: "economique",
  économique: "economique",
  eco: "economique",
  utilitaire: "utilitaire",
  van: "utilitaire",
  pickup: "utilitaire",
};

function normalizeKey(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/** Couleur d'une catégorie — insensible aux accents, casse et espaces. */
export function getCategoryColor(name: string, fallbackIndex = 0): string {
  const key = normalizeKey(name);
  const canonical = CATEGORY_ALIASES[key] || key;
  return CATEGORY_COLORS[canonical] || DATA_PALETTE[fallbackIndex % DATA_PALETTE.length];
}

// Vignettes de substitution des véhicules — graphite neutre (jamais terreux),
// avec une très légère variation de luminosité selon la marque.
const BRAND_PLACEHOLDER_HUES = [220, 210, 200, 0, 220, 210];
export function getBrandGradient(brand: string): string {
  const hash = brand.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const hue = BRAND_PLACEHOLDER_HUES[hash % BRAND_PLACEHOLDER_HUES.length];
  const lightness = 19 + (hash % 4) * 2; // 19 → 25 %
  return `hsl(${hue}, 6%, ${lightness}%)`;
}

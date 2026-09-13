// Constantes partagées — libellés et couleurs pour les statuts
// Les couleurs utilisent les tokens sémantiques du système visuel
// (vert · bleu · ambre · rouge · gris) : elles s'adaptent seules au thème
// clair/sombre. Règle unique pour les badges : fond très pâle de la couleur
// + texte soutenu — jamais un bloc saturé avec du texte blanc.

export const VEHICLE_STATUS = {
  available: { label: "Disponible", color: "bg-success/10 text-success", dot: "bg-success-strong" },
  rented: { label: "Loué", color: "bg-info/10 text-info", dot: "bg-info" },
  maintenance: { label: "En maintenance", color: "bg-warning/10 text-warning", dot: "bg-warning-strong" },
  reserved: { label: "Réservé", color: "bg-brass-soft text-brass", dot: "bg-brass" },
  out_of_service: { label: "Hors service", color: "bg-destructive/10 text-destructive", dot: "bg-destructive" },
} as const;

export const RESERVATION_STATUS = {
  pending: { label: "En attente", color: "bg-warning/10 text-warning" },
  confirmed: { label: "Confirmée", color: "bg-info/10 text-info" },
  active: { label: "En cours", color: "bg-success/10 text-success" },
  completed: { label: "Terminée", color: "bg-secondary text-muted-foreground" },
  cancelled: { label: "Annulée", color: "bg-destructive/10 text-destructive" },
  no_show: { label: "No-show", color: "bg-warning/15 text-warning" },
} as const;

export const PAYMENT_STATUS = {
  unpaid: { label: "Impayée", color: "bg-destructive/10 text-destructive" },
  partial: { label: "Partiel", color: "bg-warning/10 text-warning" },
  paid: { label: "Payée", color: "bg-success/10 text-success" },
} as const;

export const PAYMENT_METHOD = {
  cash: "Espèces",
  card: "Carte bancaire",
  cheque: "Chèque",
  bank_transfer: "Virement",
} as const;

export const MAINTENANCE_STATUS = {
  scheduled: { label: "Planifiée", color: "bg-info/10 text-info" },
  in_progress: { label: "En cours", color: "bg-warning/10 text-warning" },
  completed: { label: "Terminée", color: "bg-success/10 text-success" },
  cancelled: { label: "Annulée", color: "bg-secondary text-muted-foreground" },
} as const;

export const MAINTENANCE_TYPES = {
  oil_change: { label: "Vidange", icon: "Droplet" },
  adblue: { label: "AdBlue", icon: "FlaskConical" },
  tires: { label: "Pneus", icon: "Disc" },
  brakes: { label: "Freinage", icon: "Disc3" },
  technical_inspection: { label: "Visite technique", icon: "ClipboardCheck" },
  insurance_renewal: { label: "Assurance", icon: "ShieldCheck" },
  vignette: { label: "Vignette", icon: "Receipt" },
  repair: { label: "Réparation", icon: "Wrench" },
  other: { label: "Autre", icon: "Settings" },
} as const;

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
  pending: { label: "En attente", color: "bg-warning/10 text-warning" },
  verified: { label: "Vérifié", color: "bg-success/10 text-success" },
  rejected: { label: "Rejeté", color: "bg-destructive/10 text-destructive" },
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

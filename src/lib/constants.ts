// Constantes partagées — libellés, tons sémantiques et icônes des statuts.
//
// Grammaire visuelle (une couleur = une réponse à « pourquoi c'est coloré ? ») :
//   success (vert)   → Confirmée, Payée, Contrat signé, Disponible, KYC vérifié
//   info    (bleu)   → En cours, Loué
//   warning (ambre) → En attente, Signature attendue, KYC en attente, Retour imminent
//   danger  (rouge)  → Impayée, En retard, Blacklisté, erreur
//   neutral (gris)   → Annulée, archivée, information sans priorité
//   admin   (violet) → obligation administrative / légale (vignette, assurance, CT)
//   violet  (violet) → Réservé
//   ardoise (ardoise)→ Immobilisé
//
// Les tons sont des classes `.tone-*` définies dans globals.css :
// fond teinté + texte coloré + filet discret. Jamais de bloc saturé,
// jamais la couleur seule (toujours pastille + texte).

// `dot` = pastille de couleur (repère graphique, jamais du texte) : elle
// utilise la variante `-strong` de la famille, vive en thème clair et
// strictement identique à la couleur de base en thème sombre.
export const VEHICLE_STATUS = {
  available: { label: "Disponible", color: "tone-success", dot: "bg-success-strong" },
  rented: { label: "Loué", color: "tone-info", dot: "bg-info-strong" },
  maintenance: { label: "En maintenance", color: "tone-warning", dot: "bg-warning-strong" },
  reserved: { label: "Réservé", color: "tone-violet", dot: "bg-violet-strong" },
  out_of_service: { label: "Immobilisé", color: "tone-slate", dot: "bg-slate-strong" },
} as const;

export const RESERVATION_STATUS = {
  pending: { label: "En attente", color: "tone-warning" },
  confirmed: { label: "Confirmée", color: "tone-violet" },
  active: { label: "En cours", color: "tone-info" },
  completed: { label: "Terminée", color: "tone-success" },
  cancelled: { label: "Annulée", color: "tone-neutral" },
  no_show: { label: "No-show", color: "tone-danger" },
} as const;

/** Couleur de graphique par statut de réservation — variables CSS du thème.
    Distinct du mapping « tone-* » des badges : un donut a besoin de teintes
    toutes différentes (les badges « Confirmée » et « Terminée » partagent le
    vert, ce qui serait illisible sur un camembert). */
export const RESERVATION_STATUS_CHART_COLORS: Record<keyof typeof RESERVATION_STATUS, string> = {
  pending: "var(--chart-4)",    // ambre — en attente
  confirmed: "var(--chart-2)",  // sarcelle — confirmée
  active: "var(--chart-1)",     // bleu — en cours
  completed: "var(--chart-3)",  // vert — terminée
  cancelled: "var(--chart-6)",  // ardoise — annulée
  no_show: "var(--destructive)", // rouge — no-show
};

/** Répartition des réservations par statut, prête pour le donut du tableau
    de bord : tous les statuts du cycle de vie, dans l'ordre canonique de
    RESERVATION_STATUS, même ceux à 0 — la légende reste ainsi complète et
    stable d'un rendu à l'autre. Accepte une Map (groupBy Prisma) ou un
    objet de comptage simple. Les statuts inconnus sont ignorés. */
export function buildReservationsByStatus(
  counts: ReadonlyMap<string, number> | Readonly<Record<string, number>>
): { status: keyof typeof RESERVATION_STATUS; count: number }[] {
  const get = (s: string) =>
    (counts instanceof Map ? counts.get(s) : counts[s]) ?? 0;
  return (Object.keys(RESERVATION_STATUS) as (keyof typeof RESERVATION_STATUS)[]).map(
    (status) => ({ status, count: get(status) })
  );
}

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
  scheduled: { label: "Planifiée", color: "tone-warning" },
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
  oil_change: { label: "Vidange", icon: "fluid", family: "service" },
  adblue: { label: "AdBlue", icon: "adblue", family: "service" },
  tires: { label: "Pneus", icon: "tyre", family: "mechanical" },
  brakes: { label: "Freinage", icon: "brakes", family: "mechanical" },
  technical_inspection: { label: "Visite technique", icon: "checklist-done", family: "admin" },
  insurance_renewal: { label: "Assurance", icon: "security", family: "admin" },
  vignette: { label: "Vignette", icon: "receipt", family: "admin" },
  repair: { label: "Réparation", icon: "maintenance", family: "mechanical" },
  other: { label: "Autre", icon: "settings", family: "mechanical" },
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
// Couleurs distinctes pilotées par les tokens de graphiques (--chart-*) :
// aucune couleur codée en dur, clair et sombre suivent automatiquement.
// L'ordre est
// fixe et lié au nom de la catégorie : une catégorie garde la même
// couleur d'un écran à l'autre et d'une session à l'autre.
// ============================================================
export const CATEGORY_COLORS: Record<string, string> = {
  citadine: "var(--chart-1)",   // blue
  berline: "var(--chart-2)",    // teal data
  suv: "var(--chart-3)",        // green
  premium: "var(--chart-5)",    // violet
  economique: "var(--chart-6)", // slate
  utilitaire: "var(--chart-4)", // amber
};

// Repli : les 6 couleurs de la palette data, dans un ordre stable.
export const DATA_PALETTE = [
  "var(--chart-1)", // blue
  "var(--chart-2)", // teal
  "var(--chart-3)", // green
  "var(--chart-5)", // violet
  "var(--chart-6)", // slate
  "var(--chart-4)", // amber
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

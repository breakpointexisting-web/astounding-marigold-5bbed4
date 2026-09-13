// Constantes partagées — libellés et couleurs pour les statuts
// Les couleurs utilisent les tokens sémantiques du système visuel
// (encre · ivoire · rouge · laiton) : elles s'adaptent seules au thème clair/sombre.

export const VEHICLE_STATUS = {
  available: { label: "Disponible", color: "bg-success/10 text-success", dot: "bg-success" },
  rented: { label: "Loué", color: "bg-info/10 text-info", dot: "bg-info" },
  maintenance: { label: "En maintenance", color: "bg-warning/10 text-warning", dot: "bg-warning" },
  reserved: { label: "Réservé", color: "bg-brass-soft text-brass", dot: "bg-brass" },
  out_of_service: { label: "Hors service", color: "bg-brand-soft text-brand", dot: "bg-brand" },
} as const;

export const RESERVATION_STATUS = {
  pending: { label: "En attente", color: "bg-warning/10 text-warning" },
  confirmed: { label: "Confirmée", color: "bg-info/10 text-info" },
  active: { label: "En cours", color: "bg-success/10 text-success" },
  completed: { label: "Terminée", color: "bg-secondary text-muted-foreground" },
  cancelled: { label: "Annulée", color: "bg-brand-soft text-brand" },
  no_show: { label: "No-show", color: "bg-warning/15 text-warning" },
} as const;

export const PAYMENT_STATUS = {
  unpaid: { label: "Impayée", color: "bg-brand-soft text-brand" },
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
  rejected: { label: "Rejeté", color: "bg-brand-soft text-brand" },
} as const;

// Image par défaut selon la marque — placeholders assourdis, dans la famille
// chromatique de la marque (pas de rouge/bleu/jaune criards).
export const VEHICLE_BRAND_COLORS: Record<string, string> = {
  Dacia: "#6b6256",
  Renault: "#8a6d3b",
  Hyundai: "#39608a",
  Kia: "#8f1414",
  Peugeot: "#1f6e43",
  Volkswagen: "#39608a",
  Mercedes: "#1a1712",
  BMW: "#2a241c",
};

// Génère une surface de substitution dans la famille « encre · ivoire · laiton » :
// la teinte varie légèrement selon la marque, sans jamais quitter l'harmonie.
const BRAND_PLACEHOLDER_HUES = [24, 30, 36, 42, 48, 200, 205];
export function getBrandGradient(brand: string): string {
  const hash = brand.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const base = BRAND_PLACEHOLDER_HUES[hash % BRAND_PLACEHOLDER_HUES.length];
  return `linear-gradient(135deg, hsl(${base}, 32%, 30%), hsl(${base}, 28%, 16%))`;
}

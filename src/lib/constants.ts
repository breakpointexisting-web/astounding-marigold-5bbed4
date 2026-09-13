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
// noir · graphite · taupe (pas de teintes criardes, jamais de rouge décoratif).
export const VEHICLE_BRAND_COLORS: Record<string, string> = {
  Dacia: "#52525b",
  Renault: "#7a6f5d",
  Hyundai: "#1f5f8f",
  Kia: "#3f3f46",
  Peugeot: "#171717",
  Volkswagen: "#1f5f8f",
  Mercedes: "#0a0a0a",
  BMW: "#252525",
};

// Génère une surface de substitution neutre — la teinte varie légèrement
// selon la marque, en restant dans l'harmonie noir/graphite/taupe (surface
// plate, sans dégradé décoratif).
const BRAND_PLACEHOLDER_HUES = [220, 225, 30, 210, 0, 0];
export function getBrandGradient(brand: string): string {
  const hash = brand.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const base = BRAND_PLACEHOLDER_HUES[hash % BRAND_PLACEHOLDER_HUES.length];
  return `hsl(${base}, 12%, 18%)`;
}

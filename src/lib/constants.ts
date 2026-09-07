// Constantes partagées — libellés et couleurs pour les statuts

export const VEHICLE_STATUS = {
  available: { label: "Disponible", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300", dot: "bg-emerald-500" },
  rented: { label: "Loué", color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300", dot: "bg-blue-500" },
  maintenance: { label: "En maintenance", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300", dot: "bg-amber-500" },
  reserved: { label: "Réservé", color: "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300", dot: "bg-violet-500" },
  out_of_service: { label: "Hors service", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300", dot: "bg-red-500" },
} as const;

export const RESERVATION_STATUS = {
  pending: { label: "En attente", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  confirmed: { label: "Confirmée", color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  active: { label: "En cours", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  completed: { label: "Terminée", color: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300" },
  cancelled: { label: "Annulée", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300" },
  no_show: { label: "No-show", color: "bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300" },
} as const;

export const PAYMENT_STATUS = {
  unpaid: { label: "Impayée", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300" },
  partial: { label: "Partiel", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  paid: { label: "Payée", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
} as const;

export const PAYMENT_METHOD = {
  cash: "Espèces",
  card: "Carte bancaire",
  cheque: "Chèque",
  bank_transfer: "Virement",
} as const;

export const MAINTENANCE_STATUS = {
  scheduled: { label: "Planifiée", color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  in_progress: { label: "En cours", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  completed: { label: "Terminée", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  cancelled: { label: "Annulée", color: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800/50 dark:text-zinc-300" },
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
  pending: { label: "En attente", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  verified: { label: "Vérifié", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  rejected: { label: "Rejeté", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300" },
} as const;

// Image par défaut selon la marque (placeholder coloré)
export const VEHICLE_BRAND_COLORS: Record<string, string> = {
  Dacia: "#6b7280",
  Renault: "#fbbf24",
  Hyundai: "#3b82f6",
  Kia: "#ef4444",
  Peugeot: "#1e40af",
  Volkswagen: "#0ea5e9",
  Mercedes: "#0f172a",
  BMW: "#1e3a8a",
};

// Génère un dégradé de couleur pour une marque
export function getBrandGradient(brand: string): string {
  const hash = brand.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const hue1 = hash % 360;
  const hue2 = (hue1 + 40) % 360;
  return `linear-gradient(135deg, hsl(${hue1}, 60%, 55%), hsl(${hue2}, 65%, 50%))`;
}

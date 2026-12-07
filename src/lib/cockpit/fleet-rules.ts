/* ============================================================
   RÈGLES MÉTIER DE LA FLOTTE — fonctions PURES, testées.
   ------------------------------------------------------------
   Une seule source pour :
   · la cohérence des comptes de statuts (somme = flotte) ;
   · le statut AFFICHÉ d'une réservation (une réservation dont le
     départ est passé sans remise des clés n'est jamais « Départ
     prévu ») ;
   · la normalisation marque / modèle (une seule casse).
   Aucune dépendance à React ni à la base.
   ============================================================ */

import type { FleetSlice } from "./dashboard-types";

/* ------------------------------------------------------------------
   1. COMPTES DE FLOTTE
   ------------------------------------------------------------------ */

/** Somme des compteurs de statuts (Louée + Réservée + Disponible + Maintenance + Hors service). */
/** Ordre et couleur des statuts de flotte — SOURCE UNIQUE lue par la
 * légende et par la barre empilée (variables --ds-fleet-* de tokens.css). */
export const FLEET_STATUS_ORDER: FleetSlice["id"][] = ["rented", "reserved", "available", "maintenance", "out"];
export const FLEET_STATUS_COLOR: Record<FleetSlice["id"], string> = {
  rented: "var(--ds-fleet-rented)",
  reserved: "var(--ds-fleet-reserved)",
  available: "var(--ds-fleet-available)",
  maintenance: "var(--ds-fleet-maintenance)",
  out: "var(--ds-fleet-out)",
};
export const FLEET_STATUS_LABEL: Record<FleetSlice["id"], { fr: string; ar: string }> = {
  rented: { fr: "Louée", ar: "مؤجرة" },
  reserved: { fr: "Réservée", ar: "محجوزة" },
  available: { fr: "Disponible", ar: "متاحة" },
  maintenance: { fr: "Maintenance", ar: "صيانة" },
  out: { fr: "Hors service", ar: "خارج الخدمة" },
};
export function orderedFleet(slices: FleetSlice[]): FleetSlice[] {
  return FLEET_STATUS_ORDER.map(id => slices.find(s => s.id === id) ?? { id, label: FLEET_STATUS_LABEL[id], count: 0, tone: "neutral" as const });
}

export function fleetStatusSum(slices: Pick<FleetSlice, "count">[]): number {
  return slices.reduce((total, slice) => total + (Number.isFinite(slice.count) ? slice.count : 0), 0);
}

/** Vrai si la somme des statuts est exactement la taille de la flotte. */
export function statusesMatchFleet(slices: Pick<FleetSlice, "count">[], fleetSize: number): boolean {
  return fleetStatusSum(slices) === fleetSize;
}

/** Véhicules immobilisés : atelier + hors service (exclus du dénominateur d'occupation). */
export function immobilizedCount(slices: Pick<FleetSlice, "id" | "count">[]): number {
  return slices
    .filter((slice) => slice.id === "maintenance" || slice.id === "out")
    .reduce((total, slice) => total + slice.count, 0);
}

/* ------------------------------------------------------------------
   2. STATUT AFFICHÉ D'UNE RÉSERVATION
   ------------------------------------------------------------------
   Dans ce modèle, la remise des clés fait passer la réservation au
   statut `active` (départ réel). Une réservation `confirmed` ou
   `pending` dont la date de départ est passée n'a donc PAS de remise
   des clés enregistrée.

   Décision métier (option la plus conservatrice) :
   · départ passé, retour prévu pas encore passé → « Départ en retard »
     (le client peut encore se présenter : rien n'est annulé) ;
   · départ ET retour prévus passés             → « Non présenté »
     (constat factuel : la période louée est écoulée sans départ).
   Aucun changement de statut n'est écrit en base : seul l'affichage
   change. L'annulation éventuelle reste une décision humaine.
   ------------------------------------------------------------------ */

export type ReservationDisplayStatus =
  | "rented" // en location (clés remises)
  | "overdue" // retour en retard (clés remises, retour dépassé)
  | "reserved" // réservée (confirmée, départ à venir)
  | "departure_due" // départ prévu aujourd'hui
  | "pending" // en attente de confirmation
  | "departure_late" // départ passé, clés non remises
  | "no_show" // départ et retour passés, clés jamais remises
  | "completed"
  | "cancelled";

/**
 * Statut affiché à partir du statut stocké et des dates civiles (clés
 * « AAAA-MM-JJ » en heure de Casablanca, comparables lexicalement).
 */
export function reservationDisplayStatus(
  reservation: { status: string; startKey: string; endKey: string },
  todayKey: string,
): ReservationDisplayStatus | null {
  const { status, startKey, endKey } = reservation;
  if (status === "cancelled") return "cancelled";
  if (status === "completed") return "completed";
  if (status === "active") return endKey < todayKey ? "overdue" : "rented";
  if (status === "confirmed" || status === "pending") {
    if (startKey < todayKey) return endKey < todayKey ? "no_show" : "departure_late";
    if (startKey === todayKey) return status === "pending" ? "pending" : "departure_due";
    return status === "pending" ? "pending" : "reserved";
  }
  return null;
}

/** Libellés bilingues des statuts affichés (source unique : Gantt, tooltips, panneau). */
export const RESERVATION_STATUS_LABELS: Record<ReservationDisplayStatus, { fr: string; ar: string }> = {
  rented: { fr: "En location", ar: "قيد الكراء" },
  overdue: { fr: "Retour en retard", ar: "إرجاع متأخر" },
  reserved: { fr: "Réservée", ar: "محجوزة" },
  departure_due: { fr: "Départ prévu", ar: "مغادرة مبرمجة" },
  pending: { fr: "En attente", ar: "قيد الانتظار" },
  departure_late: { fr: "Départ en retard", ar: "مغادرة متأخرة" },
  no_show: { fr: "Non présenté", ar: "لم يحضر" },
  completed: { fr: "Terminée", ar: "منتهية" },
  cancelled: { fr: "Annulée", ar: "ملغاة" },
};

/* ------------------------------------------------------------------
   3. NORMALISATION MARQUE / MODÈLE
   ------------------------------------------------------------------
   Une seule casse : « Hyundai Tucson », jamais « HYUNDAI Tucson ».
   Les sigles connus restent en capitales (BMW, MG…) ; un modèle
   alphanumérique court (i10, 208, C3, X5) est conservé tel que saisi
   s'il contient un chiffre.
   ------------------------------------------------------------------ */

const BRAND_CANON: Record<string, string> = {
  bmw: "BMW",
  mg: "MG",
  byd: "BYD",
  ds: "DS",
  kia: "Kia",
  "mercedes-benz": "Mercedes-Benz",
  mercedes: "Mercedes-Benz",
  volkswagen: "Volkswagen",
  vw: "Volkswagen",
  "land rover": "Land Rover",
  "alfa romeo": "Alfa Romeo",
};

function titleWord(word: string): string {
  if (!word) return word;
  // Un mot contenant un chiffre (i10, 208, C3, CX-5) garde sa casse d'origine,
  // sauf s'il est entièrement en minuscules et commence par une lettre isolée.
  if (/\d/.test(word)) return word;
  return word
    .split("-")
    .map((part) => (part ? part.charAt(0).toLocaleUpperCase("fr") + part.slice(1).toLocaleLowerCase("fr") : part))
    .join("-");
}

export function normalizeBrand(brand: string): string {
  const clean = brand.trim().replace(/\s+/g, " ");
  const canon = BRAND_CANON[clean.toLocaleLowerCase("fr")];
  if (canon) return canon;
  return clean.split(" ").map(titleWord).join(" ");
}

export function normalizeModel(model: string): string {
  const clean = model.trim().replace(/\s+/g, " ");
  // Un modèle déjà en casse mixte (« Série 3 », « Classe C », « i10 ») est conservé.
  const isAllCaps = clean === clean.toLocaleUpperCase("fr") && /[A-ZÀ-Ý]{3,}/.test(clean);
  const isAllLower = clean === clean.toLocaleLowerCase("fr") && /[a-zà-ÿ]{3,}/.test(clean);
  if (!isAllCaps && !isAllLower) return clean;
  return clean.split(" ").map(titleWord).join(" ");
}

/** Normalise le couple marque/modèle et renvoie le libellé « Marque Modèle ». */
export function normalizeVehicleName(brand: string, model: string): { brand: string; model: string; label: string } {
  const b = normalizeBrand(brand);
  const m = normalizeModel(model);
  return { brand: b, model: m, label: `${b} ${m}`.trim() };
}

/** Plaque normalisée pour la contrainte d'unicité : sans espaces ni tirets, en capitales. */
export function plateKey(plate: string): string {
  return plate.replace(/[\s\-–]/g, "").toLocaleUpperCase("fr");
}

/** Renvoie les plaques en doublon (après normalisation), dans l'ordre de première apparition. */
export function duplicatePlates(plates: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const plate of plates) {
    const key = plateKey(plate);
    if (seen.has(key)) dup.add(key);
    seen.add(key);
  }
  return [...dup];
}

// =============================================================================
// Sinistres — CRÉATION D'UN DOSSIER (phase 1 : saisie de l'événement).
//
// Module pur, partagé entre :
//   • la route POST /api/sinistres — validation serveur, seule qui compte ;
//   • le formulaire « Nouveau sinistre » — pré-validation avant l'envoi.
//
// Aucune dépendance Prisma ni réseau : le module reçoit le corps JSON brut et
// renvoie soit une erreur localisée, soit des données aseptisées prêtes pour
// `db.sinistre.create`. Les listes d'options (types, responsabilités) sont
// celles de `declaration.ts` : une seule source de vocabulaire FR/AR.
// =============================================================================

import { RESPONSABILITES, TYPES_SINISTRE } from "@/lib/sinistres/declaration";

export const TYPES_CREATION_VALIDES: readonly string[] = TYPES_SINISTRE.map((t) => t.id);
export const RESPONSABILITES_CREATION_VALIDES: readonly string[] = RESPONSABILITES.map((r) => r.id);

/** Valeurs par défaut d'un dossier qui vient d'être ouvert. */
export const STATUT_INITIAL = "brouillon";
export const RESPONSABILITE_INITIALE = "a_determiner";

/** Plafond raisonnable des montants saisis à la main (MAD). */
export const MONTANT_MAX = 99_999_999;

/** Tolérance anti-horloge : une date « dans le futur » de quelques minutes
 *  ne doit pas bloquer une saisie faite sur place, au moment des faits. */
const TOLERANCE_FUTUR_MS = 10 * 60 * 1000;

export interface CreationSinistreNormalisee {
  vehicleId: string;
  dateHeure: Date;
  type: string;
  ville: string;
  adresse: string | null;
  responsabilite: string;
  conducteurNom: string | null;
  conducteurCin: string | null;
  blesses: boolean;
  pvPolice: boolean;
  pvNumero: string | null;
  pvAutorite: string | null;
  constatAmiable: boolean;
  description: string | null;
  assureurId: string | null;
  numeroPolice: string | null;
  numeroDossierAssureur: string | null;
  franchise: number;
  montantEstime: number;
  montantChargeClient: number;
  reservationId: string | null;
  clientId: string | null;
}

export type ResultatCreation =
  | { ok: true; donnees: CreationSinistreNormalisee }
  | { ok: false; erreur: string };

// ---------------------------------------------------------------------------
// Aseptisation des valeurs brutes
// ---------------------------------------------------------------------------

function texte(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim().slice(0, max);
  return t.length > 0 ? t : null;
}

function booleen(value: unknown): boolean {
  return value === true;
}

/** Montant en dirhams : nombre fini, positif ou nul, plafonné. Null si absent. */
function montant(value: unknown): number | null | "invalide" {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > MONTANT_MAX) return "invalide";
  return Math.round(n * 100) / 100;
}

/**
 * Valide et normalise le corps de POST /api/sinistres.
 *
 * Trois champs seulement sont exigés — véhicule, date/heure, ville — plus le
 * type : tout le reste se complétera depuis le dossier (assistant de
 * déclaration, constat, pièces). `maintenant` est injectable pour les tests.
 */
export function normaliserCreationSinistre(
  body: unknown,
  maintenant: Date = new Date()
): ResultatCreation {
  if (!body || typeof body !== "object") {
    return { ok: false, erreur: "Corps de requête invalide." };
  }
  const b = body as Record<string, unknown>;

  // --- Identité de l'événement (obligatoire) -------------------------------
  const vehicleId = texte(b.vehicleId, 64);
  if (!vehicleId) return { ok: false, erreur: "Le véhicule est obligatoire." };

  const dateBrute = texte(b.dateHeure, 40);
  if (!dateBrute) return { ok: false, erreur: "La date et l'heure du sinistre sont obligatoires." };
  const dateHeure = new Date(dateBrute);
  if (Number.isNaN(dateHeure.getTime())) {
    return { ok: false, erreur: "La date du sinistre est invalide." };
  }
  if (dateHeure.getTime() > maintenant.getTime() + TOLERANCE_FUTUR_MS) {
    return { ok: false, erreur: "La date du sinistre ne peut pas être dans le futur." };
  }

  const type = texte(b.type, 40);
  if (!type || !TYPES_CREATION_VALIDES.includes(type)) {
    return { ok: false, erreur: "Le type de sinistre est obligatoire." };
  }

  const ville = texte(b.ville, 120);
  if (!ville) return { ok: false, erreur: "La ville du sinistre est obligatoire." };

  // --- Responsabilité : valeur inconnue → « à déterminer », jamais d'erreur.
  // Ouvrir le dossier ne doit pas exiger un jugement que l'expert rendra.
  const responsabiliteBrute = texte(b.responsabilite, 40);
  const responsabilite =
    responsabiliteBrute && RESPONSABILITES_CREATION_VALIDES.includes(responsabiliteBrute)
      ? responsabiliteBrute
      : RESPONSABILITE_INITIALE;

  // --- Montants --------------------------------------------------------------
  const montantEstime = montant(b.montantEstime);
  if (montantEstime === "invalide") return { ok: false, erreur: "Le montant estimé est invalide." };
  const franchise = montant(b.franchise);
  if (franchise === "invalide") return { ok: false, erreur: "La franchise est invalide." };
  const montantChargeClient = montant(b.montantChargeClient);
  if (montantChargeClient === "invalide") {
    return { ok: false, erreur: "La charge client est invalide." };
  }

  // --- Autorités : sans PV, pas de numéro ni d'autorité en base --------------
  const pvPolice = booleen(b.pvPolice);

  return {
    ok: true,
    donnees: {
      vehicleId,
      dateHeure,
      type,
      ville,
      adresse: texte(b.adresse, 300),
      responsabilite,
      conducteurNom: texte(b.conducteurNom, 120),
      conducteurCin: texte(b.conducteurCin, 40),
      blesses: booleen(b.blesses),
      pvPolice,
      pvNumero: pvPolice ? texte(b.pvNumero, 80) : null,
      pvAutorite: pvPolice ? texte(b.pvAutorite, 120) : null,
      constatAmiable: booleen(b.constatAmiable),
      description: texte(b.description, 4000),
      assureurId: texte(b.assureurId, 64),
      numeroPolice: texte(b.numeroPolice, 80),
      numeroDossierAssureur: texte(b.numeroDossierAssureur, 80),
      franchise: franchise ?? 0,
      montantEstime: montantEstime ?? 0,
      montantChargeClient: montantChargeClient ?? 0,
      reservationId: texte(b.reservationId, 64),
      clientId: texte(b.clientId, 64),
    },
  };
}

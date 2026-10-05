// =============================================================================
// Sinistres — phase 2 : PASSERELLE BASE DE DONNÉES → DÉCLARATION.
//
// `declaration.ts` et `pdf.ts` sont volontairement purs : ils ne connaissent
// ni Prisma ni Supabase. Ce module fait la traduction dans un seul sens —
// enregistrement Prisma + paramètres d'agence → `DonneesDeclaration` — afin
// que la route PDF et la route de déclaration partagent exactement la même
// vue des données.
// =============================================================================

import type { AgencySettings } from "@/lib/agency";
import {
  normaliserCirconstances,
  normaliserPieces,
  type DeclarationTiers,
  type DonneesDeclaration,
} from "@/lib/sinistres/declaration";

/** Sélection Prisma minimale attendue par `construireDonneesDeclaration`. */
export const SELECTION_DECLARATION = {
  vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true } },
  reservation: { select: { id: true, reference: true } },
  assureur: { select: { id: true, nom: true, nomAr: true } },
  policeAssurance: { select: { id: true, numeroPolice: true } },
  parties: { orderBy: { createdAt: "asc" } },
} as const;

function nombre(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function chaine(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * Convertit un sinistre chargé avec `SELECTION_DECLARATION`.
 * `lang` ne sert qu'à choisir le nom de l'assureur (FR ou AR) : tout le reste
 * est identique dans les deux langues.
 */
export function construireDonneesDeclaration(
  record: any,
  agence: AgencySettings,
  lang: "fr" | "ar" = "fr"
): DonneesDeclaration {
  const assureurNom =
    lang === "ar" ? record.assureur?.nomAr || record.assureur?.nom : record.assureur?.nom;

  const tiers: DeclarationTiers[] = (record.parties ?? []).map((p: any) => ({
    typePartie: (["tiers", "temoin", "blesse"].includes(p.typePartie)
      ? p.typePartie
      : "tiers") as DeclarationTiers["typePartie"],
    nom: chaine(p.nom),
    cin: chaine(p.cin),
    telephone: chaine(p.telephone),
    adresse: chaine(p.adresse),
    vehicleImmatriculation: chaine(p.vehicleImmatriculation),
    assureur: chaine(p.assureur),
    numeroPolice: chaine(p.numeroPolice),
    observations: chaine(p.observations),
  }));

  return {
    reference: record.reference,
    dateHeure: record.dateHeure,
    ville: record.ville,
    adresse: record.adresse,
    type: record.type,
    responsabilite: record.responsabilite,
    blesses: Boolean(record.blesses),
    constatAmiable: Boolean(record.constatAmiable),
    pvPolice: Boolean(record.pvPolice),
    pvNumero: record.pvNumero,
    pvAutorite: record.pvAutorite,
    vehicule: {
      marque: chaine(record.vehicle?.brand),
      modele: chaine(record.vehicle?.model),
      plaque: chaine(record.vehicle?.plate),
      annee: nombre(record.vehicle?.year),
    },
    conducteurNom: record.conducteurNom,
    conducteurCin: record.conducteurCin,
    reservationReference: record.reservation?.reference ?? null,
    assureurNom: assureurNom ?? null,
    numeroPolice: record.numeroPolice ?? record.policeAssurance?.numeroPolice ?? null,
    numeroDossierAssureur: record.numeroDossierAssureur,
    montantEstime: nombre(record.montantEstime),
    franchise: nombre(record.franchise),
    // Le récit libre saisi à l'étape 1 prend le pas sur la description
    // héritée de la phase 1, mais celle-ci sert de repli.
    circonstances: (() => {
      const c = normaliserCirconstances(record.declarationCirconstances);
      if (!c.recit && record.description) c.recit = String(record.description);
      return c;
    })(),
    tiers,
    pieces: normaliserPieces(record.declarationPieces),
    agence: {
      nom: agence.name,
      ville: agence.city,
      adresse: agence.address,
      telephone: agence.phone,
      email: agence.email,
      ice: agence.ice,
    },
  };
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/api-auth";
import { deleteDraft } from "@/lib/record-deletion";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  const record = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    include: {
      vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true } },
      reservation: { select: { id: true, reference: true } },
      // cin / licenseNumber : pré-remplissage du conducteur « véhicule A »
      // du constat amiable (phase 3).
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          cin: true,
          licenseNumber: true,
        },
      },
      assureur: true,
      policeAssurance: true,
      parties: { orderBy: { createdAt: "asc" } },
      documents: { select: { id: true, typeDocument: true, nomFichier: true, mimeType: true, createdAt: true } },
      historique: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!record) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  // Le constat amiable numérique (croquis + signatures en base64, ~150 Ko)
  // est volontairement RETIRÉ de cette réponse : il n'est utile qu'au
  // formulaire dédié, qui le charge via GET /api/sinistres/[id]/constat.
  // L'indicateur `constatSigneLe` suffit à l'affichage du dossier.
  const { constatAmiableData: _constat, ...sansConstat } = record as Record<string, unknown>;

  // Phase 4.1 — une alerte informative, jamais d'annulation automatique :
  // l'agent garde la main pour proposer un autre véhicule au client.
  let reservationsImpactees: Array<Record<string, unknown>> = [];
  if (record.immobilisationDebut && !record.immobilisationFinReelle) {
    reservationsImpactees = await db.reservation.findMany({
      where: {
        vehicleId: record.vehicleId,
        status: { in: ["pending", "confirmed", "active"] },
        endDate: { gte: record.immobilisationDebut },
        ...(record.immobilisationFinPrevue
          ? { startDate: { lte: record.immobilisationFinPrevue } }
          : {}),
      },
      select: {
        id: true, reference: true, startDate: true, endDate: true, status: true,
        client: { select: { firstName: true, lastName: true, companyName: true } },
      },
      orderBy: { startDate: "asc" },
    }) as unknown as Array<Record<string, unknown>>;
  }
  return NextResponse.json({ ...sansConstat, reservationsImpactees });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const scope = { id, agencyId: guard.user.agency };
  return deleteDraft("sinistre", id,
    () => db.sinistre.deleteMany({ where: {
      ...scope, deletedAt: null, statut: "brouillon", dateDeclaration: null, numeroDossierAssureur: null, constatSigneLe: null,
      immobilisationDebut: null, montantIndemnise: 0, montantChargeClient: 0, documents: { none: {} },
    } }),
    () => db.sinistre.findFirst({ where: scope, select: { id: true } }),
  );
}

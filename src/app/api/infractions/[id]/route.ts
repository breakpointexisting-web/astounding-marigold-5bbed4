import { clientTasrihSelect } from "@/lib/tasrih/client-profile";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireAdmin, requireUser } from "@/lib/api-auth";
import { deleteDraft } from "@/lib/record-deletion";
import { canInfraction, isInfractionType } from "@/lib/infractions";

const INFRACTION_INCLUDE = {
  vehicle: {
    select: {
      id: true,
      brand: true,
      model: true,
      plate: true,
      plateNumber: true,
      plateLetterAr: true,
      plateWilaya: true,
      year: true,
      color: true,
      vin: true,
      imageUrl: true,
      mileage: true,
      category: { select: { id: true, name: true } },
    },
  },
  driverClient: {
    select: {
      id: true,
      type: true,
      firstName: true,
      lastName: true,
      companyName: true,
      cin: true,
      passportNumber: true,
      ...clientTasrihSelect,
      phone: true,
      email: true,
      address: true,
      city: true,
      licenseNumber: true,
      licenseIssueDate: true,
      licenseExpiryDate: true,
      licenseCountry: true,
    },
  },
  reservation: {
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      actualStartDate: true,
      actualEndDate: true,
      status: true,
      totalTTC: true,
      clientSignature: true,
      client: {
        select: { id: true, type: true, firstName: true, lastName: true, companyName: true, phone: true },
      },
    },
  },
  tasrihDeclaration: true,
  // Phase 3 — plus AUCUNE lecture de InfractionDocument ici : les pièces
  // vivent dans TasrihDocument (bucket privé) et sont listées par
  // /api/tasrih/documents (métadonnées seules, consultation par URL signée).
};

// GET /api/infractions/[id] — Détail complet (toutes sections).
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const infraction = await db.infraction.findUnique({
    where: { id },
    include: INFRACTION_INCLUDE,
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  // Historique : journal d'audit existant filtré sur ce dossier.
  const history = await db.auditLog.findMany({
    where: { entity: "infraction", entityId: id },
    orderBy: { createdAt: "desc" },
  });

  const { clientSignature, ...reservation } = infraction.reservation || {};
  return NextResponse.json({
    infraction: { ...infraction, reservation: infraction.reservation ? reservation : null, hasSignedContract: Boolean(clientSignature) },
    history,
  }, { headers: { "Cache-Control": "no-store" } });
}

// PATCH /api/infractions/[id] — Édition des informations générales.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "edit")) {
    return NextResponse.json({ error: "Vous n'êtes pas autorisé à modifier cette infraction." }, { status: 403 });
  }

  const { id } = await params;
  const infraction = await db.infraction.findUnique({
    where: { id },
    include: { vehicle: { select: { id: true, brand: true, model: true, plate: true } } },
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const data: any = {};
  const changed: string[] = [];

  if (body.type !== undefined) {
    if (!isInfractionType(body.type)) {
      return NextResponse.json({ error: "Type d'infraction invalide." }, { status: 400 });
    }
    data.type = body.type;
    changed.push("type");
  }
  if (body.description !== undefined) {
    data.description = body.description || null;
    changed.push("description");
  }
  if (body.offenseLocation !== undefined) {
    data.offenseLocation = body.offenseLocation || null;
    changed.push("offenseLocation");
  }
  if (body.offenseDate !== undefined) {
    const d = new Date(body.offenseDate);
    if (Number.isNaN(d.getTime())) return NextResponse.json({ error: "Date invalide." }, { status: 400 });
    data.offenseDate = d;
    changed.push("offenseDate");
  }
  if (body.amount !== undefined) {
    const n = Number(body.amount);
    if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: "Montant invalide." }, { status: 400 });
    data.amount = n;
    changed.push("amount");
  }
  if (body.dueDate !== undefined) {
    data.dueDate = body.dueDate ? new Date(body.dueDate) : null;
    changed.push("dueDate");
  }
  if (body.notes !== undefined) {
    data.notes = body.notes || null;
    changed.push("notes");
  }
  if (body.driverClientId !== undefined) {
    if (body.driverClientId) {
      const driver = await db.client.findUnique({ where: { id: body.driverClientId }, select: { id: true } });
      if (!driver) return NextResponse.json({ error: "Conducteur introuvable." }, { status: 404 });
      data.driverClientId = body.driverClientId;
    } else {
      data.driverClientId = null;
    }
    changed.push("conducteur");
  }
  if (body.vehicleId !== undefined && body.vehicleId !== infraction.vehicleId) {
    const vehicle = await db.vehicle.findUnique({ where: { id: body.vehicleId }, select: { id: true } });
    if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    data.vehicleId = body.vehicleId;
    // Le contrat rattaché devient suspect si le véhicule change.
    data.reservationId = null;
    changed.push("véhicule (contrat détaché)");
  }
  if (body.reservationId !== undefined) {
    if (body.reservationId) {
      const res = await db.reservation.findFirst({
        where: { id: body.reservationId, vehicleId: data.vehicleId || infraction.vehicleId },
        select: { id: true },
      });
      if (!res) return NextResponse.json({ error: "Contrat introuvable pour ce véhicule." }, { status: 400 });
      data.reservationId = body.reservationId;
    } else {
      data.reservationId = null;
    }
    changed.push("contrat");
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Aucun champ à modifier." }, { status: 400 });
  }

  const updated = await db.infraction.update({
    where: { id },
    data,
    include: { vehicle: { select: { id: true, brand: true, model: true, plate: true } } },
  });

  await logAction({
    action: "update",
    entity: "infraction",
    entityId: id,
    entityLabel: updated.reference,
    details: `Modification (${changed.join(", ")})`,
  });

  return NextResponse.json({ infraction: updated });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const scope = { id };
  return deleteDraft("infraction", id,
    () => db.infraction.deleteMany({ where: {
      ...scope, deletedAt: null, status: "NEW", amountPaid: 0, paidAt: null, paymentReference: null,
      tasrihDeclaration: { is: null }, documents: { none: {} }, tasrihDocuments: { none: {} },
    } }),
    () => db.infraction.findFirst({ where: scope, select: { id: true } }),
  );
}

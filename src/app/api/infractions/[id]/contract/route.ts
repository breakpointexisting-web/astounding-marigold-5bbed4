import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canInfraction } from "@/lib/infractions";

// POST /api/infractions/[id]/contract — Choix / détachement du contrat.
// { reservationId: "…" } pour rattacher le contrat choisi, { reservationId: null }
// pour détacher. Répond au cas « Correspondance à confirmer » (plusieurs
// contrats recouvrent la date d'infraction → jamais d'auto-attribution).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "confirmContract")) {
    return NextResponse.json({ error: "Vous n'êtes pas autorisé à rattachier le contrat." }, { status: 403 });
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const infraction = await db.infraction.findUnique({
    where: { id },
    select: { id: true, reference: true, vehicleId: true, reservationId: true },
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  const reservationId = body?.reservationId ?? null;

  if (reservationId !== null) {
    const reservation = await db.reservation.findFirst({
      where: { id: reservationId, vehicleId: infraction.vehicleId },
      select: { id: true, reference: true },
    });
    if (!reservation) {
      return NextResponse.json(
        { error: "Contrat introuvable (ou appartenant à un autre véhicule)." },
        { status: 400 }
      );
    }
    await db.infraction.update({ where: { id }, data: { reservationId } });
    await logAction({
      action: "update",
      entity: "infraction",
      entityId: id,
      entityLabel: infraction.reference,
      details: `Contrat confirmé : ${reservation.reference}`,
    });
    return NextResponse.json({ reservationId: reservation.id, reference: reservation.reference });
  }

  await db.infraction.update({ where: { id }, data: { reservationId: null } });
  await logAction({
    action: "update",
    entity: "infraction",
    entityId: id,
    entityLabel: infraction.reference,
    details: "Contrat détaché",
  });
  return NextResponse.json({ reservationId: null });
}

// GET /api/infractions/[id]/contract — Candidats (contrats du véhicule).
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const { id } = await params;
  const infraction = await db.infraction.findUnique({
    where: { id },
    include: {
      vehicle: { select: { id: true, brand: true, model: true, plate: true } },
    },
  });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  const reservations = await db.reservation.findMany({
    where: { vehicleId: infraction.vehicleId },
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      client: {
        select: { id: true, type: true, firstName: true, lastName: true, companyName: true },
      },
    },
    orderBy: { startDate: "desc" },
  });

  const offense = new Date(infraction.offenseDate);
  const candidates = reservations
    .filter((r) => offense >= new Date(r.startDate) && offense <= new Date(r.endDate))
    .map((r) => ({ ...r, matches: true }));

  return NextResponse.json({
    vehicle: infraction.vehicle,
    currentReservationId: infraction.reservationId,
    candidates,
    all: reservations.map((r) => ({ ...r, matches: false })),
  });
}

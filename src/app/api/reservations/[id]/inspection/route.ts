import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/reservations/[id]/inspection?type=checkout|checkin
// ou sans type → toutes les inspections de la réservation
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  const where: any = { reservationId: id };
  if (type) where.type = type;

  const inspections = await db.inspection.findMany({
    where,
    orderBy: { inspectedAt: "desc" },
  });

  return NextResponse.json(inspections);
}

// POST /api/reservations/[id]/inspection — Créer un état des lieux
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  // Vérifier qu'il n'existe pas déjà une inspection de ce type
  const existing = await db.inspection.findFirst({
    where: { reservationId: id, type: body.type },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Un état des lieux de ${body.type === "checkout" ? "départ" : "retour"} existe déjà` },
      { status: 409 }
    );
  }

  // Récupérer la réservation pour synchroniser les champs
  const reservation = await db.reservation.findUnique({ where: { id } });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  const inspection = await db.inspection.create({
    data: {
      reservationId: id,
      type: body.type,
      mileage: parseInt(body.mileage) || 0,
      fuelLevel: parseInt(body.fuelLevel) ?? 8,
      checklist: JSON.stringify(body.checklist || {}),
      damages: body.damages ? JSON.stringify(body.damages) : null,
      notes: body.notes || null,
      signature: body.signature || null,
      inspectedBy: body.inspectedBy || "Agent AHMED-RED-CARS",
    },
  });

  // Synchroniser la réservation (kilométrage + notes)
  const updateData: any = {};
  if (body.type === "checkout") {
    updateData.startMileage = parseInt(body.mileage) || 0;
    if (body.notes) updateData.checkoutNotes = body.notes;
    updateData.actualStartDate = new Date();
    // Si statut confirmed → passer à active
    if (reservation.status === "confirmed") {
      updateData.status = "active";
      // Synchroniser véhicule → rented
      await db.vehicle.update({
        where: { id: reservation.vehicleId },
        data: { status: "rented", mileage: parseInt(body.mileage) || 0 },
      });
    }
  } else {
    // checkin
    updateData.endMileage = parseInt(body.mileage) || 0;
    if (body.notes) updateData.checkinNotes = body.notes;
    updateData.actualEndDate = new Date();
    if (reservation.status === "active") {
      updateData.status = "completed";
      // Véhicule → available
      await db.vehicle.update({
        where: { id: reservation.vehicleId },
        data: { status: "available", mileage: parseInt(body.mileage) || 0 },
      });
    }
  }
  await db.reservation.update({ where: { id }, data: updateData });

  return NextResponse.json(inspection, { status: 201 });
}

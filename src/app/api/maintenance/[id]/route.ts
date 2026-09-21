import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/maintenance/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    include: { vehicle: { include: { category: true } } },
  });
  if (!record) {
    return NextResponse.json({ error: "Enregistrement introuvable" }, { status: 404 });
  }
  return NextResponse.json(record);
}

// PUT /api/maintenance/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const existing = await db.maintenanceRecord.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  }

  const updateData: any = {};
  if (body.type) updateData.type = body.type;
  if (body.title) updateData.title = body.title;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.scheduledDate) updateData.scheduledDate = new Date(body.scheduledDate);
  if (body.completedDate !== undefined) {
    updateData.completedDate = body.completedDate ? new Date(body.completedDate) : null;
  }
  if (body.status) updateData.status = body.status;
  if (body.costHT !== undefined) updateData.costHT = body.costHT ? parseInt(body.costHT) : null;
  if (body.providerName !== undefined) updateData.providerName = body.providerName;
  if (body.mileageAtService !== undefined) updateData.mileageAtService = body.mileageAtService ? parseInt(body.mileageAtService) : null;

  const record = await db.maintenanceRecord.update({
    where: { id },
    data: updateData,
    include: { vehicle: { include: { category: true } } },
  });

  // Gestion statut véhicule : si maintenance en cours → statut maintenance
  // Si terminée et plus aucune maintenance en cours → available
  if (body.status === "in_progress") {
    await db.vehicle.update({
      where: { id: existing.vehicleId },
      data: { status: "maintenance" },
    });
  } else if (body.status === "completed") {
    const otherInProgress = await db.maintenanceRecord.findFirst({
      where: {
        vehicleId: existing.vehicleId,
        status: "in_progress",
        id: { not: id },
      },
    });
    if (!otherInProgress) {
      const activeReservation = await db.reservation.findFirst({
        where: { vehicleId: existing.vehicleId, status: "active" },
      });
      if (!activeReservation) {
        await db.vehicle.update({
          where: { id: existing.vehicleId },
          data: { status: "available" },
        });
      }
    }

    // Si maintenance de type AdBlue terminée, mettre à jour les compteurs du véhicule
    if (existing.type === "adblue") {
      const mileageAtService = body.mileageAtService ? parseInt(body.mileageAtService) : existing.mileageAtService;
      if (mileageAtService) {
        // Récupérer le véhicule pour son intervalle personnalisé
        const vehicle = await db.vehicle.findUnique({ where: { id: existing.vehicleId } });
        const interval = vehicle?.adBlueIntervalKm || 10000;
        // Prochain remplissage = mileage actuel + intervalle
        const nextAdBlue = mileageAtService + interval;
        await db.vehicle.update({
          where: { id: existing.vehicleId },
          data: {
            lastAdBlueFillMileage: mileageAtService,
            nextAdBlueMileage: nextAdBlue,
            ...(mileageAtService > 0 && { mileage: mileageAtService }),
          },
        });
      }
    }
  }

  return NextResponse.json(record);
}

// DELETE /api/maintenance/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await db.maintenanceRecord.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

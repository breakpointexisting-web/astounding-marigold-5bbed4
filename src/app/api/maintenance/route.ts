import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/maintenance
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const vehicleId = searchParams.get("vehicleId");

  // === Auto-vérification AdBlue basée sur kilométrage ===
  // select minimal : seuls les champs du calcul sont nécessaires.
  const now = new Date();
  const adBlueVehicles = await db.vehicle.findMany({
    where: { hasAdBlue: true },
    select: { id: true, mileage: true, adBlueIntervalKm: true, lastAdBlueFillMileage: true },
  });
  for (const v of adBlueVehicles) {
    const interval = v.adBlueIntervalKm || 10000;
    const lastFill = v.lastAdBlueFillMileage || 0;
    const kmSinceLastFill = v.mileage - lastFill;

    if (kmSinceLastFill >= interval || kmSinceLastFill >= interval - 500) {
      const existing = await db.maintenanceRecord.findFirst({
        where: { vehicleId: v.id, type: "adblue", status: { in: ["scheduled", "in_progress"] } },
      });
      if (!existing) {
        const isOverdue = kmSinceLastFill >= interval;
        await db.maintenanceRecord.create({
          data: {
            vehicleId: v.id,
            type: "adblue",
            title: isOverdue ? "Remplissage AdBlue requis" : "Remplissage AdBlue à planifier",
            description: isOverdue
              ? `${kmSinceLastFill} km parcourus depuis le dernier remplissage (seuil: ${interval} km). Réservoir AdBlue à remplir dès que possible. Kilométrage actuel: ${v.mileage} km.`
              : `${kmSinceLastFill} km parcourus. Plus que ${interval - kmSinceLastFill} km avant le seuil de ${interval} km. Kilométrage actuel: ${v.mileage} km.`,
            scheduledDate: now,
            status: "scheduled",
            providerName: "Garage Atlas Auto",
            mileageAtService: v.mileage,
          },
        });
      }
    }
  }

  const where: any = {};
  if (status && status !== "all") where.status = status;
  if (vehicleId) where.vehicleId = vehicleId;

  // L'UI (maintenance-view) n'utilise que ces champs du véhicule → select
  // au lieu de l'include complet (imageUrl de toute façon omis globalement).
  const records = await db.maintenanceRecord.findMany({
    where,
    include: {
      vehicle: {
        select: {
          id: true,
          brand: true,
          model: true,
          plate: true,
          year: true,
          category: { select: { name: true } },
        },
      },
    },
    orderBy: { scheduledDate: "asc" },
  });

  return NextResponse.json(records);
}

// POST /api/maintenance
export async function POST(req: NextRequest) {
  const body = await req.json();
  const record = await db.maintenanceRecord.create({
    data: {
      vehicleId: body.vehicleId,
      type: body.type,
      title: body.title,
      description: body.description || null,
      scheduledDate: new Date(body.scheduledDate),
      completedDate: body.completedDate ? new Date(body.completedDate) : null,
      status: body.status || "scheduled",
      costHT: body.costHT ? parseInt(body.costHT) : null,
      providerName: body.providerName || null,
      mileageAtService: body.mileageAtService ? parseInt(body.mileageAtService) : null,
    },
    include: { vehicle: { include: { category: true } } },
  });

  // Si maintenance en cours, passer le véhicule en statut maintenance
  if (record.status === "in_progress") {
    await db.vehicle.update({
      where: { id: body.vehicleId },
      data: { status: "maintenance" },
    });
  }

  return NextResponse.json(record, { status: 201 });
}

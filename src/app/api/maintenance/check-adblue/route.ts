import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/maintenance/check-adblue
// Vérifie tous les véhicules diesel avec AdBlue et génère des maintenances
// basées sur le KILOMÉTRAGE PARCOURU (pas la date)
// Un véhicule déclenche une maintenance si :
//   (mileage - lastAdBlueFillMileage) >= adBlueIntervalKm (ou 10000 par défaut)
export async function POST(req: NextRequest) {
  const vehicles = await db.vehicle.findMany({
    where: { hasAdBlue: true },
  });

  const created: any[] = [];
  const now = new Date();

  for (const v of vehicles) {
    // Intervalle personnalisé ou défaut 10000 km
    const interval = v.adBlueIntervalKm || 10000;
    const lastFill = v.lastAdBlueFillMileage || 0;
    const kmSinceLastFill = v.mileage - lastFill;

    // Cas 1 : kilométrage dépassé → maintenance URGENTE
    if (kmSinceLastFill >= interval) {
      const existing = await db.maintenanceRecord.findFirst({
        where: {
          vehicleId: v.id,
          type: "adblue",
          status: { in: ["scheduled", "in_progress"] },
        },
      });

      if (!existing) {
        const record = await db.maintenanceRecord.create({
          data: {
            vehicleId: v.id,
            type: "adblue",
            title: "Remplissage AdBlue requis",
            description: `${kmSinceLastFill} km parcourus depuis le dernier remplissage (seuil: ${interval} km). Réservoir AdBlue à remplir dès que possible. Kilométrage actuel: ${v.mileage} km.`,
            scheduledDate: now,
            status: "scheduled",
            providerName: "Garage Atlas Auto",
            mileageAtService: v.mileage,
          },
          include: { vehicle: { include: { category: true } } },
        });
        created.push(record);
      }
    }
    // Cas 2 : approche du seuil (à 500 km près) → maintenance planifiée
    else if (kmSinceLastFill >= interval - 500) {
      const existing = await db.maintenanceRecord.findFirst({
        where: {
          vehicleId: v.id,
          type: "adblue",
          status: { in: ["scheduled", "in_progress"] },
        },
      });

      if (!existing) {
        const remaining = interval - kmSinceLastFill;
        const record = await db.maintenanceRecord.create({
          data: {
            vehicleId: v.id,
            type: "adblue",
            title: "Remplissage AdBlue à planifier",
            description: `${kmSinceLastFill} km parcourus depuis le dernier remplissage. Plus que ${remaining} km avant le seuil de ${interval} km. Kilométrage actuel: ${v.mileage} km.`,
            scheduledDate: now,
            status: "scheduled",
            providerName: "Garage Atlas Auto",
            mileageAtService: v.mileage,
          },
          include: { vehicle: { include: { category: true } } },
        });
        created.push(record);
      }
    }
  }

  return NextResponse.json({
    checked: vehicles.length,
    created: created.length,
    records: created,
  });
}

// GET /api/maintenance/check-adblue — Statut AdBlue par véhicule (basé km)
export async function GET(req: NextRequest) {
  const vehicles = await db.vehicle.findMany({
    where: { hasAdBlue: true },
    include: {
      maintenanceRecords: {
        where: { type: "adblue" },
        orderBy: { scheduledDate: "desc" },
        take: 1,
      },
    },
  });

  const result = vehicles.map(v => {
    const interval = v.adBlueIntervalKm || 10000;
    const lastFill = v.lastAdBlueFillMileage || 0;
    const kmSinceLastFill = v.mileage - lastFill;
    const kmUntilNext = interval - kmSinceLastFill;

    let status: "ok" | "soon" | "overdue" = "ok";
    if (kmUntilNext <= 0) status = "overdue";
    else if (kmUntilNext <= 500) status = "soon";

    return {
      id: v.id,
      brand: v.brand,
      model: v.model,
      plate: v.plate,
      mileage: v.mileage,
      lastAdBlueFillMileage: v.lastAdBlueFillMileage,
      nextAdBlueMileage: v.nextAdBlueMileage,
      adBlueIntervalKm: interval,
      kmSinceLastFill,
      kmUntilNext,
      status,
      lastMaintenance: v.maintenanceRecords[0] || null,
    };
  });

  return NextResponse.json(result);
}

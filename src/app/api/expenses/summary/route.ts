import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/expenses/summary — Dépenses globales + par véhicule + par type
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const vehicleId = searchParams.get("vehicleId");

  // Dépenses par véhicule
  const byVehicle = await db.vehicleExpense.groupBy({
    by: ["vehicleId"],
    where: vehicleId ? { vehicleId } : {},
    _sum: { amountHT: true, amountTTC: true },
    _count: true,
    orderBy: { _sum: { amountTTC: "desc" } },
  });

  // Enrichir avec les infos véhicule (pas d'imageUrl : omis globalement,
  // cf. lib/db.ts — l'UI n'affiche que marque/modèle/plaque ici)
  const vehicleIds = byVehicle.map((v) => v.vehicleId);
  const vehicles = await db.vehicle.findMany({
    where: { id: { in: vehicleIds } },
    select: { id: true, brand: true, model: true, plate: true },
  });
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

  const byVehicleDetailed = byVehicle.map((v) => ({
    vehicle: vehicleMap.get(v.vehicleId) || null,
    totalHT: v._sum.amountHT || 0,
    totalTTC: v._sum.amountTTC || 0,
    count: v._count,
  }));

  // Dépenses par type
  const byType = await db.vehicleExpense.groupBy({
    by: ["type"],
    where: vehicleId ? { vehicleId } : {},
    _sum: { amountHT: true, amountTTC: true },
    _count: true,
    orderBy: { _sum: { amountTTC: "desc" } },
  });

  const TYPE_LABELS: Record<string, string> = {
    fuel: "Carburant",
    insurance: "Assurance",
    maintenance: "Maintenance",
    repair: "Réparation",
    registration: "Immatriculation",
    parking: "Parking",
    toll: "Péage",
    other: "Autre",
  };

  const byTypeDetailed = byType.map((t) => ({
    type: t.type,
    label: TYPE_LABELS[t.type] || t.type,
    totalHT: t._sum.amountHT || 0,
    totalTTC: t._sum.amountTTC || 0,
    count: t._count,
  }));

  // Totaux globaux
  const grandTotal = byVehicleDetailed.reduce((s, v) => s + v.totalTTC, 0);
  const grandTotalHT = byVehicleDetailed.reduce((s, v) => s + v.totalHT, 0);

  return NextResponse.json({
    grandTotalHT,
    grandTotalTTC: grandTotal,
    totalCount: byVehicleDetailed.reduce((s, v) => s + v.count, 0),
    vehicleCount: byVehicleDetailed.length,
    byVehicle: byVehicleDetailed,
    byType: byTypeDetailed,
  });
}

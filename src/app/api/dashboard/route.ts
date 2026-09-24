import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/dashboard — KPIs principaux
export async function GET(req: NextRequest) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  // === Auto-vérification AdBlue basée sur kilométrage ===
  // Génère automatiquement les maintenances AdBlue pour les véhicules qui ont dépassé leur intervalle
  // select minimal : seuls les champs du calcul sont nécessaires (et imageUrl
  // est de toute façon omis globalement — cf. lib/db.ts).
  const adBlueVehicles = await db.vehicle.findMany({
    where: { hasAdBlue: true },
    select: { id: true, mileage: true, adBlueIntervalKm: true, lastAdBlueFillMileage: true },
  });
  for (const v of adBlueVehicles) {
    const interval = v.adBlueIntervalKm || 10000;
    const lastFill = v.lastAdBlueFillMileage || 0;
    const kmSinceLastFill = v.mileage - lastFill;

    if (kmSinceLastFill >= interval) {
      // Seuil dépassé → créer maintenance si pas déjà existante
      const existing = await db.maintenanceRecord.findFirst({
        where: { vehicleId: v.id, type: "adblue", status: { in: ["scheduled", "in_progress"] } },
      });
      if (!existing) {
        await db.maintenanceRecord.create({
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
        });
      }
    } else if (kmSinceLastFill >= interval - 500) {
      // Approche du seuil → créer maintenance planifiée
      const existing = await db.maintenanceRecord.findFirst({
        where: { vehicleId: v.id, type: "adblue", status: { in: ["scheduled", "in_progress"] } },
      });
      if (!existing) {
        const remaining = interval - kmSinceLastFill;
        await db.maintenanceRecord.create({
          data: {
            vehicleId: v.id,
            type: "adblue",
            title: "Remplissage AdBlue à planifier",
            description: `${kmSinceLastFill} km parcourus. Plus que ${remaining} km avant le seuil de ${interval} km. Kilométrage actuel: ${v.mileage} km.`,
            scheduledDate: now,
            status: "scheduled",
            providerName: "Garage Atlas Auto",
            mileageAtService: v.mileage,
          },
        });
      }
    }
  }

  const [
    totalVehicles,
    availableVehicles,
    rentedVehicles,
    maintenanceVehicles,
    totalClients,
    activeReservations,
    pendingReservations,
    completedThisMonth,
    completedLastMonth,
    maintenanceDue,
    paidThisMonth,
    unpaidReservations,
    signedContracts,
  ] = await Promise.all([
    db.vehicle.count(),
    db.vehicle.count({ where: { status: "available" } }),
    db.vehicle.count({ where: { status: "rented" } }),
    db.vehicle.count({ where: { status: "maintenance" } }),
    db.client.count(),
    db.reservation.count({ where: { status: "active" } }),
    db.reservation.count({ where: { status: { in: ["pending", "confirmed"] } } }),
    db.reservation.findMany({
      where: {
        status: { in: ["completed", "active", "confirmed"] },
        startDate: { gte: startOfMonth, lte: now },
      },
      select: { totalTTC: true, tvaAmount: true },
    }),
    db.reservation.findMany({
      where: {
        status: { in: ["completed", "active", "confirmed"] },
        startDate: { gte: startOfLastMonth, lt: startOfMonth },
      },
      select: { totalTTC: true },
    }),
    db.maintenanceRecord.findMany({
      where: {
        status: { in: ["scheduled", "in_progress"] },
        scheduledDate: { lte: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000) },
      },
      include: { vehicle: { select: { brand: true, model: true, plate: true } } },
      orderBy: { scheduledDate: "asc" },
    }),
    // Paiements reçus ce mois (reservations paid + partial)
    db.reservation.findMany({
      where: {
        paymentStatus: { in: ["paid", "partial"] },
        updatedAt: { gte: startOfMonth, lte: now },
      },
      select: { paidAmount: true },
    }),
    // Impayés (reservations non payées, tous statuts confondus sauf cancelled)
    db.reservation.findMany({
      where: {
        paymentStatus: "unpaid",
        status: { notIn: ["cancelled"] },
      },
      select: { totalTTC: true },
    }),
    // Contrats actifs signés (reservations active avec clientSignature)
    db.reservation.count({
      where: {
        status: "active",
        clientSignature: { not: null },
      },
    }),
  ]);

  const revenueThisMonth = completedThisMonth.reduce((s, r) => s + r.totalTTC, 0);
  const tvaThisMonth = completedThisMonth.reduce((s, r) => s + r.tvaAmount, 0);
  const revenueLastMonth = completedLastMonth.reduce((s, r) => s + r.totalTTC, 0);
  const revenueDelta = revenueLastMonth > 0
    ? Math.round(((revenueThisMonth - revenueLastMonth) / revenueLastMonth) * 100)
    : 100;

  const occupancyRate = totalVehicles > 0
    ? Math.round((rentedVehicles / totalVehicles) * 100)
    : 0;

  // Nouveaux KPIs
  const paymentsThisMonth = paidThisMonth.reduce((s, r) => s + r.paidAmount, 0);
  const unpaidTotal = unpaidReservations.reduce((s, r) => s + r.totalTTC, 0);

  // Revenus 6 derniers mois (basés sur startDate, inclut completed/active/confirmed)
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const recentReservations = await db.reservation.findMany({
    where: {
      status: { in: ["completed", "active", "confirmed"] },
      startDate: { gte: sixMonthsAgo },
    },
    select: { totalTTC: true, tvaAmount: true, startDate: true },
  });

  const monthlyRevenue: { month: string; revenue: number; tva: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const next = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const monthRes = recentReservations.filter(
      (r) => r.startDate >= m && r.startDate < next
    );
    monthlyRevenue.push({
      month: m.toLocaleDateString("fr-FR", { month: "short" }),
      revenue: monthRes.reduce((s, r) => s + r.totalTTC, 0),
      tva: monthRes.reduce((s, r) => s + r.tvaAmount, 0),
    });
  }

  // Répartition par catégorie (seul le nom de la catégorie est utilisé)
  const allVehicles = await db.vehicle.findMany({
    select: { category: { select: { name: true } } },
  });
  const byCategory: { name: string; count: number; color: string }[] = [];
  // Palette vive et élégante pour le donut
  const colors = ["#171717", "#c8101e", "#7a6f5d", "#0a7a4c", "#1f5f8f", "#a3610a"];
  const catMap = new Map<string, number>();
  allVehicles.forEach((v) => {
    const name = v.category.name;
    catMap.set(name, (catMap.get(name) || 0) + 1);
  });
  let i = 0;
  for (const [name, count] of catMap) {
    byCategory.push({ name, count, color: colors[i % colors.length] });
    i++;
  }

  // Récupérer les véhicules actuellement en location (réservations actives)
  // Pas d'imageUrl (omis globalement) : la photo est servie par
  // /api/vehicles/[id]/image ; updatedAt sert de cache buster côté UI.
  const activeRentals = await db.reservation.findMany({
    where: { status: "active" },
    include: {
      vehicle: { select: { brand: true, model: true, plate: true, updatedAt: true } },
      client: { select: { firstName: true, lastName: true, companyName: true, phone: true } },
    },
    orderBy: { endDate: "asc" },
  });

  return NextResponse.json({
    kpis: {
      totalVehicles,
      availableVehicles,
      rentedVehicles,
      maintenanceVehicles,
      totalClients,
      activeReservations,
      pendingReservations,
      revenueThisMonth,
      tvaThisMonth,
      revenueDelta,
      occupancyRate,
      paymentsThisMonth,
      unpaidTotal,
      unpaidCount: unpaidReservations.length,
      signedContracts,
    },
    monthlyRevenue,
    byCategory,
    maintenanceDue,
    activeRentals,
  });
}

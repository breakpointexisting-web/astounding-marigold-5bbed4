import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { buildReservationsByStatus } from "@/lib/constants";
import { NEW_RESERVATION_WINDOW_DAYS } from "@/lib/notifications";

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

  // Répartition des réservations par statut (en attente, confirmée, en
  // cours, terminée, annulée, no-show) — remplace l'ancienne « flotte par
  // catégorie » : c'est l'activité commerciale qui pilote le tableau de
  // bord, pas la composition de la flotte.
  const statusCounts = await db.reservation.groupBy({
    by: ["status"],
    _count: { id: true },
  });
  const reservationsByStatus = buildReservationsByStatus(
    new Map(statusCounts.map((s) => [s.status, s._count.id]))
  );

  // Récupérer les véhicules actuellement en location (réservations actives)
  // Pas d'imageUrl (omis globalement) : la photo est servie par
  // /api/vehicles/[id]/image ; updatedAt sert de cache buster côté UI.
  const activeRentals = await db.reservation.findMany({
    where: { status: "active" },
    include: {
      vehicle: { select: { id: true, brand: true, model: true, plate: true, updatedAt: true } },
      client: { select: { firstName: true, lastName: true, companyName: true, phone: true } },
    },
    orderBy: { endDate: "asc" },
  });

  // ==== Dernières réservations enregistrées ====
  // Affichées en tête du tableau de bord, de la plus récente à la plus
  // ancienne, avec leur date de création ET leur période de location :
  // c'est ce qui permet de distinguer une réservation d'une autre.
  const newReservationsSince = new Date(now.getTime() - NEW_RESERVATION_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [latestReservations, newReservationsCount, pendingToConfirm] = await Promise.all([
    db.reservation.findMany({
      where: { status: { not: "cancelled" } },
      select: {
        id: true,
        reference: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
        startDate: true,
        endDate: true,
        days: true,
        totalTTC: true,
        signedAt: true,
        vehicle: { select: { id: true, brand: true, model: true, plate: true, updatedAt: true } },
        client: { select: { firstName: true, lastName: true, companyName: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.reservation.count({
      where: { createdAt: { gte: newReservationsSince }, status: { not: "cancelled" } },
    }),
    db.reservation.count({ where: { status: "pending" } }),
  ]);

  // ==== Module Infractions (additif) : KPI + alertes, 100 % issus de la DB ====
  const OPEN_INFRACTIONS = { notIn: ["CLOSED", "CANCELLED", "PAID"] };
  const paymentDueIn7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [
    infractionNeedsAction,
    infractionToProcess,
    infractionTasrihPendingCount,
    infractionInProgress,
    infractionPaymentPendingAgg,
    infractionClosedCount,
    infractionTasrihPendingList,
    infractionDriverMissingList,
    infractionPaymentDueSoonList,
  ] = await Promise.all([
    // Badge nav : dossiers nécessitant une action (mêmes règles que le module).
    db.infraction.count({ where: { deletedAt: null, status: OPEN_INFRACTIONS } }),
    db.infraction.count({ where: { deletedAt: null, status: { in: ["NEW", "DRIVER_IDENTIFICATION"] } } }),
    db.infraction.count({ where: { deletedAt: null, status: "TASRIH_PENDING" } }),
    db.infraction.count({ where: { deletedAt: null, status: { in: ["IN_REVIEW", "CONTESTED"] } } }),
    db.infraction.aggregate({
      where: { deletedAt: null, status: "PAYMENT_PENDING" },
      _sum: { amount: true, amountPaid: true },
      _count: { id: true },
    }),
    db.infraction.count({ where: { deletedAt: null, status: "CLOSED" } }),
    db.infraction.findMany({
      where: { deletedAt: null, status: "TASRIH_PENDING" },
      select: {
        id: true,
        reference: true,
        offenseDate: true,
        amount: true,
        vehicle: { select: { plate: true } },
      },
      orderBy: { offenseDate: "asc" },
      take: 5,
    }),
    db.infraction.findMany({
      where: { deletedAt: null, driverClientId: null, status: { in: ["NEW", "DRIVER_IDENTIFICATION"] } },
      select: {
        id: true,
        reference: true,
        offenseDate: true,
        amount: true,
        vehicle: { select: { plate: true } },
      },
      orderBy: { offenseDate: "asc" },
      take: 5,
    }),
    db.infraction.findMany({
      where: {
        deletedAt: null, status: OPEN_INFRACTIONS,
        dueDate: { lte: paymentDueIn7Days },
      },
      select: {
        id: true,
        reference: true,
        dueDate: true,
        amount: true,
        amountPaid: true,
        vehicle: { select: { plate: true } },
      },
      orderBy: { dueDate: "asc" },
      take: 5,
    }),
  ]);
  const paymentRemainingTotal =
    (infractionPaymentPendingAgg._sum?.amount || 0) - (infractionPaymentPendingAgg._sum?.amountPaid || 0);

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
    reservationsByStatus,
    maintenanceDue,
    activeRentals,
    // Nouvelles réservations — triées de la plus récente à la plus ancienne.
    recentReservations: latestReservations,
    newReservationsCount,
    pendingToConfirm,
    // Module Infractions — KPI et alertes (badge du nav inclus).
    infractions: {
      needsAction: infractionNeedsAction,
      toProcess: infractionToProcess,
      tasrihPending: infractionTasrihPendingCount,
      inProgress: infractionInProgress,
      paymentPending: {
        count: infractionPaymentPendingAgg._count?.id || 0,
        remainingTotal: paymentRemainingTotal,
      },
      closed: infractionClosedCount,
      alerts: {
        tasrihPending: infractionTasrihPendingList,
        driverMissing: infractionDriverMissingList,
        paymentDueSoon: infractionPaymentDueSoonList,
      },
    },
  }, {
    // Les compteurs « à traiter » ne doivent jamais être servis depuis un
    // cache (navigateur ou CDN) : même règle que /api/notifications.
    headers: { "Cache-Control": "no-store" },
  });
}

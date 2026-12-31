import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { resolveApiUser } from "@/lib/api-auth";
import { canAccess } from "@/lib/permissions";
import {
  buildNotifications,
  filterNotificationsByRole,
  NEW_RESERVATION_WINDOW_DAYS,
  IMMINENT_HOURS,
  MAINTENANCE_SOON_DAYS,
  type NotifReservation,
  type NotifSinistre,
  type NotificationsPayload,
} from "@/lib/notifications";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * Profondeur de relecture des sinistres non déclarés. Au-delà, le retard
 * n'est plus une alerte mais un litige : il se traite dans le module
 * Sinistres, pas dans la cloche.
 */
const SINISTRE_LOOKBACK_DAYS = 60;

// Infractions encore ouvertes (mêmes règles que le module Infractions).
const OPEN_INFRACTIONS = { notIn: ["CLOSED", "CANCELLED", "PAID"] };

const RESERVATION_SELECT = {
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
  // Option « Deuxième conducteur » (JSONB) — affichée dans la cloche.
  secondDriver: true,
  vehicle: { select: { brand: true, model: true, plate: true } },
  client: { select: { firstName: true, lastName: true, companyName: true, phone: true } },
} as const;

/**
 * GET /api/notifications — Fil d'alertes du bouton cloche.
 *
 * Renvoie, dans l'ordre : les **nouvelles réservations** (7 derniers jours,
 * de la plus récente à la plus ancienne, avec leurs dates), puis les alertes
 * à traiter (retours en retard, départs du jour, contrats non signés,
 * maintenances, impayés, infractions). Le contenu est filtré selon le rôle.
 */
export async function GET(req: NextRequest) {
  const user = await resolveApiUser(req);
  const now = new Date();
  const newSince = new Date(now.getTime() - NEW_RESERVATION_WINDOW_DAYS * DAY);
  const departureHorizon = new Date(now.getTime() + IMMINENT_HOURS * HOUR);
  const maintenanceHorizon = new Date(now.getTime() + MAINTENANCE_SOON_DAYS * DAY);
  const sinistreHorizon = new Date(now.getTime() - SINISTRE_LOOKBACK_DAYS * DAY);

  try {
    const [
      recentReservations,
      pendingReservations,
      upcomingDepartures,
      activeRentals,
      maintenance,
      unpaidAgg,
      lastUnpaid,
      infractionsCount,
      lastInfraction,
      sinistres,
      credits,
    ] = await Promise.all([
      // Nouvelles réservations (création récente) — le cœur de la demande.
      db.reservation.findMany({
        where: { createdAt: { gte: newSince }, status: { not: "cancelled" } },
        select: RESERVATION_SELECT,
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      // Réservations encore en attente de confirmation (même anciennes).
      db.reservation.findMany({
        where: { status: "pending" },
        select: RESERVATION_SELECT,
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      // Départs dans les prochaines 24 h.
      db.reservation.findMany({
        where: {
          status: { in: ["pending", "confirmed"] },
          startDate: { gte: new Date(now.getTime() - HOUR), lte: departureHorizon },
        },
        select: RESERVATION_SELECT,
        orderBy: { startDate: "asc" },
        take: 20,
      }),
      // Locations en cours : retours en retard / imminents + contrats non signés.
      db.reservation.findMany({
        where: { status: "active" },
        select: RESERVATION_SELECT,
        orderBy: { endDate: "asc" },
        take: 50,
      }),
      db.maintenanceRecord.findMany({
        where: {
          status: { in: ["scheduled", "in_progress"] },
          scheduledDate: { lte: maintenanceHorizon },
        },
        select: {
          id: true,
          type: true,
          title: true,
          status: true,
          scheduledDate: true,
          createdAt: true,
          vehicle: { select: { brand: true, model: true, plate: true } },
        },
        orderBy: { scheduledDate: "asc" },
        take: 30,
      }),
      db.reservation.aggregate({
        where: { paymentStatus: "unpaid", status: { notIn: ["cancelled"] } },
        _count: { id: true },
        _sum: { totalTTC: true },
      }),
      db.reservation.findFirst({
        where: { paymentStatus: "unpaid", status: { notIn: ["cancelled"] } },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      db.infraction.count({ where: { deletedAt: null, status: OPEN_INFRACTIONS } }),
      db.infraction.findFirst({
        where: { deletedAt: null, status: OPEN_INFRACTIONS },
        select: { createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      // Sinistres non encore déclarés à l'assureur : l'échéance légale est
      // recalculée par buildNotifications (src/lib/sinistres/delais.ts).
      // On remonte un peu plus loin que la fenêtre d'alerte pour que les
      // dossiers déjà hors délai restent visibles.
      db.sinistre.findMany({
        where: {
          deletedAt: null, dateDeclaration: null,
          statut: { notIn: ["cloture", "refuse"] },
          dateHeure: { gte: sinistreHorizon },
        },
        select: {
          id: true,
          reference: true,
          type: true,
          statut: true,
          dateHeure: true,
          dateDeclaration: true,
          createdAt: true,
          ville: true,
          vehicle: { select: { brand: true, model: true, plate: true } },
        },
        orderBy: { dateHeure: "asc" },
        take: 30,
      }),
      user && canAccess(user.role, "vehicles") ? db.vehicleCredit.findMany({
        include: { payments: true, vehicle: { select: { brand: true, model: true, plate: true } } },
      }) : Promise.resolve([]),
    ]);

    // Fusion sans doublon : une même réservation peut être à la fois
    // « nouvelle », « en attente » et « départ imminent ».
    const byId = new Map<string, NotifReservation>();
    for (const list of [recentReservations, pendingReservations, upcomingDepartures, activeRentals]) {
      for (const r of list) byId.set(r.id, r as unknown as NotifReservation);
    }

    const notifications = filterNotificationsByRole(
      buildNotifications(
        {
          reservations: [...byId.values()],
          maintenance,
          unpaid: {
            count: unpaidAgg._count?.id || 0,
            total: unpaidAgg._sum?.totalTTC || 0,
            lastCreatedAt: lastUnpaid?.createdAt ?? null,
          },
          infractions: {
            count: infractionsCount,
            lastCreatedAt: lastInfraction?.createdAt ?? null,
          },
          sinistres: sinistres as unknown as NotifSinistre[],
          credits,
        },
        now
      ),
      user?.role
    );

    const payload: NotificationsPayload = {
      notifications,
      counts: {
        total: notifications.length,
        new: notifications.filter((n) => n.group === "new").length,
        alerts: notifications.filter((n) => n.group === "alert").length,
      },
      generatedAt: now.toISOString(),
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[notifications] échec du chargement", error);
    return NextResponse.json(
      { error: "Impossible de charger les notifications" },
      { status: 500 }
    );
  }
}

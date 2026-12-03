import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess } from "@/lib/permissions";
import { dateDuJourMaroc, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { AVAILABILITY_MODULES, classifyAvailability, immobilisationOverlap, parseAvailabilityWindow, reservationOverlap } from "@/lib/rental-availability";

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!AVAILABILITY_MODULES.every(module => canAccess(guard.user.role, module))) {
    return NextResponse.json({ error: "Accès à la disponibilité non autorisé." }, { status: 403 });
  }

  const now = new Date();
  const today = dateDuJourMaroc(now);
  const { searchParams } = req.nextUrl;
  const dates = { from: searchParams.get("from") ?? "", to: searchParams.get("to") ?? "" };
  const window = parseAvailabilityWindow(dates, today);
  if (!window) return NextResponse.json({ error: "Période de disponibilité invalide." }, { status: 400 });
  const { start, end } = window;
  const todayStart = instantEnMaroc(jourCivilMaroc(now));

  const [vehicles, bookings, immobilisations, maintenance] = await Promise.all([
    db.vehicle.findMany({
      orderBy: [{ brand: "asc" }, { model: "asc" }, { plate: "asc" }],
      select: {
        id: true, brand: true, model: true, plate: true, status: true,
        reservations: {
          where: { OR: [{ status: "active" }, { status: { in: ["pending", "confirmed"] }, endDate: { gte: todayStart } }] },
          select: { status: true, endDate: true },
        },
      },
    }),
    db.reservation.findMany({
      where: reservationOverlap(start, end),
      select: { vehicleId: true },
      distinct: ["vehicleId"],
    }),
    db.sinistre.findMany({
      where: immobilisationOverlap(start, end),
      select: { vehicleId: true },
      distinct: ["vehicleId"],
    }),
    db.maintenanceRecord.findMany({
      where: { OR: [{ status: "in_progress" }, { status: "scheduled", scheduledDate: { gte: start, lte: end } }] },
      select: { vehicleId: true, status: true },
      distinct: ["vehicleId", "status"],
    }),
  ]);

  const held = new Set<string>();
  for (const row of [...bookings, ...immobilisations]) if (row.vehicleId) held.add(row.vehicleId);
  for (const row of maintenance) if (row.status === "in_progress") held.add(row.vehicleId);
  const scheduled = new Set(maintenance.filter(row => row.status === "scheduled").map(row => row.vehicleId));
  return NextResponse.json(classifyAvailability(vehicles, held, scheduled, today), {
    headers: { "Cache-Control": "no-store" },
  });
}

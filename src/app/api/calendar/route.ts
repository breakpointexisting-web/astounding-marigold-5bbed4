import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

// GET /api/calendar?month=YYYY-MM — Réservations du mois
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month"); // ex: 2026-09

  const now = new Date();
  const year = monthParam ? parseInt(monthParam.split("-")[0]) : now.getFullYear();
  const month = monthParam ? parseInt(monthParam.split("-")[1]) - 1 : now.getMonth();

  const startOfMonth = new Date(year, month, 1);
  const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59);

  // Récupérer toutes les réservations et immobilisations qui chevauchent ce mois.
  const [reservations, immobilisations] = await Promise.all([db.reservation.findMany({
    where: {
      status: { notIn: ["cancelled"] },
      OR: [
        { AND: [{ startDate: { lte: endOfMonth } }, { endDate: { gte: startOfMonth } }] },
      ],
    },
    include: {
      vehicle: { select: { brand: true, model: true, plate: true, categoryId: true } },
      client: { select: { firstName: true, lastName: true, companyName: true } },
    },
    orderBy: { startDate: "asc" },
  }), db.sinistre.findMany({
    where: {
      agencyId: guard.user.agency,
      immobilisationDebut: { not: null, lte: endOfMonth },
      OR: [
        { immobilisationFinReelle: { gte: startOfMonth } },
        { immobilisationFinReelle: null, immobilisationFinPrevue: null },
        { immobilisationFinReelle: null, immobilisationFinPrevue: { gte: startOfMonth } },
      ],
    },
    select: {
      id: true, reference: true, immobilisationDebut: true,
      immobilisationFinPrevue: true, immobilisationFinReelle: true,
      vehicle: { select: { brand: true, model: true, plate: true } },
    },
    orderBy: { immobilisationDebut: "asc" },
  })]);

  // Formater pour le calendrier
  const events = reservations.map((r) => ({
    id: r.id,
    reference: r.reference,
    status: r.status,
    startDate: r.startDate.toISOString(),
    endDate: r.endDate.toISOString(),
    days: r.days,
    totalTTC: r.totalTTC,
    paymentStatus: r.paymentStatus,
    vehicle: {
      brand: r.vehicle.brand,
      model: r.vehicle.model,
      plate: r.vehicle.plate,
    },
    client: {
      name: r.client.companyName || `${r.client.firstName} ${r.client.lastName}`,
    },
  }));

  const blocks = immobilisations.map((sinistre) => ({
    id: sinistre.id,
    reference: sinistre.reference,
    startDate: sinistre.immobilisationDebut!.toISOString(),
    // Une durée indéterminée remplit le mois demandé, sans inventer une date en base.
    endDate: (sinistre.immobilisationFinReelle ?? sinistre.immobilisationFinPrevue ?? endOfMonth).toISOString(),
    openEnded: !sinistre.immobilisationFinReelle && !sinistre.immobilisationFinPrevue,
    active: !sinistre.immobilisationFinReelle,
    vehicle: sinistre.vehicle,
  }));

  return NextResponse.json({
    month: `${year}-${String(month + 1).padStart(2, "0")}`,
    year,
    monthIndex: month,
    events,
    blocks,
  });
}

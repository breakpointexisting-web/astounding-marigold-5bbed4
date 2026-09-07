import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// POST /api/invoices/from-reservation — Génère une facture depuis une réservation
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { reservationId } = body;

  const reservation = await db.reservation.findUnique({
    where: { id: reservationId },
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
  });

  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  // Vérifier s'il existe déjà une facture pour cette réservation
  const existing = await db.invoice.findFirst({
    where: { reservationId },
  });
  if (existing) {
    return NextResponse.json(existing, { status: 200 });
  }

  // Construire les lignes de facturation
  const lines = [
    {
      designation: `Location ${reservation.vehicle.brand} ${reservation.vehicle.model} (${reservation.vehicle.category.name}) — ${reservation.days} jour(s)`,
      quantity: reservation.days,
      unitPriceHT: reservation.dailyPriceHT,
      totalHT: reservation.subtotalHT,
    },
  ];

  // Ajouter les options comme ligne séparée si présentes
  if (reservation.options) {
    lines.push({
      designation: `Options : ${reservation.options}`,
      quantity: 1,
      unitPriceHT: 0,
      totalHT: 0,
    });
  }

  // Numérotation séquentielle
  const year = new Date().getFullYear();
  const count = await db.invoice.count({
    where: { number: { startsWith: `FACT-${year}-` } },
  });
  const number = `FACT-${year}-${String(count + 1).padStart(4, "0")}`;

  const issueDate = new Date();
  const dueDate = new Date(issueDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  const clientName = reservation.client.type === "company"
    ? (reservation.client.companyName || `${reservation.client.firstName} ${reservation.client.lastName}`)
    : `${reservation.client.firstName} ${reservation.client.lastName}`;

  const invoice = await db.invoice.create({
    data: {
      number,
      reservationId,
      clientId: reservation.client.id,
      clientName,
      clientCin: reservation.client.cin || reservation.client.passportNumber,
      clientPhone: reservation.client.phone,
      clientEmail: reservation.client.email,
      clientAddress: reservation.client.address,
      clientCity: reservation.client.city,
      clientCompany: reservation.client.companyName,
      clientIce: null,
      vehicleLabel: `${reservation.vehicle.brand} ${reservation.vehicle.model} · ${reservation.vehicle.plate}`,
      startDate: reservation.startDate,
      endDate: reservation.endDate,
      days: reservation.days,
      lines: JSON.stringify(lines),
      subtotalHT: reservation.subtotalHT,
      tvaRate: reservation.tvaRate,
      tvaAmount: reservation.tvaAmount,
      totalTTC: reservation.totalTTC,
      paymentStatus: reservation.paymentStatus,
      paymentMethod: reservation.paymentMethod,
      paidAmount: reservation.paidAmount,
      depositAmount: reservation.depositAmount,
      depositStatus: "pending",
      status: reservation.paymentStatus === "paid" ? "paid" : "issued",
      issueDate,
      dueDate,
    },
  });

  return NextResponse.json(invoice, { status: 201 });
}

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-auth";
import { deletionConflict, protectedReservationHistory } from "@/lib/record-deletion";
import { parseSecondDriverInput } from "@/lib/second-driver";
import { paymentAmountError } from "@/lib/reservation-payment";

// GET /api/reservations/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Les signatures (omis GLOBALEMENT, cf. lib/db.ts) sont réellement
  // nécessaires ici : la page de signature (ContractSignDialog) charge les
  // signatures existantes via cette route, à l'ouverture du dialog.
  // Coût assumé : une seule ligne, à la demande (jamais dans les listes).
  const reservation = await db.reservation.findUnique({
    where: { id },
    omit: { clientSignature: false, ownerSignature: false },
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }
  await logAction({ action: "update", entity: "reservation", entityId: id, entityLabel: reservation.reference, details: `Statut: ${reservation.status}` });
  return NextResponse.json(reservation);
}

// PUT /api/reservations/[id] — Mise à jour statut
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const existing = await db.reservation.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }
  if (body.expectedUpdatedAt !== undefined) {
    const expected = new Date(body.expectedUpdatedAt);
    if (!Number.isFinite(expected.getTime())) return NextResponse.json({ error: "Version de la fiche invalide." }, { status: 400 });
    if (expected.getTime() !== existing.updatedAt.getTime()) {
      return NextResponse.json({ error: "La réservation a été modifiée. Actualisez la fiche avant d’enregistrer." }, { status: 409 });
    }
  }

  const nextPaymentStatus = body.paymentStatus ?? existing.paymentStatus;
  if (body.paymentStatus === "partial" || (body.paidAmount !== undefined && ["partial", "paid"].includes(nextPaymentStatus))) {
    const error = paymentAmountError(nextPaymentStatus, body.paidAmount ?? existing.paidAmount, existing.totalTTC);
    if (error) return NextResponse.json({ error }, { status: 400 });
  }

  const updateData: any = {};
  const confirmPayment = body.paidAmount === undefined && body.paymentStatus === "paid" && (existing.paymentStatus !== "paid" || body.confirmPayment === true);
  const guardPayment = confirmPayment || body.paidAmount !== undefined || (body.paymentStatus && body.paymentStatus !== existing.paymentStatus);
  if (body.status) updateData.status = body.status;
  if (body.paymentStatus) updateData.paymentStatus = body.paymentStatus;
  if (body.paidAmount !== undefined) updateData.paidAmount = ["partial", "paid"].includes(nextPaymentStatus) ? Number(body.paidAmount) : parseInt(body.paidAmount) || 0;
  else if (confirmPayment) {
    // Une transition explicite vers « payé » confirme le règlement intégral.
    // Une modification ultérieure d'une fiche déjà payée ne crée pas de paiement.
    updateData.paidAmount = Math.max(existing.totalTTC, existing.paidAmount);
  }
  if (body.paymentMethod !== undefined) updateData.paymentMethod = body.paymentMethod;
  if (body.startDate) updateData.startDate = new Date(body.startDate);
  if (body.endDate) updateData.endDate = new Date(body.endDate);
  if (body.actualStartDate !== undefined) updateData.actualStartDate = body.actualStartDate ? new Date(body.actualStartDate) : null;
  if (body.actualEndDate !== undefined) updateData.actualEndDate = body.actualEndDate ? new Date(body.actualEndDate) : null;
  if (body.startMileage !== undefined) updateData.startMileage = body.startMileage ? parseInt(body.startMileage) : null;
  if (body.endMileage !== undefined) updateData.endMileage = body.endMileage ? parseInt(body.endMileage) : null;
  if (body.checkoutNotes !== undefined) updateData.checkoutNotes = body.checkoutNotes;
  if (body.checkinNotes !== undefined) updateData.checkinNotes = body.checkinNotes;

  // Deuxième conducteur : champ FACULTATIF. Absent → inchangé (le formulaire
  // du back-office ne l'envoie pas) ; null → retrait de l'option ; objet →
  // validation et remplacement. Le prix n'est jamais recalculé.
  if (body.secondDriver !== undefined) {
    const parsed = parseSecondDriverInput(body.secondDriver);
    if (Object.keys(parsed.errors).length > 0) {
      return NextResponse.json(
        {
          error: "Deuxième conducteur : champs manquants ou invalides.",
          errors: parsed.errors,
        },
        { status: 400 }
      );
    }
    updateData.secondDriver = parsed.driver
      ? (parsed.driver as unknown as Prisma.InputJsonValue)
      : Prisma.DbNull;
  }

  // Une modification de période (ou un départ) ne doit pas contourner le
  // blocage contrôlé à la création de réservation.
  if (body.startDate || body.endDate || body.status === "active") {
    const startDate = body.startDate ? new Date(body.startDate) : existing.startDate;
    const endDate = body.endDate ? new Date(body.endDate) : existing.endDate;
    const immobilisation = await db.sinistre.findFirst({
      where: {
        vehicleId: existing.vehicleId,
        immobilisationDebut: { not: null, lte: endDate },
        immobilisationFinReelle: null,
        OR: [
          { immobilisationFinPrevue: null },
          { immobilisationFinPrevue: { gte: startDate } },
        ],
      },
      select: { reference: true },
    });
    if (immobilisation) {
      return NextResponse.json(
        {
          error: `Véhicule immobilisé par le sinistre ${immobilisation.reference} sur cette période.`,
          code: "VEHICLE_IMMOBILIZED",
        },
        { status: 409 },
      );
    }
  }

  let reservation;
  try {
    reservation = await db.reservation.update({
      // Éviter d'écraser un règlement ou un prix modifié simultanément.
      where: {
        id,
        ...(body.expectedUpdatedAt !== undefined && { updatedAt: existing.updatedAt }),
        ...(guardPayment && { paymentStatus: existing.paymentStatus, paidAmount: existing.paidAmount, totalTTC: existing.totalTTC }),
      },
      data: updateData,
      include: {
        vehicle: { include: { category: true } },
        client: true,
      },
    });
  } catch (error) {
    if ((guardPayment || body.expectedUpdatedAt !== undefined) && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "La réservation a été modifiée. Actualisez la fiche avant d’enregistrer." }, { status: 409 });
    }
    throw error;
  }

  // Synchroniser le statut du véhicule
  if (body.status === "active") {
    await db.vehicle.update({
      where: { id: existing.vehicleId },
      data: { status: "rented" },
    });
  } else if (body.status === "completed" || body.status === "cancelled") {
    // Vérifier s'il y a d'autres réservations actives pour ce véhicule
    const otherActive = await db.reservation.findFirst({
      where: {
        vehicleId: existing.vehicleId,
        status: "active",
        id: { not: id },
      },
    });
    if (!otherActive) {
      const immobilisationActive = await db.sinistre.findFirst({
        where: {
          vehicleId: existing.vehicleId,
          immobilisationDebut: { not: null },
          immobilisationFinReelle: null,
        },
        select: { id: true },
      });
      await db.vehicle.update({
        where: { id: existing.vehicleId },
        data: { status: immobilisationActive ? "out_of_service" : "available" },
      });
    }
  }

  await logAction({ action: "update", entity: "reservation", entityId: id, entityLabel: reservation.reference, details: `Statut: ${reservation.status}` });
  return NextResponse.json(reservation);
}

// DELETE /api/reservations/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  try {
    const { count } = await db.reservation.deleteMany({
      where: { id, status: { in: ["pending", "cancelled"] }, NOT: protectedReservationHistory },
    });
    if (!count) {
      const existing = await db.reservation.findUnique({ where: { id }, select: { id: true } });
      return existing ? NextResponse.json({
        error: "Seule une réservation en attente ou annulée, sans signature ni historique à conserver, peut être supprimée.",
      }, { status: 409 }) : NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
    }
    await logAction({ action: "delete", entity: "reservation", entityId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    const response = deletionConflict(error);
    if (response) return response;
    throw error;
  }
}

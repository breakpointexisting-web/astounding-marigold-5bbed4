import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/invoices/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const invoice = await db.invoice.findUnique({
    where: { id },
    include: { reservation: { include: { vehicle: { include: { category: true } }, client: true } } },
  });
  if (!invoice) {
    return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
  }
  return NextResponse.json(invoice);
}

// PUT /api/invoices/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const updateData: any = {};
  if (body.paymentStatus) updateData.paymentStatus = body.paymentStatus;
  if (body.paymentMethod !== undefined) updateData.paymentMethod = body.paymentMethod;
  if (body.paidAmount !== undefined) updateData.paidAmount = parseInt(body.paidAmount) || 0;
  if (body.paidAt !== undefined) updateData.paidAt = body.paidAt ? new Date(body.paidAt) : null;
  if (body.status) updateData.status = body.status;
  if (body.depositStatus) updateData.depositStatus = body.depositStatus;
  if (body.notes !== undefined) updateData.notes = body.notes;
  if (body.dueDate) updateData.dueDate = new Date(body.dueDate);

  // Si paiement complet, marquer comme payée
  if (body.paymentStatus === "paid" && !body.paidAt) {
    updateData.paidAt = new Date();
    updateData.status = "paid";
  }

  // Répercuter l'encaissement sur la réservation liée : le compteur
  // « factures impayées » du tableau de bord compte les RÉSERVATIONS
  // impayées — sans cette synchronisation, « Marquer payée » côté Factures
  // ne faisait jamais baisser le compteur.
  // Les deux écritures sont atomiques : le déclencheur SQL enregistre chaque
  // variation d'encaissement de la réservation dans l'historique du véhicule.
  const invoice = await db.$transaction(async (tx) => {
    const updated = await tx.invoice.update({ where: { id }, data: updateData });
    if ((body.paymentStatus || body.paidAmount !== undefined || body.paymentMethod !== undefined) && updated.reservationId) {
      await tx.reservation.update({
        where: { id: updated.reservationId },
        data: {
          ...(body.paymentStatus ? { paymentStatus: body.paymentStatus } : {}),
          ...(body.paidAmount !== undefined
            ? { paidAmount: parseInt(body.paidAmount) || 0 }
            : body.paymentStatus === "paid"
              ? { paidAmount: updated.totalTTC }
              : {}),
          ...(body.paymentMethod !== undefined ? { paymentMethod: body.paymentMethod } : {}),
        },
      });
    }
    return updated;
  });

  return NextResponse.json(invoice);
}

// DELETE /api/invoices/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // Annuler plutôt que supprimer pour préserver la numérotation séquentielle
  const invoice = await db.invoice.update({
    where: { id },
    data: { status: "cancelled" },
  });
  return NextResponse.json(invoice);
}

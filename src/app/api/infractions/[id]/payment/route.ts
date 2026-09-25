import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canInfraction, canTransition, paymentSummary, INFRACTION_STATUS_LABELS } from "@/lib/infractions";

// POST /api/infractions/[id]/payment — Enregistrement d'un paiement.
//
// { amount: 350, paymentMethod?: "cash" | "card" | "cheque" | "bank_transfer",
//   reference?: "…" }
//
// Rattachement au module financier existant : seuls les champs du dossier
// sont mis à jour (montant payé, date, méthode, référence) — pas de 2ᵉ
// comptabilité. Si le dossier devient soldé, son statut passe à « Payée »
// (si la transition est cohérente).
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "recordPayment")) {
    return NextResponse.json(
      { error: "L'enregistrement des paiements est réservé à l'administrateur et au comptable." },
      { status: 403 }
    );
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Montant du paiement invalide." }, { status: 400 });
  }

  const METHODS = ["cash", "card", "cheque", "bank_transfer"];
  const paymentMethod = body.paymentMethod && METHODS.includes(body.paymentMethod) ? body.paymentMethod : null;
  const reference = typeof body.reference === "string" && body.reference.trim() ? body.reference.trim() : null;

  const infraction = await db.infraction.findUnique({ where: { id } });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }
  if (["CLOSED", "CANCELLED"].includes(infraction.status)) {
    return NextResponse.json({ error: "Dossier clôturé ou annulé : paiement impossible." }, { status: 400 });
  }

  const newPaid = infraction.amountPaid + amount;
  if (newPaid > infraction.amount) {
    return NextResponse.json(
      {
        error: `Paiement supérieur au montant restant (${
          paymentSummary(infraction.amount, infraction.amountPaid).remaining
        } MAD).`,
      },
      { status: 400 }
    );
  }

  const fullyPaid = newPaid >= infraction.amount;
  const statusData: any = {};
  if (fullyPaid && canTransition(infraction.status, "PAID")) {
    statusData.status = "PAID";
  }

  const updated = await db.infraction.update({
    where: { id },
    data: {
      amountPaid: newPaid,
      paidAt: new Date(),
      paymentMethod,
      paymentReference: reference,
      ...statusData,
    },
  });

  await logAction({
    action: "payment",
    entity: "infraction",
    entityId: id,
    entityLabel: infraction.reference,
    details: `Paiement de ${amount} MAD${paymentMethod ? ` (${paymentMethod})` : ""}${
      reference ? ` — réf. ${reference}` : ""
    }${fullyPaid ? " — dossier soldé" : ` — reste ${paymentSummary(infraction.amount, newPaid).remaining} MAD`}`,
  });

  const summary = paymentSummary(updated.amount, updated.amountPaid);
  return NextResponse.json({
    infraction: {
      id: updated.id,
      reference: updated.reference,
      status: updated.status,
      amount: updated.amount,
      amountPaid: updated.amountPaid,
      paidAt: updated.paidAt,
      paymentMethod: updated.paymentMethod,
      paymentReference: updated.paymentReference,
    },
    summary,
    statusLabel: INFRACTION_STATUS_LABELS[updated.status as keyof typeof INFRACTION_STATUS_LABELS],
  });
}

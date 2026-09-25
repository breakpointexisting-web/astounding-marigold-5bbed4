import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  canInfraction,
  canTransition,
  INFRACTION_STATUS_LABELS,
  isInfractionStatus,
} from "@/lib/infractions";

// PATCH /api/infractions/[id]/status — Transition de statut.
// { status: "PAYMENT_PENDING", notes?: "…" }
//
// Garde-fous métier :
// - transition autorisée (graphe dans src/lib/infractions.ts) ;
// - CLOSE / CANCELLE : réservé à l'admin ;
// - PAID : le passage automatique se fait via l'enregistrement du paiement
//   (route /payment) ; accepté ici seulement si le dossier est soldé.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "changeStatus")) {
    return NextResponse.json({ error: "Vous n'êtes pas autorisé à changer le statut." }, { status: 403 });
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const to = body?.status;
  if (!isInfractionStatus(to)) {
    return NextResponse.json({ error: "Statut cible invalide." }, { status: 400 });
  }

  const infraction = await db.infraction.findUnique({ where: { id } });
  if (!infraction) {
    return NextResponse.json({ error: "Infraction introuvable." }, { status: 404 });
  }

  if (!canTransition(infraction.status, to)) {
    return NextResponse.json(
      {
        error: `Transition impossible : ${INFRACTION_STATUS_LABELS[infraction.status as keyof typeof INFRACTION_STATUS_LABELS] || infraction.status} → ${
          INFRACTION_STATUS_LABELS[to]
        }`,
      },
      { status: 400 }
    );
  }

  if ((to === "CLOSED" || to === "CANCELLED") && !canInfraction(guard.user.role, to === "CLOSED" ? "close" : "cancel")) {
    return NextResponse.json(
      { error: "La clôture/annulation est réservée à l'administrateur." },
      { status: 403 }
    );
  }

  // « Payée » : uniquement si le dossier est réellement soldé.
  if (to === "PAID" && infraction.amountPaid < infraction.amount) {
    return NextResponse.json(
      { error: "Le dossier n'est pas soldé : enregistrez le paiement d'abord." },
      { status: 400 }
    );
  }

  // « Conducteur déclaré » : exige une déclaration Tasrih effective.
  if (to === "TASRIH_DECLARED") {
    const tasrih = await db.tasrihDeclaration.findUnique({ where: { infractionId: id } });
    if (!tasrih || tasrih.status !== "DECLARED") {
      return NextResponse.json(
        { error: "La déclaration Tasrih n'est pas au statut « Déclarée »." },
        { status: 400 }
      );
    }
  }

  await db.infraction.update({ where: { id }, data: { status: to } });

  await logAction({
    action: "status_change",
    entity: "infraction",
    entityId: id,
    entityLabel: infraction.reference,
    details: `Statut : ${INFRACTION_STATUS_LABELS[infraction.status as keyof typeof INFRACTION_STATUS_LABELS] || infraction.status} → ${
      INFRACTION_STATUS_LABELS[to]
    }${body?.notes ? ` — ${body.notes}` : ""}`,
  });

  return NextResponse.json({ status: to });
}

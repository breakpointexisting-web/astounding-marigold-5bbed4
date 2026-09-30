import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  canPreDeclaration,
  canPreDeclarationTransition,
  PRE_DECLARATION_STATUS_LABELS,
  requiresReason,
  TASRIH_UNSYNCED_NOTICE,
  type PreDeclarationStatus,
} from "@/lib/tasrih/pre-declaration";

// POST /api/tasrih/pre-declarations/[id]/status
// body { to, note?, reason? }
//
// Changement de statut MANUEL : l'utilisateur recopie ce qu'il voit sur le
// portail officiel. L'application ne synchronise rien (cf. TASRIH_UNSYNCED_NOTICE).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const to = String(body?.to || "") as PreDeclarationStatus;
  const action = to === "ANNULEE" ? "cancel" : "changeStatus";
  if (!canPreDeclaration(guard.user.role, action)) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }

  const existing = await (db as any).tasrihPreDeclaration.findUnique({
    where: { id },
    include: {
      reservation: { select: { reference: true } },
      vehicle: { select: { plate: true } },
    },
  });
  if (!existing) return NextResponse.json({ error: "Déclaration introuvable." }, { status: 404 });

  if (!canPreDeclarationTransition(existing.status, to)) {
    return NextResponse.json(
      { error: `Transition ${existing.status} → ${to} non autorisée.` },
      { status: 400 }
    );
  }

  const reason = body?.reason ? String(body.reason).trim() : "";
  if (requiresReason(to) && !reason) {
    return NextResponse.json({ error: "Le motif de rejet est obligatoire." }, { status: 400 });
  }

  const note = body?.note ? String(body.note).trim() : null;

  const updated = await (db as any).tasrihPreDeclaration.update({
    where: { id },
    data: {
      status: to,
      rejectionReason: to === "REJETEE" ? reason : existing.rejectionReason,
      history: {
        create: {
          fromStatus: existing.status,
          toStatus: to,
          note: [note, reason ? `Motif : ${reason}` : null].filter(Boolean).join(" — ") || null,
          userId: guard.user.id,
          userName: guard.user.name,
        },
      },
    },
    include: { history: { orderBy: { createdAt: "desc" } } },
  });

  await logAction({
    action: "status_change",
    entity: "tasrih_pre_declaration",
    entityId: id,
    entityLabel: `${existing.reservation?.reference || ""} · ${existing.vehicle?.plate || ""}`,
    details: `${PRE_DECLARATION_STATUS_LABELS[existing.status as PreDeclarationStatus] || existing.status} → ${PRE_DECLARATION_STATUS_LABELS[to]}${reason ? ` (motif : ${reason})` : ""} — ${TASRIH_UNSYNCED_NOTICE}.`,
  });

  return NextResponse.json({ declaration: updated });
}

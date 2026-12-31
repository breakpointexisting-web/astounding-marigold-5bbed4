import { clientTasrihSelect } from "@/lib/tasrih/client-profile";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireAdmin, requireUser } from "@/lib/api-auth";
import { deleteDraft } from "@/lib/record-deletion";
import {
  buildSnapshot,
  canPreDeclaration,
  periodNeedsPortalUpdate,
} from "@/lib/tasrih/pre-declaration";

const INCLUDE = {
  reservation: {
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      status: true,
      vehicle: { select: { id: true, brand: true, model: true, plate: true } },
      client: {
        select: {
          id: true,
          type: true,
          firstName: true,
          lastName: true,
          companyName: true,
          cin: true,
          passportNumber: true,
          ...clientTasrihSelect,
          email: true,
          phone: true,
          address: true,
          city: true,
        },
      },
    },
  },
  vehicle: { select: { id: true, brand: true, model: true, plate: true } },
  client: { select: { id: true, type: true, firstName: true, lastName: true, companyName: true, email: true, phone: true } },
  history: { orderBy: { createdAt: "desc" } },
} as const;

// GET /api/tasrih/pre-declarations/[id]
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canPreDeclaration(guard.user.role, "view")) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }
  const { id } = await params;
  const declaration = await (db as any).tasrihPreDeclaration.findUnique({ where: { id }, include: INCLUDE });
  if (!declaration) return NextResponse.json({ error: "Déclaration introuvable." }, { status: 404 });
  return NextResponse.json({
    declaration,
    periodNeedsUpdate: declaration.reservation
      ? periodNeedsPortalUpdate(declaration, declaration.reservation)
      : false,
  });
}

// PATCH /api/tasrih/pre-declarations/[id]
// body { externalRef?, periodStart?, periodEnd?, syncPeriodFromReservation?, refreshSnapshot? }
// Aucun identifiant de portail n'est accepté ni stocké : uniquement la
// référence publique affichée par le portail.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canPreDeclaration(guard.user.role, "edit")) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }

  const { id } = await params;
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const existing = await (db as any).tasrihPreDeclaration.findUnique({ where: { id }, include: INCLUDE });
  if (!existing) return NextResponse.json({ error: "Déclaration introuvable." }, { status: 404 });

  const data: any = {};
  const changes: string[] = [];

  if (body?.externalRef !== undefined) {
    const ref = body.externalRef ? String(body.externalRef).trim() : null;
    data.externalRef = ref;
    changes.push(`référence portail : ${ref || "(vide)"}`);
  }

  if (body?.syncPeriodFromReservation && existing.reservation) {
    data.periodStart = existing.reservation.startDate;
    data.periodEnd = existing.reservation.endDate;
    changes.push("période alignée sur la réservation");
  } else {
    if (body?.periodStart) data.periodStart = new Date(body.periodStart);
    if (body?.periodEnd) data.periodEnd = new Date(body.periodEnd);
    if (body?.periodStart || body?.periodEnd) changes.push("période modifiée");
  }

  const start = data.periodStart ?? existing.periodStart;
  const end = data.periodEnd ?? existing.periodEnd;
  if (new Date(end) < new Date(start)) {
    return NextResponse.json({ error: "Période invalide." }, { status: 400 });
  }

  if (body?.refreshSnapshot && existing.reservation) {
    data.snapshot = buildSnapshot(existing.reservation as any);
    changes.push("données rafraîchies depuis la réservation");
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Aucune modification." }, { status: 400 });
  }

  const updated = await (db as any).tasrihPreDeclaration.update({
    where: { id },
    data,
    include: INCLUDE,
  });

  await logAction({
    action: "update",
    entity: "tasrih_pre_declaration",
    entityId: id,
    entityLabel: `${existing.reservation?.reference || ""} · ${existing.vehicle?.plate || ""}`,
    details: changes.join(" ; "),
  });

  return NextResponse.json({
    declaration: updated,
    periodNeedsUpdate: updated.reservation
      ? periodNeedsPortalUpdate(updated, updated.reservation)
      : false,
  });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const scope = { id };
  return deleteDraft("tasrih_pre_declaration", id,
    () => db.tasrihPreDeclaration.deleteMany({ where: {
      ...scope, status: "A_DECLARER", externalRef: null, documents: { none: {} },
      history: { none: { toStatus: { not: "A_DECLARER" } } },
    } }),
    () => db.tasrihPreDeclaration.findFirst({ where: scope, select: { id: true } }),
  );
}

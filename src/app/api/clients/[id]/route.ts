import { NextRequest, NextResponse } from "next/server";
import { parseClientTasrihProfile } from "@/lib/tasrih/client-profile";
import { canTasrihDocument } from "@/lib/tasrih/documents";
import { requireAdmin, requireUser } from "@/lib/api-auth";
import { Prisma } from "@prisma/client";
import { activeReservationStatuses, deletionConflict, protectedReservationHistory } from "@/lib/record-deletion";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";

// GET /api/clients/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const client = await db.client.findUnique({
    where: { id },
    include: {
      reservations: {
        orderBy: { startDate: "desc" },
        take: 20,
        include: { vehicle: { include: { category: true } } },
      },
    },
  });
  if (!client) {
    return NextResponse.json({ error: "Client introuvable" }, { status: 404 });
  }
  return NextResponse.json(client);
}

// PUT /api/clients/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Données client invalides." }, { status: 400 });
  const tasrihProfile = parseClientTasrihProfile(body);
  if (!tasrihProfile) return NextResponse.json({ error: "Informations Tasrih invalides." }, { status: 400 });
  if (Object.keys(tasrihProfile).length) {
    const guard = await requireUser(req);
    if (!guard.ok) return guard.response;
    if (!canTasrihDocument(guard.user.role, "upload")) return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }
  const client = await db.client.update({
    where: { id },
    data: {
      ...tasrihProfile,
      ...(body.type && { type: body.type }),
      ...(body.firstName && { firstName: body.firstName }),
      ...(body.lastName && { lastName: body.lastName }),
      ...(body.companyName !== undefined && { companyName: body.companyName || null }),
      ...(body.cin !== undefined && { cin: body.cin || null }),
      ...(body.passportNumber !== undefined && { passportNumber: body.passportNumber || null }),
      ...(body.licenseNumber !== undefined && { licenseNumber: body.licenseNumber || null }),
      ...(body.licenseIssueDate !== undefined && {
        licenseIssueDate: body.licenseIssueDate ? new Date(body.licenseIssueDate) : null,
      }),
      ...(body.licenseExpiryDate !== undefined && {
        licenseExpiryDate: body.licenseExpiryDate ? new Date(body.licenseExpiryDate) : null,
      }),
      ...(body.licenseCountry !== undefined && { licenseCountry: body.licenseCountry || "Maroc" }),
      ...(body.phone && { phone: body.phone }),
      ...(body.email !== undefined && { email: body.email || null }),
      ...(body.address !== undefined && { address: body.address || null }),
      ...(body.city !== undefined && { city: body.city || null }),
      ...(body.nationality !== undefined && { nationality: body.nationality || null }),
      ...(body.kycStatus && { kycStatus: body.kycStatus }),
      ...(body.notes !== undefined && { notes: body.notes || null }),
    },
  });
  return NextResponse.json(client);
}

// DELETE /api/clients/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const force = new URL(req.url).searchParams.get("force") === "1";

  try {
    const result = await db.$transaction(async tx => {
      const client = await tx.client.findUnique({
        where: { id },
        select: { _count: { select: { reservations: true, tasrihPreDeclarations: true, driveredInfractions: true, sinistres: true, tasrihDocuments: true } } },
      });
      if (!client) return { kind: "missing" } as const;
      const counts = client._count;
      if (counts.tasrihPreDeclarations || counts.driveredInfractions || counts.sinistres || counts.tasrihDocuments) {
        return { kind: "protected" } as const;
      }
      if (counts.reservations > 0) {
        const blocking = await tx.reservation.findFirst({
          where: { clientId: id, OR: [
            { status: { in: activeReservationStatuses } }, protectedReservationHistory,
          ] }, select: { id: true },
        });
        if (blocking) return { kind: "reservation" } as const;
        if (!force) return { kind: "linked", count: counts.reservations } as const;
        await tx.reservation.deleteMany({ where: { clientId: id } });
      }
      await tx.client.delete({ where: { id } });
      return { kind: "deleted" } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.kind === "missing") return NextResponse.json({ error: "Client introuvable." }, { status: 404 });
    if (result.kind === "protected") return NextResponse.json({
      error: "Ce client est lié à un sinistre, une infraction ou un dossier Tasrih. Aucun dossier n’a été supprimé.",
    }, { status: 409 });
    if (result.kind === "reservation") return NextResponse.json({
      error: "Ce client a une réservation active ou un dossier de location avec historique à conserver. Aucun dossier n’a été supprimé.",
    }, { status: 409 });
    if (result.kind === "linked") return NextResponse.json({
      error: `Ce client a ${result.count} réservation(s) ancienne(s). Leur suppression est définitive.`,
      code: "LINKED_RECORDS",
    }, { status: 409 });
    await logAction({ action: "delete", entity: "client", entityId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    const response = deletionConflict(error);
    if (response) return response;
    throw error;
  }
}

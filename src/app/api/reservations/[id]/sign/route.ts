import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

// POST /api/reservations/[id]/sign — Enregistrer les signatures électroniques du contrat
// Body: { clientSignature?: string, ownerSignature?: string }
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await req.json();

  if (!body.clientSignature && !body.ownerSignature) {
    await logAction({ action: "sign", entity: "contract", entityId: id, details: "Contrat signé électroniquement" });
  return NextResponse.json({ error: "Au moins une signature est requise" }, { status: 400 });
  }

  const reservation = await db.reservation.findUnique({ where: { id } });
  if (!reservation) {
    await logAction({ action: "sign", entity: "contract", entityId: id, details: "Contrat signé électroniquement" });
  return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  // Construire l'update selon ce qui est fourni
  const updateData: any = {};
  if (body.clientSignature !== undefined) {
    updateData.clientSignature = body.clientSignature || null;
    updateData.signedAt = body.clientSignature ? new Date() : null;
  }
  if (body.ownerSignature !== undefined) {
    updateData.ownerSignature = body.ownerSignature || null;
    updateData.ownerSignedAt = body.ownerSignature ? new Date() : null;
  }

  const updated = await db.reservation.update({
    where: { id },
    data: updateData,
  });

  await logAction({ action: "sign", entity: "contract", entityId: id, details: "Contrat signé électroniquement" });
  return NextResponse.json({
    ok: true,
    signedAt: updated.signedAt,
    ownerSignedAt: updated.ownerSignedAt,
  });
}

// DELETE /api/reservations/[id]/sign — Supprimer les signatures
// Query: ?type=client|owner|all
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "all";

  const updateData: any = {};
  if (type === "client" || type === "all") {
    updateData.clientSignature = null;
    updateData.signedAt = null;
  }
  if (type === "owner" || type === "all") {
    updateData.ownerSignature = null;
    updateData.ownerSignedAt = null;
  }

  await db.reservation.update({ where: { id }, data: updateData });
  await logAction({ action: "sign", entity: "contract", entityId: id, details: "Contrat signé électroniquement" });
  return NextResponse.json({ ok: true });
}

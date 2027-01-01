import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { logAction } from "@/lib/audit";

export function deletionConflict(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;
  if (error.code === "P2025") return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
  if (error.code === "P2003" || error.code === "P2034") {
    return NextResponse.json({
      error: "Le dossier ou ses liens ont changé. Actualisez la page avant de réessayer.",
    }, { status: 409 });
  }
  return null;
}

export const activeReservationStatuses = ["pending", "confirmed", "active"];

export const protectedReservationHistory: Prisma.ReservationWhereInput = {
  OR: [
    { signedAt: { not: null } }, { ownerSignedAt: { not: null } },
    { clientSignature: { not: null } }, { ownerSignature: { not: null } },
    { paidAmount: { gt: 0 } }, { invoices: { some: {} } },
    { sinistres: { some: {} } }, { infractions: { some: {} } },
    { tasrihPreDeclarations: { some: {} } }, { tasrihDocuments: { some: {} } },
    { rentalPayments: { some: {} } }, { inspections: { some: {} } },
  ],
};

export async function deleteDraft(
  entity: string, id: string, remove: () => Promise<{ count: number }>, exists: () => Promise<unknown>,
) {
  try {
    if ((await remove()).count === 0) {
      return await exists()
        ? NextResponse.json({ error: "Seul un brouillon sans paiement, transmission ni pièce jointe peut être supprimé." }, { status: 409 })
        : NextResponse.json({ error: "Dossier introuvable." }, { status: 404 });
    }
    await logAction({ action: "delete", entity, entityId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    const response = deletionConflict(error);
    if (response) return response;
    throw error;
  }
}

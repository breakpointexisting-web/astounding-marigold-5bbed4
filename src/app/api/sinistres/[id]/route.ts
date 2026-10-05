import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;

  const record = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    include: {
      vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true } },
      reservation: { select: { id: true, reference: true } },
      client: { select: { id: true, firstName: true, lastName: true, phone: true } },
      assureur: true,
      policeAssurance: true,
      parties: { orderBy: { createdAt: "asc" } },
      documents: { select: { id: true, typeDocument: true, nomFichier: true, mimeType: true, createdAt: true } },
      historique: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!record) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });
  return NextResponse.json(record);
}

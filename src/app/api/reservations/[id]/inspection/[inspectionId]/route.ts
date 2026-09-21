import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/reservations/[id]/inspection/[inspectionId]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; inspectionId: string }> }
) {
  const { inspectionId } = await params;
  const inspection = await db.inspection.findUnique({
    where: { id: inspectionId },
    include: {
      reservation: {
        include: {
          vehicle: { include: { category: true } },
          client: true,
        },
      },
    },
  });
  if (!inspection) {
    return NextResponse.json({ error: "État des lieux introuvable" }, { status: 404 });
  }
  return NextResponse.json(inspection);
}

// DELETE /api/reservations/[id]/inspection/[inspectionId]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; inspectionId: string }> }
) {
  const { inspectionId } = await params;
  await db.inspection.delete({ where: { id: inspectionId } });
  return NextResponse.json({ success: true });
}

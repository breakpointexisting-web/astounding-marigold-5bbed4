import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/clients/blacklisted — Liste des clients sur liste noire
export async function GET() {
  const clients = await db.client.findMany({
    where: { blacklisted: true },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { reservations: true } },
    },
  });

  return NextResponse.json(clients);
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// PUT /api/clients/[id]/blacklist — Ajouter/Retirer de la liste noire
// Body: { blacklisted: boolean, reason?: string }
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  const client = await db.client.update({
    where: { id },
    data: {
      blacklisted: !!body.blacklisted,
      blacklistReason: body.blacklisted ? (body.reason || "Non précisé") : null,
    },
  });

  return NextResponse.json(client);
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const [vehicles, assureurs] = await Promise.all([
    db.vehicle.findMany({ select: { id: true, plate: true, brand: true, model: true }, orderBy: { plate: "asc" } }),
    db.assureur.findMany({ where: { agencyId: guard.user.agency, actif: true }, select: { id: true, nom: true, nomAr: true }, orderBy: { nom: "asc" } }),
  ]);
  return NextResponse.json({ vehicles, assureurs });
}

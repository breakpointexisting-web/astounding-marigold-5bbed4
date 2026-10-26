import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { getAgencySettings } from "@/lib/agency";

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const [vehicles, assureurs, settings] = await Promise.all([
    db.vehicle.findMany({ select: { id: true, plate: true, brand: true, model: true }, orderBy: { plate: "asc" } }),
    db.assureur.findMany({ where: { agencyId: guard.user.agency, actif: true }, select: { id: true, nom: true, nomAr: true }, orderBy: { nom: "asc" } }),
    // En-tête de l'agence : l'assistant de déclaration (phase 2) en a besoin
    // pour composer le message à l'assureur. /api/settings est réservé aux
    // administrateurs, or un agent doit pouvoir déclarer un sinistre.
    getAgencySettings().catch(() => null),
  ]);
  const agence = settings
    ? { nom: settings.name, ville: settings.city, adresse: settings.address, telephone: settings.phone, email: settings.email, ice: settings.ice }
    : null;
  return NextResponse.json({ vehicles, assureurs, agence });
}

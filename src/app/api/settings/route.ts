import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { notifySitePublic } from "@/lib/site-revalidate";
import { requireAdmin } from "@/lib/api-auth";

// GET /api/settings — Récupérer les paramètres de l'agence
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  let settings = await db.agencySettings.findUnique({ where: { id: "singleton" } });
  if (!settings) {
    settings = await db.agencySettings.create({ data: { id: "singleton" } });
  }
  return NextResponse.json(settings);
}

// PUT /api/settings — Mettre à jour les paramètres
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const body = await req.json();
  let settings = await db.agencySettings.findUnique({ where: { id: "singleton" } });
  if (!settings) {
    settings = await db.agencySettings.create({ data: { id: "singleton" } });
  }
  const updated = await db.agencySettings.update({
    where: { id: "singleton" },
    data: {
      ...(body.name !== undefined && { name: body.name }),
      ...(body.address !== undefined && { address: body.address }),
      ...(body.city !== undefined && { city: body.city }),
      ...(body.phone !== undefined && { phone: body.phone }),
      ...(body.email !== undefined && { email: body.email }),
      ...(body.ice !== undefined && { ice: body.ice }),
      ...(body.ifNumber !== undefined && { ifNumber: body.ifNumber }),
      ...(body.patente !== undefined && { patente: body.patente }),
      ...(body.rc !== undefined && { rc: body.rc }),
      ...(body.logoUrl !== undefined && { logoUrl: body.logoUrl || null }),
      ...(body.tvaRate !== undefined && { tvaRate: parseFloat(body.tvaRate) }),
    },
  });
  await logAction({ action: "update", entity: "settings", details: "Paramètres agence modifiés" });
  notifySitePublic("settings.update");
  return NextResponse.json(updated);
}

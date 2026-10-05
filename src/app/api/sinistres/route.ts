import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const statut = req.nextUrl.searchParams.get("statut");
  const vehicleId = req.nextUrl.searchParams.get("vehicleId");
  const assureurId = req.nextUrl.searchParams.get("assureurId");
  const du = req.nextUrl.searchParams.get("du");
  const au = req.nextUrl.searchParams.get("au");

  const records = await db.sinistre.findMany({
    where: {
      agencyId: guard.user.agency,
      ...(statut && statut !== "all" ? { statut } : {}),
      ...(vehicleId && vehicleId !== "all" ? { vehicleId } : {}),
      ...(assureurId && assureurId !== "all" ? { assureurId } : {}),
      ...(du || au ? { dateHeure: { ...(du ? { gte: new Date(`${du}T00:00:00`) } : {}), ...(au ? { lte: new Date(`${au}T23:59:59.999`) } : {}) } } : {}),
      ...(q ? { OR: [
        { reference: { contains: q, mode: "insensitive" } },
        { ville: { contains: q, mode: "insensitive" } },
        { numeroDossierAssureur: { contains: q, mode: "insensitive" } },
        { conducteurNom: { contains: q, mode: "insensitive" } },
        { vehicle: { plate: { contains: q, mode: "insensitive" } } },
      ] } : {}),
    },
    include: {
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      assureur: { select: { id: true, nom: true, nomAr: true } },
      client: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { documents: true, parties: true } },
    },
    orderBy: { dateHeure: "desc" },
  });
  return NextResponse.json(records);
}

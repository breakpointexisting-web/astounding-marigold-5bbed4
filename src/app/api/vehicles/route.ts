import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db, vehicleAgencyReadOptions } from "@/lib/db";
import { normalizeVehicleImageUrl } from "@/lib/vehicle-image";
import { notifySitePublic } from "@/lib/site-revalidate";
import { agencyAssignment, FleetAgencyError, recordAgency } from "@/lib/finance/fleet";
import { requireUser } from "@/lib/api-auth";
import { canModify } from "@/lib/permissions";
import { parseOptionalInt } from "@/lib/parse-int";

// GET /api/vehicles — Liste tous les véhicules (avec catégorie)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const categoryId = searchParams.get("categoryId");
  const search = searchParams.get("search");

  const where: any = {};
  if (status && status !== "all") where.status = status;
  if (categoryId && categoryId !== "all") where.categoryId = categoryId;
  if (search) {
    where.OR = [
      { plate: { contains: search } },
      { brand: { contains: search } },
      { model: { contains: search } },
    ];
  }

  const vehicles = await db.vehicle.findMany({
    ...await vehicleAgencyReadOptions(),
    where,
    include: {
      category: true,
      // Retour de location en cours, nécessaire à la colonne disponibilité.
      reservations: {
        where: { status: "active" },
        orderBy: { endDate: "asc" },
        take: 1,
        select: { status: true, endDate: true },
      },
    },
    orderBy: [{ brand: "asc" }, { model: "asc" }],
  });

  return NextResponse.json(vehicles);
}

// POST /api/vehicles — Création véhicule
// (la photo, elle, est envoyée séparément via POST /api/vehicles/[id]/photo —
//  plus de payload JSON géant refusé par la plateforme)
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  if (!canModify(auth.user.role,"vehicles")) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  const body = await req.json();
  const image = normalizeVehicleImageUrl(body.imageUrl);
  if (!image.ok) {
    return NextResponse.json({ error: image.error }, { status: 400 });
  }
  try {
    const assignment = agencyAssignment(body);
    const vehicle = await db.$transaction(async tx => {
    const allowed = await tx.agencyAccess.findUnique({ where: { userId_agencyId: { userId:auth.user.id, agencyId:assignment.agencyId } }, select:{agencyId:true} });
    if (!allowed) throw new FleetAgencyError(403, "Agence non autorisée.");
      const created = await tx.vehicle.create({
      omit: { agencyId: false },
      data: {
        agencyId: assignment.agencyId,
        plate: body.plate,
        brand: body.brand,
        model: body.model,
        year: parseInt(body.year),
        color: body.color || null,
        vin: body.vin || null,
        categoryId: body.categoryId,
        fuelType: body.fuelType,
        transmission: body.transmission,
        seats: parseInt(body.seats) || 5,
        doors: parseInt(body.doors) || 5,
        mileage: parseInt(body.mileage) || 0,
        status: body.status || "available",
        imageUrl: image.value,
        // Tarifs spécifiques au véhicule (null = hériter de la catégorie)
        priceDay: parseOptionalInt(body.priceDay),
        price3to6Days: parseOptionalInt(body.price3to6Days),
        price7plusDays: parseOptionalInt(body.price7plusDays),
        insuranceExpiry: body.insuranceExpiry ? new Date(body.insuranceExpiry) : null,
        technicalInspection: body.technicalInspection ? new Date(body.technicalInspection) : null,
        vignetteExpiry: body.vignetteExpiry ? new Date(body.vignetteExpiry) : null,
        purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
        purchasePrice: body.purchasePrice ? parseInt(body.purchasePrice) : null,
      },
      include: { category: true },
    });
      await recordAgency(tx, created.id, null, assignment, auth.user.id);
      return created;
    });
    await logAction({ action: "create", entity: "vehicle", entityId: vehicle.id, entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` });
    notifySitePublic("vehicle.create");
    return NextResponse.json(vehicle, { status: 201 });
  } catch (e) {
    if (e instanceof FleetAgencyError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2010") return NextResponse.json({ error: "Rattachement impossible. Vérifiez la période et les accès." }, { status: 409 });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Un véhicule avec cette immatriculation existe déjà." },
        { status: 409 },
      );
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      return NextResponse.json(
        { error: "Catégorie introuvable. Rafraîchissez la page puis réessayez." },
        { status: 400 },
      );
    }
    throw e;
  }
}

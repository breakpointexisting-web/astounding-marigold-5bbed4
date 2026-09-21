import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizeVehicleImageUrl } from "@/lib/vehicle-image";
import { notifySitePublic } from "@/lib/site-revalidate";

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
    where,
    include: {
      category: true,
    },
    orderBy: [{ brand: "asc" }, { model: "asc" }],
  });

  return NextResponse.json(vehicles);
}

// POST /api/vehicles — Création véhicule
export async function POST(req: NextRequest) {
  const body = await req.json();
  const image = normalizeVehicleImageUrl(body.imageUrl);
  if (!image.ok) {
    return NextResponse.json({ error: image.error }, { status: 400 });
  }
  const vehicle = await db.vehicle.create({
    data: {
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
      insuranceExpiry: body.insuranceExpiry ? new Date(body.insuranceExpiry) : null,
      technicalInspection: body.technicalInspection ? new Date(body.technicalInspection) : null,
      vignetteExpiry: body.vignetteExpiry ? new Date(body.vignetteExpiry) : null,
      purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
      purchasePrice: body.purchasePrice ? parseInt(body.purchasePrice) : null,
    },
    include: { category: true },
  });
  await logAction({ action: "create", entity: "vehicle", entityId: vehicle.id, entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` });
  notifySitePublic("vehicle.create");
  return NextResponse.json(vehicle, { status: 201 });
}

import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizeVehicleImageUrl } from "@/lib/vehicle-image";
import { notifySitePublic } from "@/lib/site-revalidate";

// GET /api/vehicles/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const vehicle = await db.vehicle.findUnique({
    where: { id },
    include: {
      category: true,
      reservations: {
        orderBy: { startDate: "desc" },
        take: 10,
        include: { client: true },
      },
      maintenanceRecords: {
        orderBy: { scheduledDate: "desc" },
        take: 10,
      },
    },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }
  return NextResponse.json(vehicle);
}

// PUT /api/vehicles/[id]
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();
  // `imageUrl` absent = photo inchangée (évite de ré-envoyer d'énormes data URLs
  // hérités quand on modifie un autre champ) ; `""` = photo retirée.
  let imageUrlUpdate: { imageUrl?: string | null } = {};
  if (body.imageUrl !== undefined) {
    const image = normalizeVehicleImageUrl(body.imageUrl);
    if (!image.ok) {
      return NextResponse.json({ error: image.error }, { status: 400 });
    }
    imageUrlUpdate = { imageUrl: image.value };
  }
  const vehicle = await db.vehicle.update({
    where: { id },
    data: {
      ...(body.plate && { plate: body.plate }),
      ...(body.brand && { brand: body.brand }),
      ...(body.model && { model: body.model }),
      ...(body.year && { year: parseInt(body.year) }),
      ...(body.color !== undefined && { color: body.color || null }),
      ...(body.vin !== undefined && { vin: body.vin || null }),
      ...(body.categoryId && { categoryId: body.categoryId }),
      ...(body.fuelType && { fuelType: body.fuelType }),
      ...(body.transmission && { transmission: body.transmission }),
      ...(body.seats && { seats: parseInt(body.seats) }),
      ...(body.doors && { doors: parseInt(body.doors) }),
      ...(body.mileage !== undefined && { mileage: parseInt(body.mileage) || 0 }),
      ...(body.status && { status: body.status }),
      ...imageUrlUpdate,
      ...(body.insuranceExpiry !== undefined && {
        insuranceExpiry: body.insuranceExpiry ? new Date(body.insuranceExpiry) : null,
      }),
      ...(body.technicalInspection !== undefined && {
        technicalInspection: body.technicalInspection ? new Date(body.technicalInspection) : null,
      }),
      ...(body.vignetteExpiry !== undefined && {
        vignetteExpiry: body.vignetteExpiry ? new Date(body.vignetteExpiry) : null,
      }),
      ...(body.hasAdBlue !== undefined && { hasAdBlue: body.hasAdBlue === true || body.hasAdBlue === "true" }),
      ...(body.lastAdBlueFillMileage !== undefined && {
        lastAdBlueFillMileage: body.lastAdBlueFillMileage ? parseInt(body.lastAdBlueFillMileage) : null,
      }),
      ...(body.nextAdBlueMileage !== undefined && {
        nextAdBlueMileage: body.nextAdBlueMileage ? parseInt(body.nextAdBlueMileage) : null,
      }),
      ...(body.adBlueIntervalKm !== undefined && {
        adBlueIntervalKm: body.adBlueIntervalKm ? parseInt(body.adBlueIntervalKm) : null,
      }),
      ...(body.purchaseDate !== undefined && {
        purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
      }),
      ...(body.purchasePrice !== undefined && {
        purchasePrice: body.purchasePrice ? parseInt(body.purchasePrice) : null,
      }),
    },
    include: { category: true },
  });
  notifySitePublic("vehicle.update");
  return NextResponse.json(vehicle);
}

// DELETE /api/vehicles/[id]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await logAction({ action: "delete", entity: "vehicle", entityId: id, details: "Véhicule supprimé" });
  await db.vehicle.delete({ where: { id } });
  notifySitePublic("vehicle.delete");
  return NextResponse.json({ success: true });
}

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db, vehicleAgencyReadOptions } from "@/lib/db";
import { normalizeVehicleImageUrl } from "@/lib/vehicle-image";
import { notifySitePublic } from "@/lib/site-revalidate";
import { agencyAssignment, FleetAgencyError, recordAgency } from "@/lib/finance/fleet";
import { requireAdmin } from "@/lib/api-auth";
import { parseOptionalInt } from "@/lib/parse-int";

// GET /api/vehicles/[id]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const vehicle = await db.vehicle.findUnique({
    ...await vehicleAgencyReadOptions(),
    where: { id },
    include: {
      category: true,
      // Historique de location : seuls les champs affichés sont chargés
      // (le client complet n'est pas nécessaire ici).
      reservations: {
        orderBy: { startDate: "desc" },
        take: 10,
        include: {
          client: {
            select: { firstName: true, lastName: true, companyName: true },
          },
        },
      },
      maintenanceRecords: {
        orderBy: { scheduledDate: "desc" },
        take: 10,
      },
      credit: { select: { id: true } },
      _count: { select: { reservations: true, maintenanceRecords: true, expenses: true, rentalPayments: true } },
    },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }
  return NextResponse.json(vehicle);
}

// PUT /api/vehicles/[id] — Modification complète et flexible.
// Chaque champ transmis est appliqué ; un champ absent = inchangé ;
// une chaîne vide / null pour un champ facultatif = remis à zéro.
// La photo passe par POST /api/vehicles/[id]/photo (ou imageUrl: "" ici pour la retirer).
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json();

  // `imageUrl` absent = photo inchangée ; `""` = photo retirée.
  let imageUrlUpdate: { imageUrl?: string | null } = {};
  if (body.imageUrl !== undefined) {
    const image = normalizeVehicleImageUrl(body.imageUrl);
    if (!image.ok) {
      return NextResponse.json({ error: image.error }, { status: 400 });
    }
    imageUrlUpdate = { imageUrl: image.value };
  }

  try {
    const assignment = body.agencyId !== undefined ? agencyAssignment(body) : null;
    const auth = assignment ? await requireAdmin(req) : null;
    if (auth && !auth.ok) return auth.response;
    const vehicle = await db.$transaction(async tx => {
      if (assignment && auth?.ok) {
        const [previous] = await tx.$queryRaw<{ agencyId: string | null }[]>`
          SELECT "agencyId" FROM public."Vehicle" WHERE id=${id} FOR UPDATE
        `;
        if (!previous) throw new FleetAgencyError(404, "Véhicule introuvable.");
        await recordAgency(tx, id, previous.agencyId, assignment, auth.user.id);
      }
    return tx.vehicle.update({
      ...(assignment && { omit: { agencyId: false } }),
      where: { id },
      data: {
        ...(assignment && { agencyId: assignment.agencyId }),
        ...(body.plate !== undefined && { plate: body.plate }),
        ...(body.brand !== undefined && { brand: body.brand }),
        ...(body.model !== undefined && { model: body.model }),
        ...(body.year !== undefined && { year: parseInt(body.year) }),
        ...(body.color !== undefined && { color: body.color || null }),
        ...(body.vin !== undefined && { vin: body.vin || null }),
        ...(body.categoryId !== undefined && { categoryId: body.categoryId }),
        ...(body.fuelType !== undefined && { fuelType: body.fuelType }),
        ...(body.transmission !== undefined && { transmission: body.transmission }),
        ...(body.seats !== undefined && { seats: parseInt(body.seats) }),
        ...(body.doors !== undefined && { doors: parseInt(body.doors) }),
        ...(body.mileage !== undefined && { mileage: parseInt(body.mileage) || 0 }),
        ...(body.status !== undefined && { status: body.status }),
        // Tarifs spécifiques : présents dans le body = appliqués
        // ("" ou null → revenir au tarif de la catégorie).
        ...(body.priceDay !== undefined && { priceDay: parseOptionalInt(body.priceDay) }),
        ...(body.price3to6Days !== undefined && { price3to6Days: parseOptionalInt(body.price3to6Days) }),
        ...(body.price7plusDays !== undefined && { price7plusDays: parseOptionalInt(body.price7plusDays) }),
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
    });
    await logAction({ action: "update", entity: "vehicle", entityId: id, entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` });
    notifySitePublic("vehicle.update");
    return NextResponse.json(vehicle);
  } catch (e) {
    if (e instanceof FleetAgencyError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2010") return NextResponse.json({ error: "Rattachement impossible. Vérifiez la période et les accès." }, { status: 409 });
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return NextResponse.json(
        { error: "Un autre véhicule utilise déjà cette immatriculation." },
        { status: 409 },
      );
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
    }
    throw e;
  }
}

// DELETE /api/vehicles/[id]
//
// Un véhicule lié à des réservations / maintenances / dépenses ne peut pas être
// supprimé directement (contraintes FK). Sans `?force=1` on renvoie 409 avec le
// décompte : l'interface affiche alors une confirmation explicite. Avec
// `?force=1`, l'historique lié est supprimé avec le véhicule (transaction).
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const force = searchParams.get("force") === "1" || searchParams.get("force") === "true";

  const vehicle = await db.vehicle.findUnique({
    where: { id },
    select: {
      id: true, agencyId: true, brand: true, model: true, plate: true,
      credit: { select: { id: true } },
      _count: { select: { reservations: true, maintenanceRecords: true, expenses: true, rentalPayments: true } },
    },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }

  if (vehicle.agencyId) return NextResponse.json({
    error: "Véhicule rattaché à une agence : utilisez la sortie de flotte pour conserver son historique.",
  }, { status: 409 });
  const { reservations, maintenanceRecords, expenses } = vehicle._count;
  const financialRecords = vehicle._count.rentalPayments + (vehicle.credit ? 1 : 0);
  const linked = reservations + maintenanceRecords + expenses + financialRecords;

  if (linked > 0 && !force) {
    return NextResponse.json(
      {
        error:
          "Ce véhicule est lié à un historique. Supprimez-le définitivement avec son historique ?",
        code: "LINKED_RECORDS",
        counts: { reservations, maintenanceRecords, expenses, financialRecords },
      },
      { status: 409 },
    );
  }

  try {
    await db.$transaction(async (tx) => {
      if (reservations > 0) {
        // Les inspections sont supprimées en cascade avec leur réservation ;
        // les factures liées sont détachées (reservationId → null).
        await tx.inspection.deleteMany({
          where: { reservation: { vehicleId: id } },
        });
        await tx.invoice.updateMany({
          where: { reservation: { vehicleId: id } },
          data: { reservationId: null },
        });
        await tx.reservation.deleteMany({ where: { vehicleId: id } });
      }
      if (maintenanceRecords > 0) {
        await tx.maintenanceRecord.deleteMany({ where: { vehicleId: id } });
      }
      // Les dépenses sont supprimées en cascade par la FK (onDelete: Cascade).
      await tx.vehicle.delete({ where: { id } });
    });
    await logAction({
      action: "delete",
      entity: "vehicle",
      entityId: id,
      entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
      details: linked > 0
        ? `Véhicule supprimé avec son historique (${reservations} réservation(s), ${maintenanceRecords} maintenance(s), ${expenses} dépense(s), ${financialRecords} élément(s) financier(s))`
        : "Véhicule supprimé",
    });
    notifySitePublic("vehicle.delete");
    return NextResponse.json({ success: true });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      return NextResponse.json(
        {
          error:
            "Suppression impossible : des enregistrements liés existent encore. Réessayez avec la suppression de l'historique.",
        },
        { status: 409 },
      );
    }
    throw e;
  }
}

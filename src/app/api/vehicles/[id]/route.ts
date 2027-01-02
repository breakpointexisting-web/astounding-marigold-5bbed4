import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizeVehicleImageUrl } from "@/lib/vehicle-image";
import { notifySitePublic } from "@/lib/site-revalidate";
import { parseOptionalInt } from "@/lib/parse-int";
import { requireAdmin } from "@/lib/api-auth";
import { activeReservationStatuses, deletionConflict, protectedReservationHistory } from "@/lib/record-deletion";

const deleteCounts = {
  reservations: true, maintenanceRecords: true, expenses: true, rentalPayments: true,
  sinistres: true, infractions: true, tasrihPreDeclarations: true, policesAssurance: true,
} as const;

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
    const vehicle = await db.vehicle.update({
      where: { id },
      data: {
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
    await logAction({ action: "update", entity: "vehicle", entityId: id, entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}` });
    notifySitePublic("vehicle.update");
    return NextResponse.json(vehicle);
  } catch (e) {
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
// Sans confirmation, renvoie le décompte de l'historique supprimable.
// Le mode force ne contourne pas les dossiers protégés.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdmin(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const forceValue = new URL(req.url).searchParams.get("force");
  const force = forceValue === "1" || forceValue === "true";
  try {
    const result = await db.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({
        where: { id },
        select: {
          id: true, brand: true, model: true, plate: true,
          credit: { select: { id: true } },
          _count: { select: deleteCounts },
        },
      });
      if (!vehicle) return { kind: "missing" } as const;
      const { reservations, maintenanceRecords, expenses, rentalPayments, sinistres, infractions, tasrihPreDeclarations, policesAssurance } = vehicle._count;
      const financialRecords = rentalPayments + Number(Boolean(vehicle.credit));
      const counts = { reservations, maintenanceRecords, expenses, financialRecords };
      // Keep independent dossiers intact, including a dossier attached to a
      // reservation whose vehicle was subsequently changed.
      const reservationLinks = reservations > 0 && await tx.reservation.findFirst({
        where: { vehicleId: id, OR: [{ status: { in: activeReservationStatuses } }, protectedReservationHistory] },
        select: { id: true },
      });
      if (sinistres || infractions || tasrihPreDeclarations || policesAssurance || financialRecords || reservationLinks) {
        const blockers = [
          ...(sinistres ? [`${sinistres} sinistre(s)`] : []),
          ...(infractions ? [`${infractions} infraction(s)`] : []),
          ...(tasrihPreDeclarations ? [`${tasrihPreDeclarations} déclaration(s) Tasrih`] : []),
          ...(policesAssurance ? [`${policesAssurance} police(s) d’assurance`] : []),
          ...(financialRecords ? ["crédit ou encaissements liés"] : []),
          ...(reservationLinks ? ["réservation active ou avec historique à conserver"] : []),
        ];
        return { kind: "protected", blockers } as const;
      }
      const linked = Object.values(counts).some(count => count > 0);
      if (linked && !force) return { kind: "linked", counts } as const;
      if (reservations > 0) {
        await tx.reservation.deleteMany({ where: { vehicleId: id } });
      }
      if (maintenanceRecords > 0) await tx.maintenanceRecord.deleteMany({ where: { vehicleId: id } });
      await tx.vehicle.delete({ where: { id } });
      return { kind: "deleted", vehicle, linked } as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if (result.kind === "missing") return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });
    if (result.kind === "protected") return NextResponse.json({
      error: `Véhicule lié à des dossiers à conserver : ${result.blockers.join(", ")}. Aucun dossier n’a été supprimé.`,
      code: "PROTECTED_RECORDS",
    }, { status: 409 });
    if (result.kind === "linked") return NextResponse.json({
      error: "Ce véhicule est lié à un historique. Confirmez sa suppression avec cet historique.",
      code: "LINKED_RECORDS", counts: result.counts,
    }, { status: 409 });

    const { vehicle, linked } = result;
    await logAction({
      action: "delete", entity: "vehicle", entityId: id,
      entityLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
      details: linked ? "Véhicule supprimé avec son historique" : "Véhicule supprimé",
    });
    notifySitePublic("vehicle.delete");
    return NextResponse.json({ success: true });
  } catch (error) {
    const response = deletionConflict(error);
    if (response) return response;
    throw error;
  }
}

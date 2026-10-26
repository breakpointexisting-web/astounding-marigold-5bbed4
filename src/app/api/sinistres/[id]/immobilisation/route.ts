import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { STATUTS_RESERVATION_A_SURVEILLER } from "@/lib/sinistres/immobilisation";

function lireDate(value: unknown, finDeJour = false): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const suffix = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? finDeJour ? "T23:59:59.999Z" : "T00:00:00.000Z"
    : "";
  const date = new Date(`${value}${suffix}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function reservationsImpactees(vehicleId: string, debut: Date, fin: Date | null) {
  return db.reservation.findMany({
    where: {
      vehicleId,
      status: { in: [...STATUTS_RESERVATION_A_SURVEILLER] },
      endDate: { gte: debut },
      ...(fin ? { startDate: { lte: fin } } : {}),
    },
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      status: true,
      client: { select: { firstName: true, lastName: true, companyName: true } },
    },
    orderBy: { startDate: "asc" },
  });
}

/** Immobilise ou remet en circulation le véhicule d'un sinistre. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const sinistre = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    select: {
      id: true,
      reference: true,
      vehicleId: true,
      dateHeure: true,
      immobilisationDebut: true,
      immobilisationFinPrevue: true,
      immobilisationFinReelle: true,
    },
  });
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  if (body.action === "liberer") {
    if (!sinistre.immobilisationDebut || sinistre.immobilisationFinReelle) {
      return NextResponse.json({ error: "Ce véhicule n'est pas immobilisé par ce sinistre." }, { status: 409 });
    }
    const finReelle = lireDate(body.finReelle, true) ?? new Date();
    if (finReelle < sinistre.immobilisationDebut) {
      return NextResponse.json({ error: "La date de remise en circulation précède l'immobilisation." }, { status: 400 });
    }

    const [autreImmobilisation, locationActive] = await Promise.all([
      db.sinistre.findFirst({
        where: {
          id: { not: id }, vehicleId: sinistre.vehicleId,
          immobilisationDebut: { not: null, lte: finReelle },
          immobilisationFinReelle: null,
        },
        select: { id: true },
      }),
      db.reservation.findFirst({
        where: { vehicleId: sinistre.vehicleId, status: "active" },
        select: { id: true },
      }),
    ]);

    const statutVehicule = autreImmobilisation ? "out_of_service" : locationActive ? "rented" : "available";
    const record = await db.$transaction(async (tx) => {
      const updated = await tx.sinistre.update({
        where: { id },
        data: { immobilisationFinReelle: finReelle },
      });
      await tx.vehicle.update({ where: { id: sinistre.vehicleId }, data: { status: statutVehicule } });
      await tx.sinistreHistorique.create({
        data: {
          agencyId: guard.user.agency,
          sinistreId: id,
          action: "Véhicule remis en circulation",
          commentaire: `Fin d'immobilisation enregistrée pour ${sinistre.reference}.`,
          actorId: guard.user.id,
        },
      });
      return updated;
    });
    return NextResponse.json({ immobilisation: record, vehicleStatus: statutVehicule, reservationsImpactees: [] });
  }

  if (body.action !== "immobiliser") {
    return NextResponse.json({ error: "Action attendue : immobiliser ou liberer." }, { status: 400 });
  }

  const debut = lireDate(body.debut) ?? sinistre.immobilisationDebut ?? sinistre.dateHeure;
  const finPrevue = body.finPrevue === null || body.finPrevue === "" ? null : lireDate(body.finPrevue, true);
  if (body.finPrevue && !finPrevue) {
    return NextResponse.json({ error: "Date de fin prévue invalide." }, { status: 400 });
  }
  if (finPrevue && finPrevue < debut) {
    return NextResponse.json({ error: "La fin prévue doit être postérieure au début." }, { status: 400 });
  }

  const impactees = await reservationsImpactees(sinistre.vehicleId, debut, finPrevue);
  const record = await db.$transaction(async (tx) => {
    const updated = await tx.sinistre.update({
      where: { id },
      data: {
        immobilisationDebut: debut,
        immobilisationFinPrevue: finPrevue,
        immobilisationFinReelle: null,
      },
    });
    await tx.vehicle.update({ where: { id: sinistre.vehicleId }, data: { status: "out_of_service" } });
    await tx.sinistreHistorique.create({
      data: {
        agencyId: guard.user.agency,
        sinistreId: id,
        action: "Véhicule immobilisé",
        commentaire: `${impactees.length} réservation(s) à vérifier.`,
        actorId: guard.user.id,
      },
    });
    return updated;
  });

  return NextResponse.json({ immobilisation: record, vehicleStatus: "out_of_service", reservationsImpactees: impactees });
}

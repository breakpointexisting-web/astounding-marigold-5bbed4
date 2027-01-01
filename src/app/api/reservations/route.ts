import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { logAction } from "@/lib/audit";
import {
  computeBookingPrice,
  dailyRateForDuration,
  effectiveVehicleRates,
  suggestedDeposit,
} from "@/lib/booking-price";
import { db } from "@/lib/db";
import { periodesSeChevauchent } from "@/lib/sinistres/immobilisation";
import { immobilisationOverlap, reservationOverlap } from "@/lib/rental-availability";
import { parseSecondDriverInput } from "@/lib/second-driver";
import { paymentAmountError } from "@/lib/reservation-payment";

/**
 * Génère une référence de réservation unique : RES-AAAA-XXXXXX.
 * Les 6 caractères hex (24 bits) rendent les collisions pratiquement
 * impossibles, y compris avec les réservations créées par le site public
 * (même table, même format). L'ancien format séquentiel (compteur + 1)
 * provoquait des doublons en cas de création simultanée ou de suppression.
 */
function generateReference(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `RES-${year}-${suffix}`;
}

/**
 * Ordres de tri acceptés par la liste.
 * Par défaut `recent` : les réservations les plus récemment **enregistrées**
 * remontent en tête (et non les départs les plus lointains), afin de voir
 * immédiatement les nouvelles arrivées.
 */
const SORT_ORDERS = {
  recent: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  start_asc: { startDate: "asc" },
  start_desc: { startDate: "desc" },
  end_asc: { endDate: "asc" },
  amount_desc: { totalTTC: "desc" },
} as const;

type SortKey = keyof typeof SORT_ORDERS;

// GET /api/reservations — Liste avec filtres
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const vehicleId = searchParams.get("vehicleId");
  const clientId = searchParams.get("clientId");
  const sort = searchParams.get("sort");

  const where: any = {};
  if (status && status !== "all") where.status = status;
  if (vehicleId) where.vehicleId = vehicleId;
  if (clientId) where.clientId = clientId;

  const orderBy = SORT_ORDERS[(sort as SortKey) ?? "recent"] ?? SORT_ORDERS.recent;

  const reservations = await db.reservation.findMany({
    where,
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
    orderBy,
  });

  // Les réservations restent intactes : on leur adjoint l'alerte du sinistre
  // pour permettre une réaffectation manuelle et traçable.
  const vehicleIds = [...new Set(reservations.map((r) => r.vehicleId))];
  const immobilisations = vehicleIds.length ? await db.sinistre.findMany({
    where: {
      vehicleId: { in: vehicleIds },
      immobilisationDebut: { not: null },
      immobilisationFinReelle: null,
    },
    select: {
      id: true, reference: true, vehicleId: true,
      immobilisationDebut: true, immobilisationFinPrevue: true,
    },
  }) : [];

  return NextResponse.json(reservations.map((reservation) => ({
    ...reservation,
    sinistreAlerts: immobilisations.filter((sinistre) =>
      sinistre.immobilisationDebut && periodesSeChevauchent(
        { debut: reservation.startDate, fin: reservation.endDate },
        { debut: sinistre.immobilisationDebut, fin: sinistre.immobilisationFinPrevue },
      )
    ),
  })));
}

// POST /api/reservations — Création. Les tarifs véhicules sont TTC :
// total = tarif journalier du palier × jours, sans ajout de TVA.
export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  // 0. Deuxième conducteur (option gratuite, un seul maximum).
  //    Validé AVANT toute lecture en base : une requête invalide ne doit
  //    jamais créer de client, de réservation ni d'écriture d'audit.
  //    Absent / null = aucun deuxième conducteur → l'ancien site reste
  //    compatible. Les erreurs sont indexées par champ
  //    (`secondDriver.firstName`, …), comme le reste de l'API.
  const secondDriver = parseSecondDriverInput(body.secondDriver);
  if (Object.keys(secondDriver.errors).length > 0) {
    return NextResponse.json(
      {
        error: "Deuxième conducteur : champs manquants ou invalides.",
        errors: secondDriver.errors,
      },
      { status: 400 }
    );
  }

  // 1. Charger le véhicule + catégorie
  const vehicle = await db.vehicle.findUnique({
    where: { id: body.vehicleId },
    include: { category: true },
  });
  if (!vehicle) {
    return NextResponse.json({ error: "Véhicule introuvable" }, { status: 404 });
  }

  // 2. Vérifier disponibilité
  const startDate = new Date(body.startDate);
  const endDate = new Date(body.endDate);
  const conflicting = await db.reservation.findFirst({
    where: {
      vehicleId: body.vehicleId,
      ...reservationOverlap(startDate, endDate),
    },
  });
  if (conflicting) {
    return NextResponse.json(
      { error: "Véhicule non disponible sur cette période", conflict: conflicting },
      { status: 409 }
    );
  }

  const immobilisation = await db.sinistre.findFirst({
    where: {
      vehicleId: body.vehicleId,
      ...immobilisationOverlap(startDate, endDate),
    },
    select: { id: true, reference: true, immobilisationDebut: true, immobilisationFinPrevue: true },
  });
  if (immobilisation) {
    return NextResponse.json(
      {
        error: `Véhicule immobilisé par le sinistre ${immobilisation.reference} sur cette période.`,
        code: "VEHICLE_IMMOBILIZED",
        immobilisation,
      },
      { status: 409 },
    );
  }

  // 3. Calcul des jours (inchangé : ceil de l'écart, min 1). Les heures
  //    de prise en charge / retour ne sont pas recalculées ici.
  const diffMs = endDate.getTime() - startDate.getTime();
  const days = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  // 4. Tarif dégressif TTC (véhicule prioritaire, sinon catégorie).
  //    Le serveur ignore tout montant envoyé par le client.
  const rates = effectiveVehicleRates(vehicle);
  const dailyPriceHT = dailyRateForDuration(rates, days);
  const { total } = computeBookingPrice(dailyPriceHT, days);
  const tvaRate = 0;
  const tvaAmount = 0;
  const subtotalHT = total;
  const totalTTC = total;
  if (body.paymentStatus === "partial" || (body.paymentStatus === "paid" && body.paidAmount != null && body.paidAmount !== "")) {
    const error = paymentAmountError(body.paymentStatus, body.paidAmount, totalTTC);
    if (error) return NextResponse.json({ error }, { status: 400 });
  }
  const depositAmount = body.depositAmount
    ? parseInt(body.depositAmount)
    : suggestedDeposit(dailyPriceHT);

  // 5. Référence auto + création (avec retry sur collision extrêmement rare)
  let reservation: Awaited<ReturnType<typeof db.reservation.create>> | undefined;
  for (let attempt = 0; attempt < 5; attempt++) {
    const reference = generateReference();
    try {
      reservation = await db.reservation.create({
        data: {
          reference,
          vehicleId: body.vehicleId,
          clientId: body.clientId,
          startDate,
          endDate,
          dailyPriceHT,
          days,
          subtotalHT,
          tvaRate,
          tvaAmount,
          totalTTC,
          depositAmount,
          status: body.status || "confirmed",
          paymentMethod: body.paymentMethod || null,
          paymentStatus: body.paymentStatus || "unpaid",
          // Le formulaire ne transmet pas de montant : choisir « payé »
          // confirme alors le règlement intégral du prix calculé côté serveur.
          paidAmount: body.paidAmount != null && body.paidAmount !== ""
            ? ["paid", "partial"].includes(body.paymentStatus) ? Number(body.paidAmount) : parseInt(body.paidAmount) || 0
            : body.paymentStatus === "paid" ? totalTTC : 0,
          mileageLimit: body.mileageLimit ? parseInt(body.mileageLimit) : null,
          options: body.options || null,
          // JSONB : null/absent → colonne NULL (aucun changement de prix).
          ...(secondDriver.driver
            ? { secondDriver: secondDriver.driver as unknown as Prisma.InputJsonValue }
            : {}),
        },
        include: {
          vehicle: { include: { category: true } },
          client: true,
        },
      });
      break;
    } catch (e) {
      // P2002 = violation de contrainte unique sur `reference` → on régénère.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        continue;
      }
      throw e;
    }
  }
  if (!reservation) {
    return NextResponse.json(
      { error: "Impossible de générer une référence unique. Réessayez." },
      { status: 500 }
    );
  }

  // Si la réservation est "active" et qu'on a un statut, on met à jour le véhicule
  if (reservation.status === "active") {
    await db.vehicle.update({
      where: { id: body.vehicleId },
      data: { status: "rented" },
    });
  }

  await logAction({ action: "create", entity: "reservation", entityId: reservation.id, entityLabel: reservation.reference });
  return NextResponse.json(reservation, { status: 201 });
}

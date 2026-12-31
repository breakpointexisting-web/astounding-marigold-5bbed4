import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import {
  canInfraction,
  canTransition,
  findMatchingContracts,
  generateInfractionReference,
  INFRACTION_STATUS_LABELS,
  INFRACTION_TYPES,
  isInfractionType,
  isInfractionStatus,
} from "@/lib/infractions";
import { infractionTypeLabel } from "@/lib/infraction-labels";

// GET /api/infractions — Liste avec filtres, recherche, tri et pagination.
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const type = searchParams.get("type");
  const minAmount = searchParams.get("minAmount");
  const maxAmount = searchParams.get("maxAmount");
  const vehicleId = searchParams.get("vehicleId");
  const driverId = searchParams.get("driverId");
  const contractRef = searchParams.get("contract");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const search = (searchParams.get("search") || "").trim();
  const sort = searchParams.get("sort") || "offenseDate";
  const dir = searchParams.get("dir") === "asc" ? "asc" : "desc";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") || "10", 10) || 10));

  const where: any = { deletedAt: null };
  if (status && status !== "all") where.status = status;
  if (type && type !== "all") {
    if (!isInfractionType(type)) return NextResponse.json({ error: "Type d'infraction invalide." }, { status: 400 });
    where.type = type;
  }
  const parseAmount = (value: string | null) => {
    if (value === null || value === "") return undefined;
    if (!/^\d+$/.test(value)) return null;
    const amount = Number(value);
    return Number.isSafeInteger(amount) && amount <= 2147483647 ? amount : null;
  };
  const min = parseAmount(minAmount);
  const max = parseAmount(maxAmount);
  if (min === null || max === null || (min !== undefined && max !== undefined && min > max)) {
    return NextResponse.json({ error: "Montant invalide." }, { status: 400 });
  }
  if (min !== undefined || max !== undefined) where.amount = { ...(min !== undefined && { gte: min }), ...(max !== undefined && { lte: max }) };
  if (vehicleId) where.vehicleId = vehicleId;
  if (driverId) where.driverClientId = driverId;
  if (contractRef) where.reservation = { is: { reference: contractRef } };
  if (from || to) {
    where.offenseDate = {};
    if (from) where.offenseDate.gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      where.offenseDate.lte = end;
    }
  }
  if (search) {
    const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
    const matchingTypes = INFRACTION_TYPES.filter(type => [type, infractionTypeLabel(type, "fr"), infractionTypeLabel(type, "ar")].some(label => normalize(label).includes(normalize(search))));
    where.OR = [
      { reference: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { vehicle: { plate: { contains: search, mode: "insensitive" } } },
      { vehicle: { brand: { contains: search, mode: "insensitive" } } },
      { vehicle: { model: { contains: search, mode: "insensitive" } } },
      { driverClient: { firstName: { contains: search, mode: "insensitive" } } },
      { driverClient: { lastName: { contains: search, mode: "insensitive" } } },
      { reservation: { reference: { contains: search, mode: "insensitive" } } },
      ...(matchingTypes.length ? [{ type: { in: matchingTypes } }] : []),
    ];
  }

  const sortable: Record<string, "offenseDate" | "amount" | "dueDate" | "status" | "reference" | "updatedAt"> = {
    offenseDate: "offenseDate",
    date: "offenseDate",
    amount: "amount",
    montant: "amount",
    dueDate: "dueDate",
    echeance: "dueDate",
    status: "status",
    reference: "reference",
    ref: "reference",
    updatedAt: "updatedAt",
  };
  const orderBy: any = searchParams.get("group") === "type"
    ? [{ type: "asc" }, { [sortable[sort] || "offenseDate"]: dir }, { id: "asc" }]
    : { [sortable[sort] || "offenseDate"]: dir };

  const [total, items] = await Promise.all([
    db.infraction.count({ where }),
    db.infraction.findMany({
      where,
      include: {
        vehicle: { select: { id: true, brand: true, model: true, plate: true, year: true } },
        driverClient: {
          select: { id: true, type: true, firstName: true, lastName: true, companyName: true, phone: true, cin: true },
        },
        reservation: { select: { id: true, reference: true } },
        tasrihDeclaration: { select: { id: true, status: true, declaredAt: true, reference: true } },
        // Phase 3 — comptage des pièces ACTIVES (TasrihDocument) ; plus
        // aucune lecture de InfractionDocument (historique, purgé à part).
        _count: { select: { tasrihDocuments: { where: { deletedAt: null } } } },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  // Dernière action par dossier (journal d'audit existant) — une seule requête.
  const ids = items.map((i) => i.id);
  const lastActions = new Map<string, { action: string; at: Date; label: string }>();
  if (ids.length > 0) {
    const logs = await db.auditLog.findMany({
      where: { entity: "infraction", entityId: { in: ids } },
      orderBy: { createdAt: "desc" },
      select: { entityId: true, action: true, details: true, createdAt: true },
    });
    for (const log of logs) {
      if (log.entityId && !lastActions.has(log.entityId)) {
        lastActions.set(log.entityId, {
          action: log.action,
          at: log.createdAt,
          label: log.details || log.action,
        });
      }
    }
  }

  return NextResponse.json({
    items: items.map((i) => ({
      ...i,
      lastAction: lastActions.get(i.id) || null,
    })),
    total,
    page,
    pageSize,
  });
}

// POST /api/infractions — Création d'un dossier d'infraction.
export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canInfraction(guard.user.role, "create")) {
    return NextResponse.json({ error: "Vous n'êtes pas autorisé à créer une infraction." }, { status: 403 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const {
    type,
    description,
    offenseDate,
    offenseLocation,
    amount,
    dueDate,
    notes,
    vehicleId,
    driverClientId,
    reservationId,
  } = body || {};

  if (!type || !isInfractionType(type)) {
    return NextResponse.json({ error: "Type d'infraction invalide." }, { status: 400 });
  }
  if (!offenseDate || Number.isNaN(new Date(offenseDate).getTime())) {
    return NextResponse.json({ error: "Date de l'infraction requise." }, { status: 400 });
  }
  const amountInt = Number(amount);
  if (!Number.isFinite(amountInt) || amountInt < 0) {
    return NextResponse.json({ error: "Montant invalide." }, { status: 400 });
  }
  if (!vehicleId) {
    return NextResponse.json({ error: "Véhicule requis." }, { status: 400 });
  }

  const vehicle = await db.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, brand: true, model: true, plate: true },
  });
  if (!vehicle) return NextResponse.json({ error: "Véhicule introuvable." }, { status: 404 });

  if (driverClientId) {
    const driver = await db.client.findUnique({ where: { id: driverClientId }, select: { id: true } });
    if (!driver) return NextResponse.json({ error: "Conducteur introuvable." }, { status: 404 });
  }

  // Détection du contrat (règle : AUCUNE auto-attribution si plusieurs
  // correspondances — l'utilisateur confirmera manuellement).
  let finalReservationId: string | null = reservationId || null;
  let contractMatches: any[] = [];
  if (!finalReservationId) {
    const reservations = await db.reservation.findMany({
      where: { vehicleId },
      select: { id: true, reference: true, startDate: true, endDate: true },
    });
    const match = findMatchingContracts(reservations, new Date(offenseDate));
    contractMatches = match.candidates;
    finalReservationId = match.single; // null si 0 ou plusieurs
  } else {
    const res = await db.reservation.findFirst({
      where: { id: reservationId, vehicleId },
      select: { id: true },
    });
    if (!res) {
      return NextResponse.json({ error: "Contrat introuvable pour ce véhicule." }, { status: 400 });
    }
  }

  const initialStatus = isInfractionStatus(body.status) ? body.status : "NEW";
  if (!canTransition("NEW", initialStatus) && initialStatus !== "NEW") {
    return NextResponse.json({ error: "Statut initial invalide." }, { status: 400 });
  }

  let reference = "";
  try {
    // La contrainte unique en base reste la garantie finale (collision quasi
    // impossible : suffixe hex 24 bits).
    for (let attempt = 0; attempt < 3; attempt++) {
      reference = generateInfractionReference();
      const existing = await db.infraction.findUnique({ where: { reference }, select: { id: true } });
      if (!existing) break;
    }
    const infraction = await db.infraction.create({
      data: {
        reference,
        status: initialStatus,
        type,
        description: description || null,
        offenseDate: new Date(offenseDate),
        offenseLocation: offenseLocation || null,
        amount: amountInt,
        dueDate: dueDate ? new Date(dueDate) : null,
        notes: notes || null,
        vehicleId,
        driverClientId: driverClientId || null,
        reservationId: finalReservationId,
      },
      include: {
        vehicle: { select: { id: true, brand: true, model: true, plate: true, year: true } },
        driverClient: {
          select: { id: true, type: true, firstName: true, lastName: true, companyName: true, phone: true, cin: true },
        },
        reservation: { select: { id: true, reference: true } },
      },
    });

    await logAction({
      action: "create",
      entity: "infraction",
      entityId: infraction.id,
      entityLabel: infraction.reference,
      details: `Création ${INFRACTION_STATUS_LABELS[initialStatus]} — ${vehicle.plate}${
        contractMatches.length > 1 ? " — contrat à confirmer" : finalReservationId ? " — contrat rattaché" : ""
      }`,
    });

    return NextResponse.json(
      {
        infraction,
        // « Correspondance à confirmer » : plusieurs contrats recouvrent la
        // date → l'utilisateur doit choisir.
        contractConfirmationRequired: contractMatches.length > 1 ? contractMatches : null,
      },
      { status: 201 }
    );
  } catch (e: any) {
    if (e?.code === "P2002") {
      return NextResponse.json({ error: "Référence en double, réessayez." }, { status: 409 });
    }
    console.error("Infraction create error:", e);
    return NextResponse.json({ error: "Erreur lors de la création." }, { status: 500 });
  }
}

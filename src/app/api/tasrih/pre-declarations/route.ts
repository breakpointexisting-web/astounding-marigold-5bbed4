import { clientTasrihSelect } from "@/lib/tasrih/client-profile";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  buildSnapshot,
  canPreDeclaration,
  countByStatus,
  isPreDeclarationStatus,
  needsAttention,
  periodNeedsPortalUpdate,
  PRE_DECLARATION_STATUS_LABELS,
} from "@/lib/tasrih/pre-declaration";

const RESERVATION_INCLUDE = {
  vehicle: {
    select: {
      id: true,
      brand: true,
      model: true,
      plate: true,
      // Phase 2 : plaque au format du portail (repli sur `plate` si absents).
      plateNumber: true,
      plateLetterAr: true,
      plateWilaya: true,
    },
  },
  client: {
    select: {
      id: true,
      type: true,
      firstName: true,
      lastName: true,
      companyName: true,
      cin: true,
      passportNumber: true,
      ...clientTasrihSelect,
      email: true,
      phone: true,
      address: true,
      city: true,
    },
  },
} as const;

const DECLARATION_INCLUDE = {
  reservation: {
    select: { id: true, reference: true, startDate: true, endDate: true, status: true },
  },
  vehicle: {
    select: {
      id: true,
      brand: true,
      model: true,
      plate: true,
      // Phase 2 : plaque au format du portail (repli sur `plate` si absents).
      plateNumber: true,
      plateLetterAr: true,
      plateWilaya: true,
    },
  },
  client: {
    select: { id: true, type: true, firstName: true, lastName: true, companyName: true, email: true, phone: true },
  },
} as const;

// GET /api/tasrih/pre-declarations
// ?status=&search=&reservationId=&page=&pageSize=
// Renvoie : items, compteurs par statut, et « Nécessite votre attention »
// (réservations qui commencent dans la fenêtre configurée sans déclaration Active).
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canPreDeclaration(guard.user.role, "view")) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const reservationId = searchParams.get("reservationId");
  const search = (searchParams.get("search") || "").trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(50, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10) || 20));

  const where: any = {};
  if (status && status !== "all" && isPreDeclarationStatus(status)) where.status = status;
  if (reservationId) where.reservationId = reservationId;
  if (search) {
    where.OR = [
      { externalRef: { contains: search, mode: "insensitive" } },
      { vehicle: { plate: { contains: search, mode: "insensitive" } } },
      { reservation: { reference: { contains: search, mode: "insensitive" } } },
      { client: { firstName: { contains: search, mode: "insensitive" } } },
      { client: { lastName: { contains: search, mode: "insensitive" } } },
      { client: { companyName: { contains: search, mode: "insensitive" } } },
    ];
  }

  const settings = await getTasrihSettings();
  const now = new Date();
  const limit = new Date(now.getTime() + settings.attentionWindowHours * 3600 * 1000);

  const [total, items, all, upcoming] = await Promise.all([
    (db as any).tasrihPreDeclaration.count({ where }),
    (db as any).tasrihPreDeclaration.findMany({
      where,
      include: DECLARATION_INCLUDE,
      orderBy: { periodStart: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    (db as any).tasrihPreDeclaration.findMany({ select: { status: true } }),
    db.reservation.findMany({
      where: {
        startDate: { lte: limit },
        endDate: { gte: now },
        status: { notIn: ["cancelled", "completed", "no_show"] },
      },
      select: {
        id: true,
        reference: true,
        startDate: true,
        endDate: true,
        status: true,
        vehicle: { select: { id: true, brand: true, model: true, plate: true } },
        client: { select: { id: true, firstName: true, lastName: true, companyName: true } },
        tasrihPreDeclarations: { select: { id: true, status: true } },
      },
      orderBy: { startDate: "asc" },
      take: 100,
    }),
  ]);

  const attention = (upcoming as any[])
    .filter((r) => needsAttention(r, r.tasrihPreDeclarations || [], now, settings.attentionWindowHours))
    .map((r) => ({
      reservationId: r.id,
      reference: r.reference,
      startDate: r.startDate,
      endDate: r.endDate,
      // Statut de la réservation : l'UI sépare « Déjà en cours » de
      // « Commence bientôt » et ignore annulé / terminé / no-show.
      status: r.status,
      vehicle: r.vehicle,
      client: r.client,
      declarationsCount: (r.tasrihPreDeclarations || []).length,
    }));

  const withFlags = (items as any[]).map((d) => ({
    ...d,
    periodNeedsUpdate: d.reservation
      ? periodNeedsPortalUpdate(d, d.reservation)
      : false,
  }));

  return NextResponse.json({
    items: withFlags,
    total,
    page,
    pageSize,
    counts: countByStatus(all as any[]),
    attention,
    settings,
  });
}

// POST /api/tasrih/pre-declarations — crée la déclaration préalable d'une
// réservation (préparation de la saisie MANUELLE sur le portail).
export async function POST(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canPreDeclaration(guard.user.role, "create")) {
    return NextResponse.json({ error: "Action non autorisée." }, { status: 403 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const reservationId = String(body?.reservationId || "");
  if (!reservationId) {
    return NextResponse.json({ error: "Réservation requise." }, { status: 400 });
  }

  const reservation = await db.reservation.findUnique({
    where: { id: reservationId },
    include: RESERVATION_INCLUDE,
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
  }

  const status = isPreDeclarationStatus(body?.status) ? body.status : "A_DECLARER";
  const periodStart = body?.periodStart ? new Date(body.periodStart) : reservation.startDate;
  const periodEnd = body?.periodEnd ? new Date(body.periodEnd) : reservation.endDate;
  if (periodEnd < periodStart) {
    return NextResponse.json({ error: "Période invalide." }, { status: 400 });
  }

  const snapshot = buildSnapshot(reservation as any);

  const created = await (db as any).tasrihPreDeclaration.create({
    data: {
      reservationId: reservation.id,
      vehicleId: reservation.vehicleId,
      clientId: reservation.clientId,
      periodStart,
      periodEnd,
      status,
      externalRef: body?.externalRef ? String(body.externalRef).trim() : null,
      snapshot,
      createdById: guard.user.id,
      history: {
        create: {
          fromStatus: null,
          toStatus: status,
          note: "Création de la déclaration préalable (saisie manuelle sur le portail).",
          userId: guard.user.id,
          userName: guard.user.name,
        },
      },
    },
    include: DECLARATION_INCLUDE,
  });

  await logAction({
    action: "create",
    entity: "tasrih_pre_declaration",
    entityId: created.id,
    entityLabel: `${reservation.reference} · ${reservation.vehicle.plate}`,
    details: `Déclaration préalable créée — statut ${PRE_DECLARATION_STATUS_LABELS[status as keyof typeof PRE_DECLARATION_STATUS_LABELS]} (confirmé manuellement, non synchronisé avec le portail).`,
  });

  return NextResponse.json({ declaration: created }, { status: 201 });
}

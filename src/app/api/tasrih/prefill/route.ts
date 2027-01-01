import { clientTasrihSelect } from "@/lib/tasrih/client-profile";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { getTasrihSettings } from "@/lib/tasrih/settings";
import {
  buildSnapshot,
  canPreDeclaration,
  periodNeedsPortalUpdate,
} from "@/lib/tasrih/pre-declaration";

// GET /api/tasrih/prefill?reservationId=…
// Données pré-remplies du panneau « Déclaration préalable » d'une réservation
// + déclarations existantes. Aucune donnée n'est envoyée au portail : la
// saisie y est 100% manuelle (champs copiables côté UI).
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canPreDeclaration(guard.user.role, "view")) {
    return NextResponse.json({ error: "Accès non autorisé." }, { status: 403 });
  }

  const reservationId = new URL(req.url).searchParams.get("reservationId");
  if (!reservationId) {
    return NextResponse.json({ error: "Réservation requise." }, { status: 400 });
  }

  const reservation = await db.reservation.findUnique({
    where: { id: reservationId },
    select: {
      id: true,
      reference: true,
      startDate: true,
      endDate: true,
      status: true,
      clientSignature: true,
      vehicleId: true,
      clientId: true,
      vehicle: {
        select: {
          id: true,
          brand: true,
          model: true,
          plate: true,
          // Phase 2 : plaque au format du portail (numéro - lettre arabe -
          // préfecture), avec repli sur la plaque d'origine si absents.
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
          licenseNumber: true,
          licenseCountry: true,
          email: true,
          phone: true,
          address: true,
          city: true,
        },
      },
    },
  });
  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable." }, { status: 404 });
  }

  const declarations = await (db as any).tasrihPreDeclaration.findMany({
    where: { reservationId },
    include: { history: { orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "desc" },
  });

  const settings = await getTasrihSettings();
  const { clientSignature, ...safeReservation } = reservation;

  return NextResponse.json({
    reservation: safeReservation,
    hasSignedContract: Boolean(clientSignature),
    prefill: buildSnapshot(reservation as any),
    declarations: (declarations as any[]).map((d) => ({
      ...d,
      periodNeedsUpdate: periodNeedsPortalUpdate(d, reservation),
    })),
    settings,
    canEdit: canPreDeclaration(guard.user.role, "edit"),
    canDeleteDraft: guard.user.role === "admin",
    canCreate: canPreDeclaration(guard.user.role, "create"),
    canChangeStatus: canPreDeclaration(guard.user.role, "changeStatus"),
  }, { headers: { "Cache-Control": "no-store" } });
}

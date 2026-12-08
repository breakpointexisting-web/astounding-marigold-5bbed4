import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { FUSEAU_MAROC } from "@/lib/date-maroc";
import { canAccess } from "@/lib/permissions";
import { parseReservationSearch, reservationSearchDay } from "@/lib/cockpit/reservation-search";
import type { SearchIndexEntry } from "@/lib/cockpit/dashboard-types";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU_MAROC });

export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canAccess(guard.user.role, "dashboard") || !canAccess(guard.user.role, "reservations")) {
    return NextResponse.json({ error: "Accès aux réservations non autorisé." }, { status: 403 });
  }
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: "Recherche invalide." }, { status: 400 });
  }
  const parsed = parseReservationSearch(query);
  if (parsed.kind === "invalid-date" || parsed.kind === "incomplete-date") {
    return NextResponse.json({ error: "Date invalide." }, { status: 400 });
  }
  const canVehicles = canAccess(guard.user.role, "vehicles");
  let where: Prisma.ReservationWhereInput;
  if (parsed.kind === "date") {
    const { start, end } = reservationSearchDay(parsed.day);
    // Même convention que le calendrier : les dossiers annulés ne sont pas des locations de la période.
    where = { status: { not: "cancelled" }, startDate: { lt: end }, endDate: { gte: start } };
  } else {
    const matches: Prisma.ReservationWhereInput[] = [{ reference: { contains: parsed.text, mode: "insensitive" } }];
    if (canVehicles) {
      const terms = parsed.text.split(/\s+/).filter(Boolean);
      matches.push({ AND: terms.map(term => ({ OR: [
        { vehicle: { is: { brand: { contains: term, mode: "insensitive" } } } },
        { vehicle: { is: { model: { contains: term, mode: "insensitive" } } } },
        { vehicle: { is: { plate: { contains: term, mode: "insensitive" } } } },
      ] })) });
    }
    where = { OR: matches };
  }
  try {
    const rows = await db.reservation.findMany({
      where,
      select: { id: true, reference: true, startDate: true, endDate: true, status: true,
        ...(canVehicles ? { vehicle: { select: { brand: true, model: true, plate: true } } } : {}) },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
    });
    const results: SearchIndexEntry[] = rows.map(row => {
      const vehicle = "vehicle" in row ? row.vehicle as { brand: string; model: string; plate: string } : undefined;
      return { id: `r-${row.id}`, kind: "reservation", label: row.reference, reservationStatus: row.status,
        meta: [vehicle && `${vehicle.brand} ${vehicle.model}`, `${dateFormat.format(row.startDate)} → ${dateFormat.format(row.endDate)}`].filter(Boolean).join(" · "),
        ...(vehicle && { plate: vehicle.plate }) };
    });
    return NextResponse.json(results, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Recherche des réservations indisponible." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

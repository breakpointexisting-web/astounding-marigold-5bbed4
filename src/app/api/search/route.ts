import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * GET /api/search?q=… — recherche globale de l'en-tête.
 *
 * La barre de recherche de l'en-tête était statique : l'input n'avait ni
 * état ni requête, taper dedans ne produisait rien (contrairement aux
 * recherches propres à chaque section, qui fonctionnaient). Cette route
 * interroge les 4 entités citées par le placeholder (« véhicule, client,
 * réservation… ») et renvoie des résultats groupés, limités par groupe.
 *
 * Sécurité : comme les autres routes /api/**, la session est vérifiée par
 * le middleware avant d'arriver ici.
 */

/** Nombre de résultats maximum renvoyés par groupe (menu déroulant). */
const PER_GROUP = 5;
/** En dessous, la recherche ne part pas (évite le scan de toute la base). */
const MIN_CHARS = 2;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();

  if (q.length < MIN_CHARS) {
    return NextResponse.json({ query: q, vehicles: [], clients: [], reservations: [], invoices: [] });
  }

  // Insensible à la casse (PostgreSQL) — même convention que /api/infractions.
  const match = { contains: q, mode: "insensitive" as const };

  const [vehicles, clients, reservations, invoices] = await Promise.all([
    db.vehicle.findMany({
      where: { OR: [{ plate: match }, { brand: match }, { model: match }] },
      select: { id: true, plate: true, brand: true, model: true, status: true },
      orderBy: [{ brand: "asc" }, { model: "asc" }],
      take: PER_GROUP,
    }),
    db.client.findMany({
      where: {
        OR: [
          { firstName: match },
          { lastName: match },
          { companyName: match },
          { cin: match },
          { phone: match },
          { email: match },
        ],
      },
      select: { id: true, firstName: true, lastName: true, companyName: true, phone: true },
      orderBy: { createdAt: "desc" },
      take: PER_GROUP,
    }),
    db.reservation.findMany({
      where: {
        OR: [
          { reference: match },
          { vehicle: { plate: match } },
          { vehicle: { brand: match } },
          { vehicle: { model: match } },
          { client: { firstName: match } },
          { client: { lastName: match } },
          { client: { companyName: match } },
        ],
      },
      select: {
        id: true,
        reference: true,
        status: true,
        startDate: true,
        endDate: true,
        vehicle: { select: { brand: true, model: true, plate: true } },
        client: { select: { firstName: true, lastName: true, companyName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: PER_GROUP,
    }),
    db.invoice.findMany({
      where: {
        deletedAt: null,
        OR: [
          { number: match },
          { clientName: match },
          { clientCompany: match },
          { clientCin: match },
          { vehicleLabel: match },
        ],
      },
      select: { id: true, number: true, clientName: true, paymentStatus: true, totalTTC: true },
      orderBy: { createdAt: "desc" },
      take: PER_GROUP,
    }),
  ]);

  return NextResponse.json({ query: q, vehicles, clients, reservations, invoices });
}

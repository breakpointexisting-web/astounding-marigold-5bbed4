import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PrismaClient } from "@prisma/client";
import {
  ajouterJours,
  cleJour,
  FUSEAU_MAROC,
  instantEnMaroc,
  jourCivilMaroc,
  type JourCivil,
} from "@/lib/date-maroc";

/* ============================================================
   GET /api/automation/report-data[?date=AAAA-MM-JJ]
   ------------------------------------------------------------
   Jeu de données du rapport quotidien d'automatisation
   (10:00 Africa/Casablanca). Lignes brutes, pas de texte
   formaté : la mise en forme appartient à l'appelant.

   · Authentification par clé secrète partagée uniquement :
     en-tête `Authorization: Bearer <AUTOMATION_REPORT_SECRET>`.
     Aucune session utilisateur n'est acceptée ici.
   · Lecture via le rôle Postgres dédié `atlas_automation_readonly`
     (chaîne `AUTOMATION_DATABASE_URL`) : SELECT uniquement,
     colonne par colonne. Chaque requête ci-dessous ne nomme
     que des colonnes accordées à ce rôle — jamais `SELECT *`,
     sinon erreur de permission. Ne pas ajouter de colonne
     sans l'accorder d'abord au rôle.
   · « Aujourd'hui » = jour civil de Casablanca (`date-maroc.ts`),
     jamais le jour UTC du serveur. `?date=` force le jour
     (comparaison à blanc avec le dashboard).
   · Les statuts sont des chaînes sans contrainte en base :
     `unknownStatuses` renvoie les valeurs présentes, à
     l'appelant de signaler celles qu'il ne connaît pas.
   ============================================================ */

export const dynamic = "force-dynamic";

// ---------------------------------------------------------------------------
// Types des lignes renvoyées (miroir des SELECT ci-dessous)
// ---------------------------------------------------------------------------

interface MovementRow {
  id: string;
  reference: string;
  status: string;
  startDate: Date;
  endDate: Date;
  actualEndDate: Date | null;
  signedAt: Date | null;
  totalTTC: number;
  paidAmount: number;
  depositAmount: number;
  paymentStatus: string;
  createdAt: Date;
  vehicleId: string;
  plate: string | null;
  brand: string | null;
  model: string | null;
  clientId: string;
  clientName: string | null;
  clientPhone: string | null;
}

interface FleetCountRow {
  status: string;
  count: number;
}

interface FleetVehicleRow {
  id: string;
  plate: string;
  brand: string;
  model: string;
  mileage: number;
  status: string;
}

interface DocumentRow {
  id: string;
  plate: string;
  brand: string;
  model: string;
  status: string;
  carteGriseExpiry: Date | null;
  insuranceExpiry: Date | null;
  technicalInspection: Date | null;
  vignetteExpiry: Date | null;
}

interface AdblueRow {
  id: string;
  plate: string;
  brand: string;
  model: string;
  mileage: number;
  lastAdBlueFillMileage: number | null;
  nextAdBlueMileage: number;
  remainingKm: number;
}

interface MaintenanceRow {
  id: string;
  vehicleId: string;
  plate: string | null;
  type: string;
  title: string;
  scheduledDate: Date | null;
  status: string;
  costHT: number | null;
  providerName: string | null;
  mileageAtService: number | null;
}

interface InvoiceRow {
  id: string;
  number: string;
  reservationId: string | null;
  clientId: string | null;
  clientName: string | null;
  vehicleLabel: string | null;
  totalTTC: number;
  paidAmount: number;
  paymentStatus: string;
  status: string;
  issueDate: Date | null;
  dueDate: Date | null;
  depositAmount: number;
  depositStatus: string;
}

interface BalanceRow {
  id: string;
  reference: string;
  status: string;
  endDate: Date;
  totalTTC: number;
  paidAmount: number;
  balance: number;
  plate: string | null;
  clientName: string | null;
  clientPhone: string | null;
}

interface RevenueRow {
  revenueMonthToDate: number;
  revenuePrevMonthSamePeriod: number;
}

interface CollectedRow {
  collectedToday: number;
  collectedMonthToDate: number;
  undatedCount: number;
  undatedTotal: number;
}

interface InfractionRow {
  id: string;
  reference: string;
  status: string;
  type: string;
  offenseDate: Date | null;
  amount: number;
  amountPaid: number;
  remaining: number;
  dueDate: Date | null;
  vehicleId: string;
  plate: string | null;
  driverClientId: string | null;
  reservationId: string | null;
}

interface TasrihPreDeclarationRow {
  id: string;
  reservationId: string | null;
  vehicleId: string | null;
  plate: string | null;
  clientId: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  status: string;
  rejectionReason: string | null;
  externalRef: string | null;
  createdAt: Date;
}

interface TasrihDeclarationRow {
  id: string;
  infractionId: string;
  infractionReference: string | null;
  status: string;
  preparedAt: Date | null;
  declaredAt: Date | null;
  reference: string | null;
  createdAt: Date;
}

interface SinistreRow {
  id: string;
  reference: string;
  vehicleId: string | null;
  plate: string | null;
  reservationId: string | null;
  clientId: string | null;
  dateHeure: Date;
  type: string;
  responsabilite: string;
  blesses: boolean;
  statut: string;
  dateDeclaration: Date | null;
  montantEstime: number | null;
  montantIndemnise: number | null;
  montantChargeClient: number | null;
  franchise: number | null;
  immobilisationDebut: Date | null;
  immobilisationFinPrevue: Date | null;
  immobilisationFinReelle: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface CreditRow {
  id: string;
  vehicleId: string;
  plate: string | null;
  brand: string | null;
  model: string | null;
  totalAmount: number;
  monthlyAmount: number;
  firstDueDate: Date | null;
  paidTotal: number;
  paymentCount: number;
  lastPaidDate: Date | null;
}

interface LicenceRow {
  id: string;
  clientName: string;
  phone: string | null;
  licenseExpiryDate: Date;
  blacklisted: boolean;
}

interface StatusRow {
  source: string;
  status: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Comparaison à temps constant ; les longueurs différentes échouent d'emblée. */
function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** « AAAA-MM-JJ » strict et jour existant, sinon `null`. */
function parseJourParam(valeur: string): JourCivil | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
  if (!m) return null;
  const jour: JourCivil = { annee: Number(m[1]), mois: Number(m[2]), jour: Number(m[3]) };
  const controle = new Date(Date.UTC(jour.annee, jour.mois - 1, jour.jour));
  const existe =
    controle.getUTCFullYear() === jour.annee &&
    controle.getUTCMonth() + 1 === jour.mois &&
    controle.getUTCDate() === jour.jour;
  return existe ? jour : null;
}

// Colonnes mouvement partagées par départs / retours / en attente / non signés.
// Client : nom d'affichage comme le cockpit (raison sociale sinon prénom + nom).
const MOVEMENT_SELECT = `
  r.id, r.reference, r.status, r."startDate", r."endDate", r."actualEndDate",
  r."signedAt", r."totalTTC", r."paidAmount", r."depositAmount",
  r."paymentStatus", r."createdAt", r."vehicleId",
  v.plate, v.brand, v.model,
  r."clientId",
  COALESCE(NULLIF(c."companyName", ''), c."firstName" || ' ' || c."lastName") AS "clientName",
  c.phone AS "clientPhone"
FROM "Reservation" r
LEFT JOIN "Vehicle" v ON v.id = r."vehicleId"
LEFT JOIN "Client" c ON c.id = r."clientId"`;

export async function GET(req: NextRequest) {
  const secret = process.env.AUTOMATION_REPORT_SECRET;
  const databaseUrl = process.env.AUTOMATION_DATABASE_URL;
  if (!secret || !databaseUrl) {
    return json({ error: "automation not configured" }, 503);
  }

  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!token || !secretMatches(token, secret)) {
    return json({ error: "unauthorized" }, 401);
  }

  const dateParam = req.nextUrl.searchParams.get("date");
  const jour = dateParam ? parseJourParam(dateParam) : jourCivilMaroc(new Date());
  if (!jour) {
    return json({ error: "invalid date" }, 400);
  }

  // Bornes du jour civil de Casablanca, en instants réels.
  const debutJour = instantEnMaroc(jour);
  const debutDemain = instantEnMaroc(ajouterJours(jour, 1));
  const debutApresDemain = instantEnMaroc(ajouterJours(jour, 2));
  const debutMois = instantEnMaroc({ annee: jour.annee, mois: jour.mois, jour: 1 });
  // Même période le mois précédent : du 1er au même quantième (borné au
  // dernier jour du mois précédent, ex. 31 mars → 28 février).
  const moisPrecedent: JourCivil =
    jour.mois === 1
      ? { annee: jour.annee - 1, mois: 12, jour: 1 }
      : { annee: jour.annee, mois: jour.mois - 1, jour: 1 };
  const dernierJourMoisPrecedent = new Date(
    Date.UTC(moisPrecedent.annee, moisPrecedent.mois, 0)
  ).getUTCDate();
  const debutMoisPrecedent = instantEnMaroc(moisPrecedent);
  const finPeriodePrecedente = instantEnMaroc(
    ajouterJours(
      { ...moisPrecedent, jour: Math.min(jour.jour, dernierJourMoisPrecedent) },
      1
    )
  );
  const dans30Jours = cleJour(ajouterJours(jour, 30));
  const ilY7Jours = instantEnMaroc(ajouterJours(jour, -7));
  const dans8Jours = instantEnMaroc(ajouterJours(jour, 8));

  // Client éphémère, un par requête : la connexion porte le rôle lecture
  // seule dédié, jamais le rôle applicatif.
  const client = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
    log: ["error"],
  });

  try {
    // --- Départs et retours (aujourd'hui + demain, triés ensuite) ----------
    const departuresRows = await client.$queryRawUnsafe<MovementRow[]>(
      `SELECT ${MOVEMENT_SELECT}
       WHERE r.status IN ('pending', 'confirmed', 'active')
         AND r."startDate" >= $1 AND r."startDate" < $2
       ORDER BY r."startDate" ASC, r.id ASC`,
      debutJour,
      debutApresDemain
    );
    const returnsRows = await client.$queryRawUnsafe<MovementRow[]>(
      `SELECT ${MOVEMENT_SELECT}
       WHERE r.status IN ('confirmed', 'active')
         AND r."actualEndDate" IS NULL
         AND r."endDate" >= $1 AND r."endDate" < $2
       ORDER BY r."endDate" ASC, r.id ASC`,
      debutJour,
      debutApresDemain
    );
    const overdueRows = await client.$queryRawUnsafe<MovementRow[]>(
      `SELECT ${MOVEMENT_SELECT}
       WHERE r.status IN ('confirmed', 'active')
         AND r."actualEndDate" IS NULL
         AND r."endDate" < $1
       ORDER BY r."endDate" ASC, r.id ASC`,
      debutJour
    );
    const pendingReservations = await client.$queryRawUnsafe<MovementRow[]>(
      `SELECT ${MOVEMENT_SELECT}
       WHERE r.status = 'pending'
       ORDER BY r."createdAt" ASC, r.id ASC`
    );
    const unsignedContracts = await client.$queryRawUnsafe<MovementRow[]>(
      `SELECT ${MOVEMENT_SELECT}
       WHERE r.status IN ('confirmed', 'active')
         AND r."signedAt" IS NULL
         AND r."startDate" >= $1 AND r."startDate" < $2
       ORDER BY r."startDate" ASC, r.id ASC`,
      debutJour,
      debutApresDemain
    );

    // --- Flotte -------------------------------------------------------------
    const fleetCounts = await client.$queryRaw<FleetCountRow[]>`
      SELECT status, COUNT(*)::int AS count
      FROM "Vehicle"
      GROUP BY status
      ORDER BY status ASC`;
    const fleetVehicles = await client.$queryRaw<FleetVehicleRow[]>`
      SELECT id, plate, brand, model, mileage, status
      FROM "Vehicle"
      ORDER BY plate ASC, id ASC`;
    // Documents : toute la flotte avec ses quatre échéances (petite flotte,
    // l'appelant classe expiré / ≤ 30 j / sans date).
    const documents = await client.$queryRaw<DocumentRow[]>`
      SELECT id, plate, brand, model, status,
             "carteGriseExpiry", "insuranceExpiry",
             "technicalInspection", "vignetteExpiry"
      FROM "Vehicle"
      ORDER BY plate ASC, id ASC`;
    const adblue = await client.$queryRaw<AdblueRow[]>`
      SELECT id, plate, brand, model, mileage,
             "lastAdBlueFillMileage", "nextAdBlueMileage",
             ("nextAdBlueMileage" - mileage) AS "remainingKm"
      FROM "Vehicle"
      WHERE "hasAdBlue" = true
        AND "nextAdBlueMileage" IS NOT NULL
        AND ("nextAdBlueMileage" - mileage) <= 500
      ORDER BY "remainingKm" ASC, plate ASC`;

    // --- Maintenance ----------------------------------------------------------
    // Planifiées jusqu'à J+7 inclus, plus les sans-date (à traiter) et les
    // en cours. Le tri retard / proche / en cours se fait ci-dessous.
    const maintenanceRows = await client.$queryRaw<MaintenanceRow[]>`
      SELECT m.id, m."vehicleId", v.plate, m.type, m.title,
             m."scheduledDate", m.status, m."costHT", m."providerName",
             m."mileageAtService"
      FROM "MaintenanceRecord" m
      LEFT JOIN "Vehicle" v ON v.id = m."vehicleId"
      WHERE m.status = 'in_progress'
         OR (m.status = 'scheduled'
             AND (m."scheduledDate" IS NULL OR m."scheduledDate" < ${dans8Jours}))
      ORDER BY m."scheduledDate" ASC NULLS FIRST, m.id ASC`;

    // --- Finance --------------------------------------------------------------
    const unpaidInvoices = await client.$queryRaw<InvoiceRow[]>`
      SELECT id, number, "reservationId", "clientId", "clientName",
             "vehicleLabel", "totalTTC", "paidAmount", "paymentStatus",
             status, "issueDate", "dueDate", "depositAmount", "depositStatus"
      FROM "Invoice"
      WHERE status = 'issued' AND "paymentStatus" <> 'paid'
      ORDER BY "dueDate" ASC NULLS LAST, "issueDate" ASC NULLS LAST, id ASC`;
    const depositsPending = await client.$queryRaw<InvoiceRow[]>`
      SELECT id, number, "reservationId", "clientId", "clientName",
             "vehicleLabel", "totalTTC", "paidAmount", "paymentStatus",
             status, "issueDate", "dueDate", "depositAmount", "depositStatus"
      FROM "Invoice"
      WHERE "depositStatus" = 'pending' AND "depositAmount" > 0
      ORDER BY "issueDate" ASC NULLS LAST, id ASC`;
    const reservationBalances = await client.$queryRaw<BalanceRow[]>`
      SELECT r.id, r.reference, r.status, r."endDate", r."totalTTC",
             r."paidAmount", (r."totalTTC" - r."paidAmount") AS balance,
             v.plate,
             COALESCE(NULLIF(c."companyName", ''), c."firstName" || ' ' || c."lastName") AS "clientName",
             c.phone AS "clientPhone"
      FROM "Reservation" r
      LEFT JOIN "Vehicle" v ON v.id = r."vehicleId"
      LEFT JOIN "Client" c ON c.id = r."clientId"
      WHERE r.status IN ('confirmed', 'active', 'completed')
        AND (r."totalTTC" - r."paidAmount") > 0
      ORDER BY r."endDate" ASC, r.id ASC`;
    const [revenue] = await client.$queryRaw<RevenueRow[]>`
      SELECT
        COALESCE(SUM("totalTTC") FILTER (
          WHERE "startDate" >= ${debutMois} AND "startDate" < ${debutDemain}
        ), 0)::int AS "revenueMonthToDate",
        COALESCE(SUM("totalTTC") FILTER (
          WHERE "startDate" >= ${debutMoisPrecedent}
            AND "startDate" < ${finPeriodePrecedente}
        ), 0)::int AS "revenuePrevMonthSamePeriod"
      FROM "Reservation"
      WHERE status IN ('confirmed', 'active', 'completed')
        AND "startDate" >= ${debutMoisPrecedent}
        AND "startDate" < ${debutDemain}`;
    const [collected] = await client.$queryRaw<CollectedRow[]>`
      SELECT
        COALESCE(SUM(amount) FILTER (
          WHERE "occurredAt" >= ${debutJour} AND "occurredAt" < ${debutDemain}
        ), 0)::int AS "collectedToday",
        COALESCE(SUM(amount) FILTER (
          WHERE "occurredAt" >= ${debutMois} AND "occurredAt" < ${debutDemain}
        ), 0)::int AS "collectedMonthToDate",
        COUNT(*) FILTER (WHERE "occurredAt" IS NULL)::int AS "undatedCount",
        COALESCE(SUM(amount) FILTER (WHERE "occurredAt" IS NULL), 0)::int
          AS "undatedTotal"
      FROM "RentalPaymentHistory"`;

    // --- Infractions, Tasrih, sinistres ---------------------------------------
    const infractionsOpen = await client.$queryRaw<InfractionRow[]>`
      SELECT i.id, i.reference, i.status, i.type, i."offenseDate",
             i.amount, i."amountPaid", (i.amount - i."amountPaid") AS remaining,
             i."dueDate", i."vehicleId", v.plate, i."driverClientId",
             i."reservationId"
      FROM "Infraction" i
      LEFT JOIN "Vehicle" v ON v.id = i."vehicleId"
      WHERE i.status NOT IN ('PAID', 'CLOSED', 'CANCELLED')
      ORDER BY i."dueDate" ASC NULLS LAST, i."offenseDate" ASC NULLS LAST, i.id ASC`;
    // États terminaux Tasrih non figés côté base : on renvoie la fenêtre
    // récente entière, l'appelant classe (A_DECLARER, etc.).
    const tasrihPreDeclarations = await client.$queryRaw<TasrihPreDeclarationRow[]>`
      SELECT p.id, p."reservationId", p."vehicleId", v.plate, p."clientId",
             p."periodStart", p."periodEnd", p.status, p."rejectionReason",
             p."externalRef", p."createdAt"
      FROM "TasrihPreDeclaration" p
      LEFT JOIN "Vehicle" v ON v.id = p."vehicleId"
      WHERE p."periodEnd" >= ${ilY7Jours}
      ORDER BY p."periodStart" ASC NULLS LAST, p.id ASC`;
    const tasrihDeclarations = await client.$queryRaw<TasrihDeclarationRow[]>`
      SELECT d.id, d."infractionId", i.reference AS "infractionReference",
             d.status, d."preparedAt", d."declaredAt", d.reference,
             d."createdAt"
      FROM "TasrihDeclaration" d
      LEFT JOIN "Infraction" i ON i.id = d."infractionId"
      WHERE d."declaredAt" IS NULL
      ORDER BY d."createdAt" ASC, d.id ASC`;
    const sinistresOpen = await client.$queryRaw<SinistreRow[]>`
      SELECT s.id, s.reference, s.vehicle_id AS "vehicleId", v.plate,
             s.reservation_id AS "reservationId",
             s.client_id AS "clientId",
             s.date_heure AS "dateHeure", s.type, s.responsabilite,
             s.blesses, s.statut,
             s.date_declaration AS "dateDeclaration",
             s.montant_estime::float8 AS "montantEstime",
             s.montant_indemnise::float8 AS "montantIndemnise",
             s.montant_charge_client::float8 AS "montantChargeClient",
             s.franchise::float8 AS franchise,
             s.immobilisation_debut AS "immobilisationDebut",
             s.immobilisation_fin_prevue AS "immobilisationFinPrevue",
             s.immobilisation_fin_reelle AS "immobilisationFinReelle",
             s.created_at AS "createdAt", s.updated_at AS "updatedAt"
      FROM sinistres s
      LEFT JOIN "Vehicle" v ON v.id = s.vehicle_id
      WHERE s.statut NOT IN ('cloture', 'refuse', 'indemnise')
      ORDER BY s.date_heure ASC, s.id ASC`;

    // --- Crédits véhicule, permis, liste noire ---------------------------------
    const credits = await client.$queryRaw<CreditRow[]>`
      SELECT vc.id, vc."vehicleId", v.plate, v.brand, v.model,
             vc."totalAmount", vc."monthlyAmount", vc."firstDueDate",
             COALESCE(SUM(p.amount), 0)::int AS "paidTotal",
             COUNT(p.id)::int AS "paymentCount",
             MAX(p."paidDate") AS "lastPaidDate"
      FROM "VehicleCredit" vc
      LEFT JOIN "Vehicle" v ON v.id = vc."vehicleId"
      LEFT JOIN "VehicleCreditPayment" p ON p."creditId" = vc.id
      GROUP BY vc.id, vc."vehicleId", v.plate, v.brand, v.model,
               vc."totalAmount", vc."monthlyAmount", vc."firstDueDate"
      ORDER BY vc."firstDueDate" ASC NULLS LAST, vc.id ASC`;
    const licences = await client.$queryRaw<LicenceRow[]>`
      SELECT id,
             COALESCE(NULLIF("companyName", ''), "firstName" || ' ' || "lastName")
               AS "clientName",
             phone, "licenseExpiryDate", blacklisted
      FROM "Client"
      WHERE "licenseExpiryDate" IS NOT NULL
        AND "licenseExpiryDate" < ${dans30Jours}::date
      ORDER BY "licenseExpiryDate" ASC, id ASC`;
    const [blacklisted] = await client.$queryRaw<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM "Client" WHERE blacklisted = true`;

    // --- Valeurs de statut présentes (détection de dérive) ----------------------
    const statusRows = await client.$queryRaw<StatusRow[]>`
      SELECT 'vehicle' AS source, status FROM "Vehicle" GROUP BY status
      UNION ALL
      SELECT 'reservation', status FROM "Reservation" GROUP BY status
      UNION ALL
      SELECT 'invoice', status FROM "Invoice" GROUP BY status
      UNION ALL
      SELECT 'maintenance', status FROM "MaintenanceRecord" GROUP BY status
      UNION ALL
      SELECT 'infraction', status FROM "Infraction" GROUP BY status
      UNION ALL
      SELECT 'sinistre', statut FROM sinistres GROUP BY statut`;
    const unknownStatuses: Record<string, (string | null)[]> = {
      vehicle: [],
      reservation: [],
      invoice: [],
      maintenance: [],
      infraction: [],
      sinistre: [],
    };
    for (const row of statusRows) {
      unknownStatuses[row.source]?.push(row.status);
    }

    const countsByStatus: Record<string, number> = {};
    for (const row of fleetCounts) {
      countsByStatus[row.status] = row.count;
    }

    return json({
      meta: {
        date: cleJour(jour),
        generatedAt: new Date().toISOString(),
        timezone: FUSEAU_MAROC,
      },
      departures: {
        today: departuresRows.filter((r) => r.startDate < debutDemain),
        tomorrow: departuresRows.filter((r) => r.startDate >= debutDemain),
      },
      returns: {
        today: returnsRows.filter((r) => r.endDate < debutDemain),
        tomorrow: returnsRows.filter((r) => r.endDate >= debutDemain),
        overdue: overdueRows,
      },
      pendingReservations,
      unsignedContracts,
      fleet: {
        countsByStatus,
        available: fleetVehicles.filter((v) => v.status === "available"),
        unavailable: fleetVehicles.filter((v) => v.status !== "available"),
      },
      documents,
      adblue,
      maintenance: {
        overdue: maintenanceRows.filter(
          (m) =>
            m.status === "scheduled" &&
            (m.scheduledDate === null || m.scheduledDate < debutJour)
        ),
        dueWithin7d: maintenanceRows.filter(
          (m) =>
            m.status === "scheduled" &&
            m.scheduledDate !== null &&
            m.scheduledDate >= debutJour
        ),
        inProgress: maintenanceRows.filter((m) => m.status === "in_progress"),
      },
      finance: {
        unpaidInvoices,
        depositsPending,
        reservationBalances,
        revenueMonthToDate: revenue?.revenueMonthToDate ?? 0,
        revenuePrevMonthSamePeriod: revenue?.revenuePrevMonthSamePeriod ?? 0,
        collectedToday: collected?.collectedToday ?? 0,
        collectedMonthToDate: collected?.collectedMonthToDate ?? 0,
        undatedPayments: {
          count: collected?.undatedCount ?? 0,
          total: collected?.undatedTotal ?? 0,
        },
      },
      infractionsOpen,
      tasrih: {
        preDeclarationsPending: tasrihPreDeclarations,
        declarationsPending: tasrihDeclarations,
      },
      sinistresOpen,
      credits,
      licences,
      blacklistedClients: { count: blacklisted?.count ?? 0 },
      unknownStatuses,
    });
  } catch (err) {
    console.error("[automation/report-data] échec de lecture", err);
    return json({ error: "report data failed" }, 500);
  } finally {
    await client.$disconnect().catch(() => undefined);
  }
}

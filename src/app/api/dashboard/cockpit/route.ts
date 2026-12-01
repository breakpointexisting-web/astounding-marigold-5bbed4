import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess, PERMISSIONS } from "@/lib/permissions";
import { ajouterJours, FUSEAU_MAROC, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import type {
  ActionItemData, DashboardSnapshot, DashboardWarning, FleetSlice, KpiData, MovementRow, PlanningRow, SearchIndexEntry,
} from "@/lib/cockpit/dashboard-types";
import { comparableDelta, lateLabel, occupancyRate, plural, returnSeverity } from "@/lib/cockpit/dashboard-cockpit";
import { dashboardPeriod, daysDiff, parseDashboardPeriod, planningDays, todayWindow } from "@/lib/cockpit/dashboard-period";

const FR_AR = (fr: string, ar: string) => ({ fr, ar });
const frDate = new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU_MAROC });
const arDate = new Intl.DateTimeFormat("ar-MA", { timeZone: FUSEAU_MAROC });

function clientName(client: { companyName: string | null; firstName: string; lastName: string }) {
  return client.companyName || `${client.firstName} ${client.lastName}`;
}

/** GET /api/dashboard/cockpit?period=month|previous|week — le filtre ne s'applique qu'au montant TTC. */
export async function GET(req: NextRequest) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  const { role: userRole, agency } = guard.user;
  const can = (module: string) => canAccess(userRole, module);
  if (!Object.hasOwn(PERMISSIONS, userRole) || !can("dashboard")) {
    return NextResponse.json({ error: "Accès au tableau de bord non autorisé." }, { status: 403 });
  }
  const canVehicles = can("vehicles"), canReservations = can("reservations"), canClients = can("clients");
  const canMovements = canReservations && canVehicles && canClients;
  const canPlanning = can("calendar") && canMovements;
  const canBlacklist = can("blacklist");
  const movementSelect = {
    id: true, totalTTC: true, paidAmount: true,
    vehicle: { select: { plate: true, brand: true, model: true } },
    client: { select: { firstName: true, lastName: true, companyName: true, phone: true, blacklisted: canBlacklist } },
  } as const;

  const now = new Date();
  const { period, current, reference, compareLabel } = dashboardPeriod(now, parseDashboardPeriod(req.nextUrl.searchParams.get("period")));
  const today = todayWindow(now);
  const day = jourCivilMaroc(now);
  const planningEnd = instantEnMaroc(ajouterJours(day, 7));
  const docsEnd = instantEnMaroc(ajouterJours(day, 31)); // jusqu'à J+30 inclus
  const departuresDue = { status: { in: ["confirmed", "pending"] }, startDate: today };
  const returnsDue = { status: "active", endDate: today };
  const warnings = new Set<DashboardWarning>();

  // Une source interdite n'est ni interrogée ni signalée comme défaillante.
  async function read<T>(allowed: boolean, keys: DashboardWarning[], query: () => PromiseLike<T>): Promise<T | null> {
    if (!allowed) return null;
    try {
      return await query();
    } catch {
      for (const key of keys) warnings.add(key);
      return null;
    }
  }
  const sumTTC = (startDate: typeof current) => db.reservation.aggregate({
    where: { status: { in: ["completed", "active", "confirmed"] }, startDate }, _sum: { totalTTC: true },
  });

  const [vehicles, planningVehicles, amount, comparison, activeCount, departureCount, returnCount, departureRows, returnRows,
    unpaid, invoices, maintenance, infractions, claims, searchVehicles, searchClients, searchReservations] = await Promise.all([
    read(canVehicles, ["fleet", "kpis.occupancy", "kpis.available", "actions.document"], () => db.vehicle.findMany({
      select: { id: true, plate: true, status: true, insuranceExpiry: true, technicalInspection: true, vignetteExpiry: true },
      orderBy: { plate: "asc" },
    })),
    read(canPlanning, ["planning"], () => db.vehicle.findMany({
      select: {
        id: true, plate: true, brand: true, model: true, status: true,
        reservations: {
          where: { startDate: { lt: planningEnd }, OR: [{ status: "active" }, { status: "confirmed", endDate: { gte: today.gte } }] },
          select: { status: true, startDate: true, endDate: true, client: { select: { firstName: true, lastName: true, companyName: true } } },
          orderBy: { startDate: "asc" }, take: 1,
        },
      }, orderBy: { plate: "asc" },
    })),
    read(canReservations, ["kpis.revenue"], () => sumTTC(current)),
    read(canReservations, ["kpis.revenue.delta"], () => sumTTC(reference)),
    read(canReservations, ["kpis.active"], () => db.reservation.count({ where: { status: "active" } })),
    read(canReservations, ["todayCounts.departures"], () => db.reservation.count({ where: departuresDue })),
    read(canReservations, ["todayCounts.returns"], () => db.reservation.count({ where: returnsDue })),
    read(canMovements, ["movements.departures"], () => db.reservation.findMany({
      where: departuresDue, select: { ...movementSelect, startDate: true, signedAt: true },
      orderBy: [{ startDate: "asc" }, { id: "asc" }], take: 10,
    })),
    read(canMovements, ["movements.returns", "actions.late_return"], () => db.reservation.findMany({
      // La LISTE montre aussi les retards ; le COUNT du jour ci-dessus les exclut.
      where: { status: "active", endDate: { lt: today.lt } }, select: { ...movementSelect, endDate: true },
      orderBy: [{ endDate: "asc" }, { id: "asc" }], take: 8,
    })),
    read(canReservations, ["kpis.unpaid"], () => db.reservation.aggregate({
      where: { status: { not: "cancelled" }, paymentStatus: { not: "paid" }, totalTTC: { gt: db.reservation.fields.paidAmount } },
      _sum: { totalTTC: true, paidAmount: true }, _count: true,
    })),
    read(can("invoices"), ["actions.unpaid"], () => db.invoice.findMany({
      where: { paymentStatus: { in: ["unpaid", "partial"] }, status: { not: "cancelled" } },
      select: { id: true, number: true, clientName: canClients, totalTTC: true, paidAmount: true, issueDate: true },
      orderBy: { issueDate: "asc" }, take: 6,
    })),
    read(can("maintenance"), ["actions.maintenance"], () => db.maintenanceRecord.findMany({
      where: { status: "scheduled", scheduledDate: { lt: now } },
      select: { id: true, title: true, scheduledDate: true, ...(canVehicles && { vehicle: { select: { plate: true, brand: true, model: true } } }) },
      orderBy: { scheduledDate: "asc" }, take: 4,
    })),
    read(can("infractions"), ["actions.infraction"], () => db.infraction.findMany({
      where: { status: { notIn: ["CLOSED", "CANCELLED", "PAID"] } },
      select: { id: true, reference: true, amount: true, amountPaid: true, offenseDate: true, ...(canVehicles && { vehicle: { select: { plate: true } } }) },
      orderBy: { offenseDate: "asc" }, take: 4,
    })),
    read(can("sinistres") && Boolean(agency?.trim()), ["actions.claim"], () => db.sinistre.findMany({
      where: { agencyId: agency, statut: { in: ["brouillon", "declare_assureur"] } },
      select: { id: true, reference: true, statut: true, dateHeure: true, montantEstime: true, ...(canVehicles && { vehicle: { select: { brand: true, model: true } } }) },
      orderBy: { dateHeure: "asc" }, take: 3,
    })),
    read(canVehicles, ["searchIndex"], () => db.vehicle.findMany({ select: { id: true, plate: true, brand: true, model: true, mileage: true }, take: 40 })),
    read(canClients, ["searchIndex"], () => db.client.findMany({ select: { id: true, firstName: true, lastName: true, companyName: true, phone: true }, take: 40 })),
    read(canReservations, ["searchIndex"], () => db.reservation.findMany({ select: { id: true, reference: true, startDate: true, endDate: true }, orderBy: { createdAt: "desc" }, take: 20 })),
  ]);

  const fullName = guard.user.name?.trim() || guard.user.email.split("@")[0];
  const firstName = fullName.split(/\s+/)[0] ?? fullName;
  const role = guard.user.role === "admin" ? FR_AR("Administrateur", "المدير")
    : guard.user.role === "comptable" ? FR_AR("Comptable", "المحاسب") : FR_AR("Agent", "الموظف");

  const fleet: FleetSlice[] = [];
  const planningRows: PlanningRow[] = [];
  const docsDue: Array<{ id: string; label: string; plate: string; date: Date }> = [];
  const kpis: KpiData[] = [];
  if (amount !== null) {
    const value = amount._sum.totalTTC ?? 0;
    kpis.push({
      id: "revenue", label: FR_AR("Montant des réservations TTC", "مبلغ الحجوزات شامل الضريبة"), value, format: "mad",
      delta: comparison ? comparableDelta(value, comparison._sum.totalTTC ?? 0) ?? undefined : undefined,
      deltaUnit: "pct", compareLabel: comparison ? compareLabel : undefined, spark: null,
      foot: FR_AR("Par date de départ · hors encaissements", "حسب تاريخ المغادرة، وليس المبالغ المحصّلة"),
    });
  }
  if (vehicles !== null) {
    const count = (status: string) => vehicles.filter((v) => v.status === status).length;
    const rented = count("rented"), atelier = count("maintenance"), available = count("available"), total = vehicles.length;
    fleet.push(
      { id: "rented", label: FR_AR("Louée", "مكتراة"), count: rented, tone: "info" },
      { id: "reserved", label: FR_AR("Réservée", "محجوزة"), count: count("reserved"), tone: "brand" },
      { id: "available", label: FR_AR("Disponible", "متوفرة"), count: available, tone: "success" },
      { id: "maintenance", label: FR_AR("Maintenance", "صيانة"), count: atelier, tone: "warning" },
      { id: "out", label: FR_AR("Hors service", "خارج الخدمة"), count: count("out_of_service"), tone: "danger" },
    );
    kpis.push({
      id: "occupancy", label: FR_AR("Parc loué ou en atelier", "الأسطول المؤجّر أو قيد الصيانة"),
      value: occupancyRate({ rented, maintenance: atelier, total }), format: "pct", spark: null,
      compareLabel: FR_AR(`${rented + atelier} sur ${total} véhicules`, `${rented + atelier} من ${total} مركبة`),
    }, {
      id: "available", label: FR_AR("Disponibles aujourd’hui", "متوفرة اليوم"), value: available, format: "count",
      compareLabel: FR_AR(`sur ${total} véhicules du parc`, `من ${total} مركبة في الأسطول`), tone: "success", spark: null,
    });
    for (const vehicle of vehicles) {
      const checks = [["Assurance", vehicle.insuranceExpiry], ["Visite technique", vehicle.technicalInspection], ["Vignette", vehicle.vignetteExpiry]] as const;
      for (const [label, date] of checks) {
        if (date && date >= today.gte && date < docsEnd) docsDue.push({ id: `${vehicle.id}-${label}`, label, plate: vehicle.plate, date });
      }
    }
  }
  for (const vehicle of planningVehicles ?? []) {
    if (planningRows.length >= 8) break;
    const row = { id: vehicle.id, plate: vehicle.plate, vehicle: `${vehicle.brand} ${vehicle.model}` };
    const rental = vehicle.reservations[0];
    if (rental) {
      const start = Math.max(0, daysDiff(now, rental.startDate));
      planningRows.push({ ...row, start, end: Math.max(start, Math.min(6, daysDiff(now, rental.endDate))),
        state: rental.status === "active" ? "rented" : "reserved", late: rental.endDate < today.gte, client: clientName(rental.client) });
    } else if (vehicle.status === "maintenance") {
      planningRows.push({ ...row, start: 0, end: 0, state: "maintenance", client: "Atelier" });
    }
  }
  if (unpaid !== null) kpis.push({
    id: "unpaid", label: FR_AR("Reste à encaisser", "المتبقي للتحصيل"),
    value: (unpaid._sum.totalTTC ?? 0) - (unpaid._sum.paidAmount ?? 0), format: "mad",
    compareLabel: FR_AR(plural(unpaid._count, "dossier"), `${unpaid._count} ملفًا`), tone: "danger", spark: null,
  });
  if (activeCount !== null) kpis.push({
    id: "active", label: FR_AR("Locations en cours", "كراءات جارية"), value: activeCount, format: "count", tone: "info", spark: null,
  });

  const departures: MovementRow[] = (departureRows ?? []).map(r => {
    const balance = Math.max(0, r.totalTTC - r.paidAmount);
    return {
      id: r.id, kind: "departure", at: r.startDate.toISOString(), plate: r.vehicle.plate, vehicle: `${r.vehicle.brand} ${r.vehicle.model}`,
      client: clientName(r.client), phone: r.client.phone, balance, flagged: r.client.blacklisted, offsetDays: 0,
      status: r.signedAt ? { tone: "success", label: FR_AR("Contrat signé", "العقد موقّع") }
        : balance > 0 ? { tone: "warning", label: FR_AR("À encaisser", "للتحصيل") } : { tone: "info", label: FR_AR("À signer", "للتوقيع") },
    };
  });
  const returns: MovementRow[] = (returnRows ?? []).map(r => {
    const offsetDays = daysDiff(now, r.endDate);
    return {
      id: r.id, kind: "return", at: r.endDate.toISOString(), plate: r.vehicle.plate, vehicle: `${r.vehicle.brand} ${r.vehicle.model}`,
      client: clientName(r.client), phone: r.client.phone, balance: Math.max(0, r.totalTTC - r.paidAmount), flagged: r.client.blacklisted,
      offsetDays, lateLabel: lateLabel(-offsetDays), status: offsetDays < 0
        ? { tone: "danger", label: FR_AR("En retard", "متأخر") } : { tone: "warning", label: FR_AR("Retour attendu", "عودة منتظرة") },
    };
  });

  const actions: ActionItemData[] = [];
  const ageOf = (date: Date) => Math.max(0, daysDiff(date, now));
  for (const invoice of invoices ?? []) {
    const age = ageOf(invoice.issueDate), balance = Math.max(0, invoice.totalTTC - invoice.paidAmount);
    actions.push({
      id: `inv-${invoice.id}`, kind: "unpaid", severity: age >= 15 ? "critical" : age >= 7 ? "high" : "medium",
      title: invoice.clientName?.trim() ? `${invoice.number} · ${invoice.clientName.trim()}` : invoice.number,
      detail: FR_AR(`Reste ${balance} MAD · émise il y a ${age} jours`, `الباقي ${balance} درهم · منذ ${age} يومًا`),
      amount: balance, ageDays: age, actionLabel: FR_AR("Voir les factures", "عرض الفواتير"), action: "open", target: "invoices",
    });
  }
  for (const record of maintenance ?? []) {
    const age = ageOf(record.scheduledDate);
    actions.push({
      id: `maint-${record.id}`, kind: "maintenance", severity: age >= 7 ? "critical" : "high",
      title: record.vehicle ? `${record.vehicle.brand} ${record.vehicle.model} · ${record.vehicle.plate}` : record.title,
      detail: FR_AR(`${record.title} · prévue le ${frDate.format(record.scheduledDate)}`, `${record.title} · الموعد المقرر ${arDate.format(record.scheduledDate)}`),
      ageDays: age, actionLabel: FR_AR("Voir la maintenance", "عرض الصيانة"), action: "open", target: "maintenance",
    });
  }
  for (const infraction of infractions ?? []) {
    const amount = Math.max(0, infraction.amount - infraction.amountPaid), age = ageOf(infraction.offenseDate);
    actions.push({
      id: `inf-${infraction.id}`, kind: "infraction", severity: amount >= 1000 ? "high" : "medium",
      title: infraction.vehicle ? `${infraction.reference} · ${infraction.vehicle.plate}` : infraction.reference,
      detail: FR_AR(`Dossier ouvert · infraction du ${frDate.format(infraction.offenseDate)}`, `ملف مفتوح · مخالفة بتاريخ ${arDate.format(infraction.offenseDate)}`),
      amount, ageDays: age, actionLabel: FR_AR("Ouvrir", "فتح"), action: "open", target: "infractions",
    });
  }
  for (const claim of claims ?? []) {
    actions.push({
      id: `claim-${claim.id}`, kind: "claim", severity: "medium",
      title: claim.vehicle ? `${claim.reference} · ${claim.vehicle.brand} ${claim.vehicle.model}` : claim.reference,
      detail: claim.statut === "brouillon" ? FR_AR("Dossier en brouillon", "مسودة ملف") : FR_AR("Déclaré à l’assureur", "تم التصريح لشركة التأمين"),
      amount: Number(claim.montantEstime) || 0, ageDays: ageOf(claim.dateHeure), actionLabel: FR_AR("Voir les sinistres", "عرض الحوادث"), action: "open", target: "sinistres",
    });
  }
  for (const doc of docsDue.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 3)) {
    const inDays = daysDiff(now, doc.date);
    actions.push({
      id: `doc-${doc.id}`, kind: "document", severity: inDays <= 7 ? "high" : "medium", title: `${doc.label} · ${doc.plate}`,
      detail: FR_AR(inDays === 0 ? "Échéance aujourd’hui" : `Échéance dans ${inDays} jours`, inDays === 0 ? "الاستحقاق اليوم" : `الاستحقاق بعد ${inDays} يومًا`),
      ageDays: 0, actionLabel: FR_AR("Voir les véhicules", "عرض المركبات"), action: "open", target: "vehicles",
    });
  }
  for (const row of returns) {
    if (row.offsetDays >= 0) continue;
    const age = -row.offsetDays;
    actions.push({
      id: `ret-${row.id}`, kind: "late_return", severity: returnSeverity(age), title: `${row.vehicle} · ${row.plate}`,
      detail: FR_AR(`${row.client} · retour prévu le ${frDate.format(new Date(row.at))}`, `${row.client} · موعد الإرجاع ${arDate.format(new Date(row.at))}`),
      amount: row.balance, ageDays: age, actionLabel: FR_AR("Voir les réservations", "عرض الحجوزات"), action: "open", target: "reservations",
    });
  }

  const searchIndex: SearchIndexEntry[] = [];
  for (const v of searchVehicles ?? []) searchIndex.push({ id: `v-${v.id}`, kind: "vehicle", label: `${v.brand} ${v.model}`, meta: `${v.mileage.toLocaleString("fr-FR")} km`, plate: v.plate });
  for (const c of searchClients ?? []) searchIndex.push({ id: `c-${c.id}`, kind: "client", label: clientName(c), meta: c.phone });
  for (const r of searchReservations ?? []) searchIndex.push({ id: `r-${r.id}`, kind: "reservation", label: r.reference, meta: `${frDate.format(r.startDate)} → ${frDate.format(r.endDate)}` });

  const snapshot: DashboardSnapshot = {
    source: "live", user: { firstName, fullName, role, agency: agency?.trim() || "—" }, now: now.toISOString(),
    kpis, actions, fleet, planning: { days: planningDays(now), rows: planningRows }, movements: { departures, returns },
    todayCounts: { departures: departureCount, returns: returnCount }, notices: [], searchIndex, period, warnings: [...warnings].sort(),
  };
  return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store" } });
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import type {
  ActionItemData,
  DashboardSnapshot,
  FleetSlice,
  KpiData,
  Locale,
  MovementRow,
  PlanningDay,
  PlanningRow,
  SearchIndexEntry,
  Severity,
} from "@/lib/cockpit/dashboard-types";
import { comparableDelta, lateLabel, occupancyRate } from "@/lib/cockpit/dashboard-cockpit";

/* ============================================================
   GET /api/dashboard/cockpit
   ------------------------------------------------------------
   Renvoie un `DashboardSnapshot` complet, prêt à rendre. Aucun
   calcul d'affichage ne reste côté client : gravité, période de
   comparaison et taux d'occupation sont décidés ici (et testés
   dans src/lib/cockpit/dashboard-cockpit.ts).

   Règle de contrat : la forme renvoyée est TOUJOURS complète,
   même si une section échoue (tableaux vides + `warnings`).
   Un module en erreur ne doit jamais casser tout l'écran.
   ============================================================ */

const MS_DAY = 86_400_000;
const FR_AR = (fr: string, ar: string): Record<Locale, string> => ({ fr, ar });

const DAYS_FR = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
// Mois abrégés pour le libellé « vs 1–27 oct. » (mois de la fenêtre
// comparée). FR : formes courtes usuelles ; AR : noms MSA usuels
// (pas d'abréviation standardisée) — à valider par l'utilisateur.
const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}
function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
}
function iso(date: Date): string {
  return date.toISOString();
}
function daysDiff(from: Date, to: Date): number {
  return Math.floor((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_DAY);
}

export async function GET(req: NextRequest) {
  // Même garde que le reste de l'API : le tableau de bord expose des
  // montants, des impayés et des coordonnées clients. Jamais en public.
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;

  const now = new Date();
  const warnings: string[] = [];
  let planningRows: PlanningRow[] = [];

  /* ---------------- Utilisateur ----------------
     Salutation nominative : la session fournit le nom COMPLET, on en
     dérive le prénom affiché (premier mot). `role` est traduit à
     l'affichage, l'agence vient du compte. Aucune valeur inventée. */
  const fullName = guard.user.name?.trim() || guard.user.email.split("@")[0];
  const firstName = fullName.split(/\s+/)[0] ?? fullName;
  const ROLE_AR: Record<string, string> = {
    admin: "المدير",
    agent: "الموظف",
    comptable: "المحاسب",
  };
  const user: DashboardSnapshot["user"] = {
    firstName,
    fullName,
    role: FR_AR(
      guard.user.role === "admin" ? "Administrateur" : guard.user.role === "comptable" ? "Comptable" : "Agent",
      ROLE_AR[guard.user.role] ?? "الموظف",
    ),
    agency: guard.user.agency || "Casablanca",
  };

  /* ---------------- Flotte ---------------- */
  let fleet: FleetSlice[] = [];
  let totalVehicles = 0;
  let docsDue: Array<{ id: string; label: Record<Locale, string>; brand: string; model: string; plate: string; kind: string; date: Date }> = [];

  try {
    const vehicles = await db.vehicle.findMany({
      select: {
        id: true,
        plate: true,
        brand: true,
        model: true,
        status: true,
        insuranceExpiry: true,
        technicalInspection: true,
        vignetteExpiry: true,
        reservations: {
          where: { status: { in: ["active", "confirmed"] } },
          select: { startDate: true, endDate: true, client: { select: { firstName: true, lastName: true, companyName: true } } },
          orderBy: { startDate: "asc" },
          take: 3,
        },
      },
      orderBy: { plate: "asc" },
    });

    const count = (status: string) => vehicles.filter((v) => v.status === status).length;
    totalVehicles = vehicles.length;
    fleet = [
      { id: "rented", label: FR_AR("Louée", "مكتراة"), count: count("rented"), tone: "info" },
      { id: "reserved", label: FR_AR("Réservée", "محجوزة"), count: count("reserved"), tone: "brand" },
      { id: "available", label: FR_AR("Disponible", "متوفرة"), count: count("available"), tone: "success" },
      { id: "maintenance", label: FR_AR("Maintenance", "صيانة"), count: count("maintenance"), tone: "warning" },
      { id: "out", label: FR_AR("Hors service", "خارج الخدمة"), count: count("out_of_service"), tone: "danger" },
    ];

    // Échéances documentaires dans les 30 jours (assurance, CT, vignette).
    const horizon = addDays(now, 30);
    for (const vehicle of vehicles) {
      const checks: Array<[Record<Locale, string>, string, Date | null]> = [
        [FR_AR("Assurance", "التأمين"), "document", vehicle.insuranceExpiry],
        [FR_AR("Visite technique", "الفحص التقني"), "document", vehicle.technicalInspection],
        [FR_AR("Vignette", "الضريبة السنوية"), "document", vehicle.vignetteExpiry],
      ];
      for (const [label, kind, date] of checks) {
        if (date && date >= startOfDay(now) && date <= horizon) {
          docsDue.push({ id: `${vehicle.id}-${label.fr}`, label, brand: vehicle.brand, model: vehicle.model, plate: vehicle.plate, kind, date });
        }
      }
    }
    docsDue = docsDue.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 3);

    /* ---------------- Planning 7 jours ---------------- */
    planningRows = vehicles
      .map((vehicle) => {
        const rental = vehicle.reservations[0];
        if (!rental) {
          if (vehicle.status === "maintenance" || vehicle.status === "out_of_service") {
            return {
              id: vehicle.id,
              plate: vehicle.plate,
              vehicle: `${vehicle.brand} ${vehicle.model}`,
              start: 0,
              end: 2,
              state: "maintenance" as const,
              client: "Atelier",
            };
          }
          return null;
        }
        const start = Math.max(0, Math.min(6, daysDiff(now, rental.startDate)));
        const end = Math.max(start, Math.min(6, daysDiff(now, rental.endDate)));
        const late = rental.endDate.getTime() < now.getTime();
        const clientName =
          rental.client.companyName || `${rental.client.firstName} ${rental.client.lastName}`;
        return {
          id: vehicle.id,
          plate: vehicle.plate,
          vehicle: `${vehicle.brand} ${vehicle.model}`,
          start,
          end,
          state: rental.startDate.getTime() <= now.getTime() ? ("rented" as const) : ("reserved" as const),
          client: clientName,
          late,
        };
      })
      .filter((row): row is PlanningRow => row !== null)
      .slice(0, 8);
  } catch (error) {
    warnings.push(`flotte: ${(error as Error).message}`);
  }

  /* ---------------- Réservations : mouvements + KPI ---------------- */
  let returns: MovementRow[] = [];
  let departures: MovementRow[] = [];
  let revenueThisMonth = 0;
  let revenueSameWindowLastMonth = 0;
  let activeRentals = 0;
  let overdueCount = 0;

  try {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const dayOffset = now.getDate();
    // Défini ici (et non plus après le `Promise.all`) : le seuil « en
    // retard » sert déjà au comptage des locations dépassées.
    const todayStart = startOfDay(now);

    // Le KPI « Locations en cours » est un `count` : la liste `active`
    // reste plafonnée à 40 (`take`) pour les retours du jour, mais le
    // compteur ne doit pas plafonner (écart plan KPI §4).
    const [current, previous, active, activeRentalsCount, overdueRentalsCount] = await Promise.all([
      db.reservation.findMany({
        where: { status: { in: ["completed", "active", "confirmed"] }, startDate: { gte: monthStart, lte: now } },
        select: { totalTTC: true },
      }),
      db.reservation.findMany({
        where: {
          status: { in: ["completed", "active", "confirmed"] },
          startDate: {
            gte: new Date(now.getFullYear(), now.getMonth() - 1, 1),
            lt: new Date(now.getFullYear(), now.getMonth() - 1, dayOffset + 1),
          },
        },
        select: { totalTTC: true },
      }),
      db.reservation.findMany({
        where: { status: "active" },
        select: {
          id: true,
          reference: true,
          endDate: true,
          totalTTC: true,
          paidAmount: true,
          vehicle: { select: { plate: true, brand: true, model: true } },
          client: {
            select: { firstName: true, lastName: true, companyName: true, phone: true, blacklisted: true },
          },
        },
        orderBy: { endDate: "asc" },
        take: 40,
      }),
      db.reservation.count({ where: { status: "active" } }),
      // « En retard » = retour prévu avant aujourd'hui — même seuil que
      // la liste des retours (`offsetDays < 0`), pas « avant
      // maintenant » (un retour prévu aujourd'hui n'est pas en retard).
      db.reservation.count({ where: { status: "active", endDate: { lt: todayStart } } }),
    ]);

    revenueThisMonth = current.reduce((sum, r) => sum + r.totalTTC, 0);
    revenueSameWindowLastMonth = previous.reduce((sum, r) => sum + r.totalTTC, 0);
    activeRentals = activeRentalsCount;
    overdueCount = overdueRentalsCount;

    returns = active
      .filter((rental) => rental.endDate.getTime() <= endOfDay(now).getTime())
      .map((rental) => {
        const offset = daysDiff(now, rental.endDate);
        const late = offset < 0;
        const clientName =
          rental.client.companyName || `${rental.client.firstName} ${rental.client.lastName}`;
        return {
          id: rental.id,
          kind: "return" as const,
          at: iso(rental.endDate),
          plate: rental.vehicle.plate,
          vehicle: `${rental.vehicle.brand} ${rental.vehicle.model}`,
          client: clientName,
          phone: rental.client.phone,
          status: late
            ? { tone: "danger" as const, label: FR_AR("En retard", "متأخر") }
            : { tone: "warning" as const, label: FR_AR("Retour attendu", "عودة منتظرة") },
          offsetDays: offset,
          lateLabel: lateLabel(-offset),
          balance: Math.max(0, rental.totalTTC - rental.paidAmount),
          flagged: rental.client.blacklisted,
        };
      })
      .slice(0, 8);

    // Départs du jour : réservations confirmées qui commencent aujourd'hui.
    // `todayStart` est défini plus haut (seuil « en retard »).
    const todayEnd = endOfDay(now);
    const todayDepartures = await db.reservation.findMany({
      where: { status: { in: ["confirmed", "pending"] }, startDate: { gte: todayStart, lte: todayEnd } },
      select: {
        id: true,
        startDate: true,
        status: true,
        totalTTC: true,
        paidAmount: true,
        signedAt: true,
        vehicle: { select: { plate: true, brand: true, model: true } },
        client: {
          select: { firstName: true, lastName: true, companyName: true, phone: true, blacklisted: true },
        },
      },
      orderBy: { startDate: "asc" },
      take: 10,
    });

    departures = todayDepartures.map((reservation) => {
      const signed = Boolean(reservation.signedAt);
      const balance = Math.max(0, reservation.totalTTC - reservation.paidAmount);
      return {
        id: reservation.id,
        kind: "departure" as const,
        at: iso(reservation.startDate),
        plate: reservation.vehicle.plate,
        vehicle: `${reservation.vehicle.brand} ${reservation.vehicle.model}`,
        client:
          reservation.client.companyName ||
          `${reservation.client.firstName} ${reservation.client.lastName}`,
        phone: reservation.client.phone,
        status: signed
          ? { tone: "success" as const, label: FR_AR("Contrat signé", "العقد موقّع") }
          : balance > 0
            ? { tone: "warning" as const, label: FR_AR("À encaisser", "للتحصيل") }
            : { tone: "info" as const, label: FR_AR("À signer", "للتوقيع") },
        offsetDays: 0,
        balance,
        flagged: reservation.client.blacklisted,
      };
    });
  } catch (error) {
    warnings.push(`réservations: ${(error as Error).message}`);
  }

  /* ---------------- Sparkline revenus (mensuelle, par jour) ----------------
     Un point par jour du mois en cours (max ~31), zéros inclus : la
     somme vaut `revenueThisMonth`. Requête séparée de celle des
     revenus (même filtre) pour que son échec ne casse que la courbe
     (`spark: null`), pas le KPI. */
  let revenueSpark: number[] | null = null;
  try {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const dailyRevenue = await db.reservation.findMany({
      where: { status: { in: ["completed", "active", "confirmed"] }, startDate: { gte: monthStart, lte: now } },
      select: { startDate: true, totalTTC: true },
    });
    const days = Array.from({ length: now.getDate() }, () => 0);
    for (const row of dailyRevenue) {
      days[row.startDate.getDate() - 1] += row.totalTTC;
    }
    revenueSpark = days.length >= 2 ? days : null;
  } catch (error) {
    warnings.push(`spark revenus: ${(error as Error).message}`);
  }

  /* ---------------- Centre d'action ---------------- */
  const actions: ActionItemData[] = [];

  try {
    const [unpaidInvoices, lateMaintenance, openInfractions, drafts] = await Promise.all([
      db.invoice.findMany({
        where: { paymentStatus: { in: ["unpaid", "partial"] }, status: { not: "cancelled" } },
        select: { id: true, number: true, clientName: true, totalTTC: true, paidAmount: true, dueDate: true, issueDate: true },
        orderBy: { issueDate: "asc" },
        take: 6,
      }),
      db.maintenanceRecord.findMany({
        where: { status: "scheduled", scheduledDate: { lt: now } },
        select: {
          id: true,
          title: true,
          scheduledDate: true,
          vehicle: { select: { plate: true, brand: true, model: true } },
        },
        orderBy: { scheduledDate: "asc" },
        take: 4,
      }),
      db.infraction.findMany({
        where: { status: { notIn: ["CLOSED", "CANCELLED", "PAID"] } },
        select: { id: true, reference: true, amount: true, amountPaid: true, offenseDate: true, dueDate: true, vehicle: { select: { plate: true } } },
        orderBy: { offenseDate: "asc" },
        take: 4,
      }),
      db.sinistre.findMany({
        where: { statut: { in: ["brouillon", "declare_assureur"] } },
        select: { id: true, reference: true, dateHeure: true, montantEstime: true, vehicle: { select: { plate: true, brand: true, model: true } } },
        orderBy: { dateHeure: "asc" },
        take: 3,
      }),
    ]);

    for (const invoice of unpaidInvoices) {
      const age = daysDiff(invoice.issueDate, now);
      actions.push({
        id: `inv-${invoice.id}`,
        kind: "unpaid",
        severity: age >= 15 ? "critical" : age >= 7 ? "high" : "medium",
        title: `${invoice.number} · ${invoice.clientName}`,
        detail: FR_AR(
          `Reste ${Math.max(0, invoice.totalTTC - invoice.paidAmount)} MAD · émise il y a ${age} jours`,
          `الباقي ${Math.max(0, invoice.totalTTC - invoice.paidAmount)} درهم · منذ ${age} يومًا`,
        ),
        amount: Math.max(0, invoice.totalTTC - invoice.paidAmount),
        ageDays: age,
        actionLabel: FR_AR("Relancer", "تذكير"),
        action: "relaunch",
        target: "invoices",
      });
    }

    for (const record of lateMaintenance) {
      const late = -daysDiff(record.scheduledDate, now);
      actions.push({
        id: `maint-${record.id}`,
        kind: "maintenance",
        severity: late >= 7 ? "critical" : "high",
        title: `${record.vehicle.brand} ${record.vehicle.model} · ${record.vehicle.plate}`,
        detail: FR_AR(
          `${record.title} · planifiée il y a ${Math.abs(late)} jours`,
          `${record.title} · مبرمجة منذ ${Math.abs(late)} يومًا`,
        ),
        ageDays: late,
        actionLabel: FR_AR("Replanifier", "إعادة برمجة"),
        action: "plan",
        target: "maintenance",
      });
    }

    for (const infraction of openInfractions) {
      const remaining = Math.max(0, infraction.amount - infraction.amountPaid);
      const age = daysDiff(infraction.offenseDate, now);
      actions.push({
        id: `inf-${infraction.id}`,
        kind: "infraction",
        severity: remaining >= 1000 ? "high" : "medium",
        title: `${infraction.reference} · ${infraction.vehicle.plate}`,
        detail: FR_AR(
          `Amende non soldée · constatée il y a ${age} jours`,
          `غرامة غير مؤداة · منذ ${age} يومًا`,
        ),
        amount: remaining,
        ageDays: age,
        actionLabel: FR_AR("Ouvrir", "فتح"),
        action: "open",
        target: "infractions",
      });
    }

    for (const claim of drafts) {
      actions.push({
        id: `claim-${claim.id}`,
        kind: "claim",
        severity: "medium",
        title: `${claim.vehicle.brand} ${claim.vehicle.model} · ${claim.reference} · ${claim.vehicle.plate}`,
        detail: FR_AR("Dossier non déclaré à l’assureur", "ملف غير مصرّح به لشركة التأمين"),
        amount: Number(claim.montantEstime) || 0,
        ageDays: daysDiff(claim.dateHeure, now),
        actionLabel: FR_AR("Compléter", "إكمال"),
        action: "open",
        target: "sinistres",
      });
    }

    // Échéances documentaires (assurance / CT / vignette) déjà collectées.
    for (const doc of docsDue) {
      const inDays = Math.max(0, daysDiff(now, doc.date));
      actions.push({
        id: `doc-${doc.id}`,
        kind: "document",
        severity: inDays <= 7 ? "high" : "medium",
        title: FR_AR(
          `${doc.brand} ${doc.model} · ${doc.label.fr} · ${doc.plate}`,
          `${doc.brand} ${doc.model} · ${doc.label.ar} · ${doc.plate}`,
        ),
        detail: FR_AR(
          inDays === 0 ? "Échéance aujourd’hui" : `Échéance dans ${inDays} jours`,
          inDays === 0 ? "الاستحقاق اليوم" : `الاستحقاق بعد ${inDays} يومًا`,
        ),
        ageDays: 0,
        inDays,
        actionLabel: FR_AR("Planifier", "برمجة"),
        action: "plan",
        target: "vehicles",
      });
    }

    // Retards de retour : la gravité monte avec l'ancienneté.
    for (const row of returns) {
      if (row.offsetDays >= 0) continue;
      const overdue = -row.offsetDays;
      const severity: Severity = overdue >= 7 ? "critical" : "high";
      actions.push({
        id: `ret-${row.id}`,
        kind: "late_return",
        severity,
        title: `${row.vehicle} · ${row.plate}`,
        detail: FR_AR(
          `${row.client} n’a pas rendu le véhicule`,
          `${row.client} لم يُرجع المركبة`,
        ),
        amount: row.balance,
        ageDays: overdue,
        actionLabel: FR_AR("Clôturer le retour", "إغلاق الإرجاع"),
        action: "close_return",
        target: "reservations",
      });
    }
  } catch (error) {
    warnings.push(`actions: ${(error as Error).message}`);
  }

  /* ---------------- Impayés (KPI, tous statuts) ---------------- */
  let unpaidTotal = 0;
  let unpaidCount = 0;
  let oldestUnpaidDays: number | null = null;
  try {
    const unpaid = await db.reservation.findMany({
      where: { paymentStatus: { not: "paid" }, status: { notIn: ["cancelled"] } },
      select: { totalTTC: true, paidAmount: true, createdAt: true },
    });
    unpaidTotal = unpaid.reduce((sum, r) => sum + Math.max(0, r.totalTTC - r.paidAmount), 0);
    unpaidCount = unpaid.length;
    // Ancienneté max sur TOUS les impayés (même ensemble que le KPI),
    // ancrée à la création du dossier — même convention que `issueDate`
    // pour les factures dans le centre d'action. `null` s'il n'y a
    // aucun impayé : la ligne « Plus ancienne » est alors masquée.
    oldestUnpaidDays =
      unpaid.length === 0 ? null : Math.max(...unpaid.map((r) => daysDiff(r.createdAt, now)));
  } catch (error) {
    warnings.push(`impayés: ${(error as Error).message}`);
  }

  /* ---------------- KPI ---------------- */
  const rentedCount = fleet.find((slice) => slice.id === "rented")?.count ?? 0;
  const maintenanceCount = fleet.find((slice) => slice.id === "maintenance")?.count ?? 0;
  const availableCount = fleet.find((slice) => slice.id === "available")?.count ?? 0;
  const occupiedCount = rentedCount + maintenanceCount;
  // Mois de la période de comparaison (mois dernier) pour le libellé
  // « vs 1–27 oct. » : le jour est celui d'aujourd'hui, le mois celui
  // de la fenêtre comparée.
  const prevMonthIndex = (now.getMonth() + 11) % 12;

  const kpis: KpiData[] = [
    {
      id: "revenue",
      label: FR_AR("Revenus du mois", "مداخيل الشهر"),
      value: revenueThisMonth,
      format: "mad",
      delta: comparableDelta(revenueThisMonth, revenueSameWindowLastMonth) ?? undefined,
      deltaUnit: "pct",
      compareLabel: FR_AR(
        `vs 1–${now.getDate()} ${MONTHS_FR[prevMonthIndex]}`,
        `مقابل 1–${now.getDate()} ${MONTHS_AR[prevMonthIndex]}`,
      ),
      spark: revenueSpark,
      foot: FR_AR("TTC, TVA 20 % incluse", "شامل الضريبة 20٪"),
      prevTotal: revenueSameWindowLastMonth,
      shortLabel: FR_AR("Revenus", "المداخيل"),
    },
    {
      id: "occupancy",
      label: FR_AR("Taux d’occupation", "نسبة الإشغال"),
      value: occupancyRate({ rented: rentedCount, maintenance: maintenanceCount, total: totalVehicles }),
      format: "pct",
      compareLabel: FR_AR(`${rentedCount + maintenanceCount} indisponibles sur ${totalVehicles}`, `${rentedCount + maintenanceCount} غير متوفرة من ${totalVehicles}`),
      spark: null,
      foot: FR_AR("loués + atelier, jamais les réservations à venir", "الكراءات + الورشة"),
      occupiedCount,
      totalVehicles,
      shortLabel: FR_AR("Occupation", "الإشغال"),
    },
    {
      id: "available",
      label: FR_AR("Disponibles aujourd’hui", "متوفرة اليوم"),
      value: availableCount,
      format: "count",
      compareLabel: FR_AR(`sur ${totalVehicles} véhicules actifs`, `من ${totalVehicles} مركبة`),
      spark: null,
      tone: "success",
      totalActive: totalVehicles,
      shortLabel: FR_AR("Disponibles", "متوفرة"),
    },
    {
      id: "unpaid",
      label: FR_AR("Impayés", "غير المؤداة"),
      value: unpaidTotal,
      format: "mad",
      // Décision utilisateur : « factures en retard », pas « dossiers ».
      compareLabel: FR_AR(`${unpaidCount} factures en retard`, `${unpaidCount} فاتورة متأخرة`),
      spark: null,
      tone: "danger",
      unpaidCount,
      oldestUnpaidDays,
      // Ligne « Plus ancienne » : absente quand il n'y a aucun impayé
      // (`oldestUnpaidDays === null`) — la carte masque la ligne.
      foot:
        oldestUnpaidDays !== null
          ? FR_AR(`Plus ancienne : ${oldestUnpaidDays} j`, `أقدم فاتورة : ${oldestUnpaidDays} يومًا`)
          : undefined,
      shortLabel: FR_AR("Impayés", "غير المؤداة"),
    },
    {
      id: "active",
      label: FR_AR("Locations en cours", "كراءات جارية"),
      value: activeRentals,
      format: "count",
      compareLabel: FR_AR(`sur ${totalVehicles} véhicules`, `من ${totalVehicles}`),
      spark: null,
      tone: "info",
      overdueCount,
      // Ligne « dont N en retard » : absente quand rien n'est en
      // retard — la carte masque la partie rouge.
      foot: overdueCount > 0 ? FR_AR(`dont ${overdueCount} en retard`, `منها ${overdueCount} متأخرة`) : undefined,
      shortLabel: FR_AR("En cours", "جارية"),
    },
  ];

  /* ---------------- Jours ---------------- */
  const days: PlanningDay[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(now, index);
    const weekday = date.getDay();
    return {
      key: iso(startOfDay(date)).slice(0, 10),
      short: FR_AR(`${DAYS_FR[weekday]} ${date.getDate()}`, `${DAYS_AR[weekday]} ${date.getDate()}`),
      today: index === 0,
      off: weekday === 0 || weekday === 6,
    };
  });

  /* ---------------- Recherche (index léger) ---------------- */
  const searchIndex: SearchIndexEntry[] = [];
  try {
    const [vehicles, clients, reservations] = await Promise.all([
      db.vehicle.findMany({ select: { id: true, plate: true, brand: true, model: true, mileage: true }, take: 40 }),
      db.client.findMany({ select: { id: true, firstName: true, lastName: true, companyName: true, phone: true }, take: 40 }),
      db.reservation.findMany({ select: { id: true, reference: true, startDate: true, endDate: true }, orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
    for (const vehicle of vehicles) {
      searchIndex.push({
        id: `v-${vehicle.id}`,
        kind: "vehicle",
        label: `${vehicle.brand} ${vehicle.model}`,
        meta: `${vehicle.mileage.toLocaleString("fr-FR")} km`,
        plate: vehicle.plate,
      });
    }
    for (const client of clients) {
      searchIndex.push({
        id: `c-${client.id}`,
        kind: "client",
        label: client.companyName || `${client.firstName} ${client.lastName}`,
        meta: client.phone,
      });
    }
    for (const reservation of reservations) {
      searchIndex.push({
        id: `r-${reservation.id}`,
        kind: "reservation",
        label: reservation.reference,
        meta: `${reservation.startDate.toLocaleDateString("fr-FR")} → ${reservation.endDate.toLocaleDateString("fr-FR")}`,
      });
    }
  } catch (error) {
    warnings.push(`recherche: ${(error as Error).message}`);
  }

  const snapshot: DashboardSnapshot & { warnings?: string[] } = {
    user,
    now: iso(now),
    kpis,
    actions,
    fleet,
    planning: { days, rows: planningRows },
    movements: { departures, returns },
    notices: [],
    searchIndex,
    period: {
      from: iso(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: iso(now),
      label: FR_AR(`1er – ${now.getDate()}`, `1 – ${now.getDate()}`),
    },
    warnings,
  };

  return NextResponse.json(snapshot, {
    headers: { "Cache-Control": "no-store" },
  });
}

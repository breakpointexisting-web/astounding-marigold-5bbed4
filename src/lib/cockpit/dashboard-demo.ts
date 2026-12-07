/* ============================================================
   DÉMO — JEU DE DONNÉES « LUNDI 24 NOVEMBRE 2025 » (Casablanca)
   ------------------------------------------------------------
   Données entièrement fictives mais réalistes : noms marocains,
   plaques aux préfectures réelles, montants en MAD cohérents avec
   une agence de 14 véhicules (TVA 20 %).

   Le jeu est GÉNÉRÉ à la volée à partir d'un instant de référence
   (par défaut : maintenant), pour que « aujourd'hui », les retards
   et les échéances restent vivants sur une démo statique.
   ============================================================ */

import {demoBillingQueue} from "./demo-billing";
import type {
  ActionItemData,
  DashboardSnapshot,
  DashboardPeriodKey,
  DemoFlags,
  FleetSlice,
  KpiData,
  MovementRow,
  PlanningRow,
  SearchIndexEntry,
} from "./dashboard-types";
import { ajouterJours, instantEnMaroc, jourCivilMaroc } from "../date-maroc";
import { availabilityRate, comparableDelta, occupancyRate } from "./dashboard-cockpit";
import { dashboardPeriod, daysDiff, planningDays } from "./dashboard-period";

function at(base: Date, dayOffset: number, hour = 9, minute = 0): Date {
  return instantEnMaroc(ajouterJours(jourCivilMaroc(base), dayOffset), hour, minute);
}

function iso(d: Date): string {
  return d.toISOString();
}

const FR_AR = (fr: string, ar: string) => ({ fr, ar });

/* ------------------------------------------------------------------
   ANCRAGE : le « lundi 24 novembre » de la maquette.
   On conserve l'HEURE réelle pour que la salutation et la fenêtre KPI
   restent cohérentes ; seule la date est neutralisée si l'appelant
   passe un ancrage.
   ------------------------------------------------------------------ */
export function demoNow(): Date {
  return new Date();
}

/* ------------------------------------------------------------------ */
/*  KPI                                                               */
/* ------------------------------------------------------------------ */
function kpis(base: Date, windows: ReturnType<typeof dashboardPeriod>, extreme: boolean, empty = false): KpiData[] {
  // Lots de départs fictifs. Les trois filtres interrogent le même jeu de données.
  const batches = [
    [0, 6_840], [-3, 25_200], [-8, 82_944], [-14, 64_800], [-22, 106_616],
    [-30, 72_600], [-36, 83_500], [-45, 97_800], [-54, 54_100], [-64, 81_600], [-78, 65_500], [-88, 49_700],
  ].map(([days, ttc]) => ({ start: at(base, days), ttc: extreme ? ttc * 20 : ttc }));
  const sum = ({ gte, lt }: typeof windows.current) => batches.reduce((total, b) => total + (b.start >= gte && b.start < lt ? b.ttc : 0), 0);
  const value = sum(windows.current);
  const prevTotal = sum(windows.reference);
  return [
    {
      id: "revenue",
      label: FR_AR("Montant des réservations TTC", "مبلغ الحجوزات شامل الضريبة"),
      value,
      format: "mad",
      prevTotal,
      delta: comparableDelta(value, prevTotal) ?? undefined,
      deltaUnit: "pct",
      compareLabel: windows.compareLabel,
      spark: Array.from({length:daysDiff(windows.current.gte,new Date(+windows.current.lt-1))+1},(_,i)=>
        batches.filter(b=>b.start>=windows.current.gte && b.start<windows.current.lt && daysDiff(windows.current.gte,b.start)===i).reduce((n,b)=>n+b.ttc,0)),
      foot: FR_AR("Par date de départ · hors encaissements", "حسب تاريخ المغادرة، وليس المبالغ المحصّلة"),
    },
    {
      id: "occupancy",
      label: FR_AR("Taux d’occupation", "نسبة الإشغال"),
      value: occupancyRate({rented: 3, maintenance: 1, total: 14}), format: "pct",
      compareLabel: FR_AR("3 loués sur 13 utilisables", "3 مكتراة من أصل 13 صالحة"),
      occupiedCount: 3, usableVehicles: 13, totalVehicles: 14,
    }, {
      id: "available", label: FR_AR("Disponibles", "متوفرة"), value: 10, format: "count",
      totalActive: 14, availabilityRate: availabilityRate({available: 10, total: 14}),
    }, {
      id: "unpaid", label: FR_AR("Factures impayées", "فواتير غير مسددة"), value: 0, format: "mad", unpaidCount: 0,
    }, {
      id: "active", label: FR_AR("Locations en cours", "كراءات جارية"), value: 3, format: "count", overdueCount: 1,
    },
  ];
}

/* ------------------------------------------------------------------ */
/*  CENTRE D'ACTION                                                   */
/* ------------------------------------------------------------------ */
function actions(): ActionItemData[] {
  return [
    {
      id: "act-late-1",
      kind: "late_return",
      severity: "critical",
      title: "Renault Clio 5 · 34567-د-8",
      detail: FR_AR("Youssef Amrani n’a pas rendu le véhicule · contact du 21 nov. sans réponse", "يوسف العمراني لم يُرجع المركبة · اتصال 21 نونبر بلا جواب"),
      amount: 4_860,
      ageDays: 25,
      actionLabel: FR_AR("Clôturer le retour", "إغلاق الإرجاع"),
      action: "close_return",
      target: "reservations",
    },
    {
      id: "act-document-1", kind: "document", severity: "medium",
      title: "Dacia Logan · 12345-أ-6",
      detail: FR_AR("Assurance à renouveler", "تأمين يتطلب التجديد"), inDays: 3, ageDays: 0,
      amount: 0, actionLabel: FR_AR("Renouveler le document", "تجديد الوثيقة"), action: "open", target: "vehicles",
    },
    {
      id: "act-insurance-1",
      kind: "document",
      severity: "high",
      title: "Dacia Duster · Assurance · 13579-و-7",
      detail: FR_AR("Échéance dans 3 jours · le véhicule est réservé du 26 au 29", "الاستحقاق بعد 3 أيام · المركبة محجوزة من 26 إلى 29"),
      amount: 0,
      ageDays: 0,
      inDays: 3,
      actionLabel: FR_AR("Planifier", "برمجة"),
      action: "plan",
      target: "vehicles",
    },
    {
      id: "act-maintenance-1",
      kind: "maintenance",
      severity: "high",
      title: "Peugeot 208 · 24680-أ-6",
      detail: FR_AR("Vidange en retard de 6 jours · garage partenaire disponible demain", "تغيير الزيت متأخر 6 أيام · الورشة الشريكة متاحة غدًا"),
      amount: 1_450,
      ageDays: 6,
      actionLabel: FR_AR("Planifier", "برمجة"),
      action: "plan",
      target: "maintenance",
    },
    {
      id: "act-infrac-1",
      kind: "infraction",
      severity: "high",
      title: "INF-2025-0092 · 56789-و-1",
      detail: FR_AR("Radar 17520 · conducteur non identifié, délai Tasrih le 26 nov.", "رادار 17520 · السائق غير محدد، أجل التصريح 26 نونبر"),
      amount: 700,
      ageDays: 4,
      actionLabel: FR_AR("Identifier", "تحديد"),
      action: "open",
      target: "infractions",
    },
    {
      id: "act-document-2", kind: "document", severity: "medium",
      title: "Renault Clio 5 · 34567-د-8",
      detail: FR_AR("Assurance à renouveler", "تأمين يتطلب التجديد"), inDays: 4, ageDays: 0,
      amount: 0, actionLabel: FR_AR("Renouveler le document", "تجديد الوثيقة"), action: "open", target: "vehicles",
    },
    {
      id: "act-claim-1",
      kind: "claim",
      severity: "medium",
      title: "Hyundai i10 · SIN-2025-0041 · 45678-ه-9",
      detail: FR_AR("Expertise fixée au 27 nov. · pièce manquante : constat amiable", "الخبرة في 27 نونبر · وثيقة ناقصة: محضر ودي"),
      amount: 0,
      ageDays: 9,
      actionLabel: FR_AR("Compléter", "إكمال"),
      action: "open",
      target: "sinistres",
    },
    {
      id: "act-vignette-1",
      kind: "document",
      severity: "medium",
      title: "Kia Picanto · Visite technique · 97531-ب-9",
      detail: FR_AR("Valable jusqu’au 5 déc. · créneau CTM à réserver", "صالح حتى 5 دجنبر · موعد الفحص التقني مطلوب"),
      amount: 0,
      ageDays: 0,
      inDays: 7,
      actionLabel: FR_AR("Planifier", "برمجة"),
      action: "plan",
      target: "vehicles",
    },
  ];
}

/* ------------------------------------------------------------------ */
/*  FLOTTE                                                            */
/* ------------------------------------------------------------------ */
const FLEET: FleetSlice[] = [
  { id: "rented", label: FR_AR("Louée", "مكتراة"), count: 3, tone: "info" },
  { id: "reserved", label: FR_AR("Réservée", "محجوزة"), count: 0, tone: "brand" },
  { id: "available", label: FR_AR("Disponible", "متوفرة"), count: 10, tone: "success" },
  { id: "maintenance", label: FR_AR("Maintenance", "صيانة"), count: 1, tone: "warning" },
  { id: "out", label: FR_AR("Hors service", "خارج الخدمة"), count: 0, tone: "neutral" },
];

/* ------------------------------------------------------------------ */
/*  PLANNING 7 JOURS                                                  */
/* ------------------------------------------------------------------ */
const PLANNING_SOURCE: Omit<PlanningRow, "id">[] = [
  { plate: "12345-أ-6", vehicle: "Dacia Logan", start: 0, end: 0, state: "rented", client: "Imane Sefrioui" },
  { plate: "34567-د-8", vehicle: "Renault Clio 5", start: 0, end: 0, state: "rented", client: "Youssef Amrani", late: true },
  { plate: "13579-و-7", vehicle: "Dacia Duster", start: 2, end: 5, state: "reserved", client: "TechMaroc Solutions" },
  { plate: "89012-د-4", vehicle: "Peugeot 308", start: 0, end: 6, state: "free", client: "" },
  { plate: "56789-و-1", vehicle: "Volkswagen Polo", start: 1, end: 4, state: "reserved", client: "Omar Fassi" },
  { plate: "24680-أ-6", vehicle: "Peugeot 208", start: 0, end: 2, state: "maintenance", client: "Garage Atlas Auto" },
  { plate: "97531-ب-9", vehicle: "Kia Picanto", start: 4, end: 6, state: "reserved", client: "Salma Benjelloun" },
  { plate: "08642-د-1", vehicle: "Renault Kangoo", start: 0, end: 0, state: "rented", client: "Atlas Logistics" },
  { plate: "23456-ب-7", vehicle: "Dacia Sandero", start: 0, end: 6, state: "free", client: "" },
  { plate: "45678-ه-9", vehicle: "Hyundai i10", start: 0, end: 6, state: "free", client: "" },
  { plate: "78901-ب-3", vehicle: "Renault Mégane", start: 0, end: 6, state: "free", client: "" },
  { plate: "90123-ه-5", vehicle: "Hyundai Tucson", start: 0, end: 6, state: "free", client: "" },
  { plate: "01234-و-6", vehicle: "Kia Sportage", start: 0, end: 6, state: "free", client: "" },
  { plate: "24681-ب-8", vehicle: "Mercedes-Benz Classe C", start: 0, end: 6, state: "free", client: "" },
];

function planningRows(): PlanningRow[] {
  return PLANNING_SOURCE.map((row, i) => ({ ...row, id: `plan-${i}` }));
}

/* ------------------------------------------------------------------ */
/*  DÉPARTS / RETOURS DU JOUR                                         */
/* ------------------------------------------------------------------ */
function movements(base: Date): DashboardSnapshot["movements"] {
  const departures: MovementRow[] = [];

  const returns: MovementRow[] = [
    {
      id: "ret-1",
      kind: "return",
      at: iso(at(base, -25, 15, 0)),
      plate: "34567-د-8",
      vehicle: "Renault Clio 5",
      client: "Youssef Amrani",
      clientLocale:"ar", phone: "+212 664 55 21 08",
      status: { tone: "danger", label: FR_AR("En retard", "متأخر") },
      offsetDays: -25,
      lateLabel: "+25 j",
      balance: 4_860,
    },
    {
      id: "ret-3",
      kind: "return",
      at: iso(at(base, 0, 12, 0)),
      plate: "12345-أ-6",
      vehicle: "Dacia Logan",
      client: "Imane Sefrioui",
      clientLocale:"fr", phone: "+212 522 12 34 56",
      status: { tone: "warning", label: FR_AR("Retour attendu", "عودة منتظرة") },
      offsetDays: 0,
      balance: 0,
    },
    {
      id: "ret-4",
      kind: "return",
      at: iso(at(base, 0, 18, 0)),
      plate: "08642-د-1",
      vehicle: "Renault Kangoo",
      client: "Atlas Logistics SARL",
      clientLocale:"fr", phone: "+212 522 88 41 20",
      status: { tone: "warning", label: FR_AR("Retour attendu", "عودة منتظرة") },
      offsetDays: 0,
      balance: 2_280,
    },
  ];

  return { departures, returns };
}

/* ------------------------------------------------------------------ */
/*  RECHERCHE GLOBALE (⌘K) — échantillon réaliste                     */
/* ------------------------------------------------------------------ */
const SEARCH_INDEX: SearchIndexEntry[] = [
  { id: "s1", kind: "vehicle", label: "Renault Clio 5", meta: "Citadine · 61 240 km", plate: "34567-د-8" },
  { id: "s2", kind: "vehicle", label: "Dacia Duster", meta: "SUV · 38 900 km", plate: "13579-و-7" },
  { id: "s3", kind: "client", label: "Imane Sefrioui", meta: "Client vérifié · 6 locations" },
  { id: "s4", kind: "client", label: "Atlas Logistics SARL", meta: "Entreprise · ICE 002458796000031" },
  { id: "s5", kind: "reservation", label: "RES-2025-0418", meta: "27 nov. → 2 déc. · Peugeot 308" },

];

export const DEMO_SEARCH_INDEX = SEARCH_INDEX;

/* ------------------------------------------------------------------ */
/*  COMPOSITION                                                       */
/* ------------------------------------------------------------------ */
/** Le deuxième argument accepte toujours une Date (ancien appel de test/démo). */
export function buildDemoSnapshot(
  flags: DemoFlags = {},
  periodOrDate: DashboardPeriodKey | Date = "month",
  now = periodOrDate instanceof Date ? periodOrDate : demoNow(),
): DashboardSnapshot {
  const windows = dashboardPeriod(now, periodOrDate instanceof Date ? "month" : periodOrDate);
  const empty = flags.empty;
  const extreme = flags.extreme;

  const baseActions = empty ? [] : actions();
  const baseMovements = empty
    ? { departures: [], returns: [] }
    : movements(now);

  const allActions: ActionItemData[] = extreme
    ? [
        {
          id: "ext-1",
          kind: "late_return",
          severity: "critical",
          title: "Mercedes-Benz Classe C · 24680-أ-8",
          detail: FR_AR(
            "Abdellah Benjelloun El Idrissi El Ouazzani n’a pas rendu le véhicule — dossier transmis au contentieux",
            "عبد الله بنجلون الإدريسي الوزاني لم يُرجع المركبة — الملف أحيل على القضاء",
          ),
          amount: 1_248_600,
          ageDays: 60,
          actionLabel: FR_AR("Clôturer le retour", "إغلاق الإرجاع"),
          action: "close_return",
          target: "reservations",
        },
        ...baseActions.slice(0, 4),
      ]
    : baseActions;

  const allMovements = extreme
    ? {
        departures: baseMovements.departures.map((row, i) =>
          i === 0
            ? {
                ...row,
                client: "Abdellah Benjelloun El Idrissi El Ouazzani",
                balance: 1_248_600,
              }
            : row,
        ),
        returns: baseMovements.returns.map((row, i) =>
          i === 0
            ? { ...row, at: iso(at(now, -60, 15)), lateLabel: "+60\u00A0j", offsetDays: -60, balance: 1_248_600 }
            : row,
        ),
      }
    : baseMovements;

  return {
    source: "demo",
    warnings: flags.partial ? ["todayCounts.returns"] : [],
    todayCounts: {
      departures: allMovements.departures.filter((r) => r.offsetDays === 0).length,
      returns: flags.partial ? null : allMovements.returns.filter((r) => r.offsetDays === 0).length,
    },
    user: {
      firstName: "Ahmed",
      fullName: "Ahmed Bennani",
      role: FR_AR("Gérant", "المسيّر"),
      agency: "Casablanca",
    },
    now: iso(now),
    kpis: kpis(now, windows, Boolean(extreme), Boolean(empty)),
    unbilledReservations: empty ? { amount: 0, count: 0 } : { amount:demoBillingQueue.reduce((n,r)=>n+r.balance,0),count:demoBillingQueue.length },
    actions: allActions,
    fleet: FLEET,
    planning: { days: planningDays(now), rows: planningRows() },
    movements: allMovements,
    notices: [
      {
        id: "n1",
        tone: "info",
        message: FR_AR(
          "Vignette 2026 : la campagne démarre le 1er décembre, 6 véhicules concernés.",
          "الملصق 2026: الحملة تنطلق في فاتح دجنبر، 6 مركبات معنية.",
        ),
      },
      {
        id: "n2",
        tone: "neutral",
        message: FR_AR(
          "Tarif transfert aéroport révisé ce mois-ci (+5 %).",
          "تعرفة النقل من المطار تمت مراجعتها هذا الشهر (+5٪).",
        ),
      },
    ],
    searchIndex: SEARCH_INDEX,
    period: windows.period,
  };
}

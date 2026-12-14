import { ajouterJours, cleJour, instantEnMaroc, jourCivilMaroc } from "@/lib/date-maroc";
import { reservationDisplayStatus } from "./fleet-rules";

export interface PlanningVehicle {
  id: string;
  brand: string;
  model: string;
  plate: string;
  status: string;
  reservations?: { status: string; endDate: string }[];
  /** Catégorie commerciale (Citadine / SUV / Premium…) — regroupement du planning. */
  category?: { name: string } | null;
  imageUrl?: string | null;
  updatedAt?: Date | string | null;
}

interface CalendarEntry {
  id: string;
  reference: string;
  startDate: string;
  endDate: string;
  vehicle: { plate: string };
}

export interface PlanningCalendar {
  events: (CalendarEntry & { status: string; client: { name: string }; totalTTC?: number; paymentStatus?: string })[];
  blocks: (CalendarEntry & { openEnded: boolean })[];
}

/** Tonalité d'une case du planning. `departure_due`, `departure_late` et
    `no_show` découlent de `reservationDisplayStatus` (fleet-rules.ts). */
export type PlanningTone = "free" | "rented" | "reserved" | "departure_due" | "pending" | "departure_late" | "no_show"
  | "overdue" | "unavailable" | "completed";

export interface PlanningSegment {
  id: string;
  /** Aucun lien de dossier pour une immobilisation ou un créneau synthétique. */
  reservationId?: string;
  start: number;
  end: number;
  tone: PlanningTone;
  lane: number;
  departure?: boolean;
  returnDue?: boolean;
  reference?: string;
  client?: string;
  from?: string;
  to?: string;
  /** Montant TTC du dossier et état de paiement (tooltip / panneau). */
  amount?: number;
  paymentStatus?: string;
  /** Coupée au bord de la fenêtre (chevron). */
  clippedStart?: boolean;
  clippedEnd?: boolean;
}

/** Lundi de la semaine civile à Casablanca, indépendamment du fuseau du navigateur. */
export function planningMonday(now: Date) {
  const day = jourCivilMaroc(now);
  const weekday = new Date(Date.UTC(day.annee, day.mois - 1, day.jour)).getUTCDay();
  return instantEnMaroc(ajouterJours(day, -((weekday + 6) % 7)), 12);
}

export function planningWindow(now: Date, offset: number) {
  const first = ajouterJours(jourCivilMaroc(now), offset * 7);
  const days = Array.from({ length: 7 }, (_, index) => ajouterJours(first, index));
  const last = days[6];
  // The existing calendar endpoint uses server-month boundaries; include both
  // the civil and UTC months at the edges to cover midnight in Casablanca.
  const months = [...new Set([cleJour(first), cleJour(last), instantEnMaroc(first).toISOString(),
    new Date(+instantEnMaroc(ajouterJours(last, 1)) - 1).toISOString()].map(key => key.slice(0, 7)))];
  return { keys: days.map(cleJour), months };
}

const localKey = (iso: string) => cleJour(jourCivilMaroc(new Date(iso)));

export function layoutFleetPlanning(vehicles: PlanningVehicle[], calendar: PlanningCalendar, keys: string[], today: string, instant?: string) {
  const first = keys[0];
  const last = keys[keys.length - 1];
  const reservations = new Map(calendar.events.map(event => [event.id, event]));
  const blocks = new Map<string, PlanningCalendar["blocks"][number]>();
  for (const block of calendar.blocks) {
    const saved = blocks.get(block.id);
    if (!saved || block.endDate > saved.endDate) blocks.set(block.id, block);
  }

  function byPlate<T extends CalendarEntry>(items: Iterable<T>) {
    const index = new Map<string, T[]>();
    for (const item of items) {
      const plate = item.vehicle.plate;
      const entries = index.get(plate);
      if (entries) entries.push(item);
      else index.set(plate, [item]);
    }
    return index;
  }
  const eventsByPlate = byPlate(reservations.values());
  const blocksByPlate = byPlate(blocks.values());

  return vehicles.map(vehicle => {
    const segments: PlanningSegment[] = [];
    const add = (segment: Omit<PlanningSegment, "start" | "end" | "lane">, startKey: string, endKey: string) => {
      if (endKey < first || startKey > last || endKey < startKey) return;
      segments.push({ ...segment, start: startKey < first ? 0 : keys.indexOf(startKey),
        end: endKey > last ? keys.length - 1 : keys.indexOf(endKey), lane: 0,
        clippedStart: startKey < first, clippedEnd: endKey > last });
    };
    let overdue = false;
    for (const event of eventsByPlate.get(vehicle.plate) ?? []) {
      const from = localKey(event.startDate);
      const to = localKey(event.endDate);
      const late = event.status === "active" && to < today;
      // Règle métier : un départ passé sans remise des clés n'est jamais
      // « Départ prévu » (cf. reservationDisplayStatus).
      let display = reservationDisplayStatus({ status: event.status, startKey: from, endKey: to }, today);
      // Sans remise des clés, un départ écoulé le jour même est aussi en retard.
      if ((event.status === "confirmed" || event.status === "pending") && from === today &&
          instant != null && Date.parse(event.startDate) < Date.parse(instant)) display = "departure_late";
      const tone: PlanningTone | null = display === "rented" || display === "overdue" ? "rented"
        : display === "reserved" || display === "departure_due" || display === "pending" || display === "departure_late"
          || display === "no_show" || display === "completed" ? display : null;
      if (!tone) continue;
      overdue ||= late;
      add({ id: event.id, reservationId: event.id, tone, from, to, reference: event.reference, client: event.client.name,
        amount: event.totalTTC, paymentStatus: event.paymentStatus,
        departure: keys.includes(from), returnDue: keys.includes(to) }, from, to);
      if (late) {
        const firstLateDay = cleJour(ajouterJours(jourCivilMaroc(new Date(event.endDate)), 1));
        add({ id: `late-${event.id}`, reservationId: event.id, tone: "overdue", to, reference: event.reference, client: event.client.name }, firstLateDay, today);
      }
    }
    const active = vehicle.reservations?.find(rental => rental.status === "active");
    if (!overdue && active && localKey(active.endDate) < today) {
      overdue = true;
      add({ id: "overdue", tone: "overdue", to: localKey(active.endDate) }, today, today);
    }
    for (const block of blocksByPlate.get(vehicle.plate) ?? []) {
      const from = localKey(block.startDate);
      const end = localKey(block.endDate);
      add({ id: `block-${block.id}`, tone: "unavailable", from, to: block.openEnded ? undefined : end,
        reference: block.reference }, from, end);
    }

    const occupied = keys.map((_, index) => segments.some(segment => segment.start <= index && segment.end >= index));
    const activeEnd = active && localKey(active.endDate);
    const unavailable = vehicle.status !== "available" && vehicle.status !== "rented";
    for (let index = 0; index < keys.length;) {
      const gapTone = (day: number): PlanningTone | undefined => {
        if (occupied[day] || keys[day] < today) return;
        if (unavailable || (overdue && keys[day] > today) || (vehicle.status === "rented" && !active) ||
          (vehicle.status === "rented" && keys[day] === today)) return "unavailable";
        if (vehicle.status === "rented" && activeEnd && keys[day] <= activeEnd) return "unavailable";
        return "free";
      };
      const tone = gapTone(index);
      if (!tone) { index++; continue; }
      const start = index++;
      while (index < keys.length && gapTone(index) === tone) index++;
      segments.push({ id: `gap-${start}`, start, end: index - 1, tone, lane: 0 });
    }

    const ends: number[] = [];
    const ordered = segments.sort((a, b) => a.start - b.start || a.end - b.end);
    let overlap = false;
    for (const segment of ordered) {
      const lane = ends.findIndex(end => end < segment.start);
      segment.lane = lane === -1 ? ends.length : lane;
      ends[segment.lane] = segment.end;
      if (segment.lane > 0) overlap = true;
    }
    return { id: vehicle.id, vehicle: `${vehicle.brand} ${vehicle.model}`, brand: vehicle.brand, model: vehicle.model, plate: vehicle.plate,
      category: vehicle.category?.name ?? null, imageUrl: vehicle.imageUrl ?? null, updatedAt: vehicle.updatedAt, status: vehicle.status,
      segments: ordered, lanes: Math.max(ends.length, 1), overlap };
  });
}

export type FleetPlanningRow = ReturnType<typeof layoutFleetPlanning>[number];

/** Véhicules libres un jour donné de la fenêtre : une case « free » et rien d'autre. */
export function freeVehiclesOn(rows: FleetPlanningRow[], dayIndex: number): number {
  return rows.filter(row => {
    const covering = row.segments.filter(s => s.start <= dayIndex && s.end >= dayIndex);
    return covering.length > 0 && covering.every(s => s.tone === "free");
  }).length;
}

const URGENCY: Partial<Record<PlanningTone, number>> = {
  overdue: 0, no_show: 1, departure_late: 1, departure_due: 2, pending: 3, rented: 4, reserved: 5, unavailable: 6,
};

/**
 * Tri par urgence : retards (retour ou départ) d'abord, puis départs et
 * retours du jour, puis le reste. À urgence égale : catégorie puis nom.
 */
export function urgencyRank(row: FleetPlanningRow, todayIndex: number): number {
  let rank = 9;
  for (const segment of row.segments) {
    const base = URGENCY[segment.tone];
    if (base === undefined) continue;
    const touchesToday = todayIndex >= 0 && (segment.start === todayIndex || segment.end === todayIndex);
    const value = base <= 1 ? base : touchesToday ? 2 : base + 1;
    rank = Math.min(rank, value);
  }
  return rank;
}

/** Ordre d'affichage des catégories dans le planning. */
export const CATEGORY_ORDER = ["Citadine", "SUV", "Premium"];
export function categoryRank(name: string | null | undefined): number {
  const index = CATEGORY_ORDER.indexOf(name ?? "");
  return index === -1 ? CATEGORY_ORDER.length : index;
}

/* ------------------------------------------------------------------ */
/*  Gantt (refonte « Centre de pilotage », phase 4)                    */
/* ------------------------------------------------------------------ */

/** Familles de la légende du Gantt : une couleur par famille de statut.
    On colore l'exception, pas la norme : « free » n'a pas de barre. */
export type GanttLegendKey = "rented" | "reserved" | "pending" | "late" | "unavailable" | "completed";

export const GANTT_LEGEND_ORDER: GanttLegendKey[] = ["late", "pending", "rented", "reserved", "unavailable", "completed"];

export function ganttLegendKey(tone: PlanningTone): GanttLegendKey | null {
  switch (tone) {
    case "rented": return "rented";
    case "reserved": return "reserved";
    case "pending": case "departure_due": return "pending";
    case "overdue": case "departure_late": case "no_show": return "late";
    case "unavailable": return "unavailable";
    case "completed": return "completed";
    default: return null;
  }
}

/** Nombre de véhicules portant au moins une barre de chaque famille. */
export function ganttLegendCounts(rows: FleetPlanningRow[]): Record<GanttLegendKey, number> {
  const counts = { rented: 0, reserved: 0, pending: 0, late: 0, unavailable: 0, completed: 0 };
  for (const row of rows) {
    const keys = new Set(row.segments.map(s => ganttLegendKey(s.tone)).filter((k): k is GanttLegendKey => k !== null));
    for (const key of keys) counts[key]++;
  }
  return counts;
}

/**
 * Une plage [start, end] (indices de la fenêtre) peut accueillir une nouvelle
 * réservation seulement si chaque jour est couvert par une case « free » et
 * rien d'autre. Les jours passés n'ont pas de case : ils sont refusés.
 */
export function isRangeFree(row: FleetPlanningRow, start: number, end: number): boolean {
  const [from, to] = start <= end ? [start, end] : [end, start];
  for (let day = from; day <= to; day++) {
    const covering = row.segments.filter(s => s.start <= day && s.end >= day);
    if (covering.length === 0 || covering.some(s => s.tone !== "free")) return false;
  }
  return true;
}

/**
 * Ordre du Gantt. Décision conservatrice (groupement par catégorie ET tri
 * par urgence) : les `limit` véhicules les plus urgents de toute la flotte
 * sont retenus d'abord — un retard Premium n'est jamais masqué par des
 * citadines sans enjeu — puis affichés groupés par catégorie, triés par
 * urgence puis par nom à l'intérieur de chaque groupe.
 */
export function orderGanttRows<T extends FleetPlanningRow>(rows: T[], todayIndex: number, limit?: number, locale = "fr") {
  const byUrgency = [...rows].sort((a, b) => urgencyRank(a, todayIndex) - urgencyRank(b, todayIndex)
    || categoryRank(a.category) - categoryRank(b.category) || a.vehicle.localeCompare(b.vehicle, locale));
  const kept = limit === undefined ? byUrgency : byUrgency.slice(0, limit);
  const groups: { category: string | null; rows: T[] }[] = [];
  for (const row of [...kept].sort((a, b) => categoryRank(a.category) - categoryRank(b.category)
    || (a.category ?? "").localeCompare(b.category ?? "", locale))) {
    const group = groups.find(g => g.category === row.category);
    if (group) group.rows.push(row);
    else groups.push({ category: row.category, rows: [row] });
  }
  for (const group of groups) group.rows.sort((a, b) => urgencyRank(a, todayIndex) - urgencyRank(b, todayIndex)
    || a.vehicle.localeCompare(b.vehicle, locale));
  return groups;
}

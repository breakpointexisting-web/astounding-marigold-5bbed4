import type { DashboardSnapshot, MovementRow } from "./dashboard-types";

const FUSEAU = "Africa/Casablanca";
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: FUSEAU });

export type DayPhase = "night" | "dawn" | "day" | "dusk";

/** Heure civile de Casablanca, en décimal (14 h 30 → 14,5). */
export function civilHour(iso: string): number | null {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return null;
  const [h, m] = clock.format(time).split(":").map(Number);
  return h + m / 60;
}

/** Attente avant un mouvement : « 24 min », puis « 1 h 20 ». */
export function formatWait(from: string, to: string, fr: boolean): string {
  const minutes = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
  if (minutes < 60) return fr ? `${minutes} min` : `${minutes} د`;
  const rest = minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : "";
  return fr ? `${Math.floor(minutes / 60)} h${rest}` : `${Math.floor(minutes / 60)} س${rest}`;
}

export const dayPhase = (hour: number): DayPhase =>
  hour < 6 || hour >= 20.5 ? "night" : hour < 8.5 ? "dawn" : hour < 17 ? "day" : "dusk";

/** Hauteur de la course du soleil, de 0 (bas) à 1 (haut, 13 h). Courbe illustrative, pas un calcul astronomique. */
export const sunHeight = (hour: number) => (1 + Math.cos((hour - 13) / 12 * Math.PI)) / 2;

export interface HorizonStop {
  hour: number;
  state: "upcoming" | "late";
  rows: MovementRow[];
}

/** Mouvements du jour civil, regroupés quand ils sont trop proches pour rester lisibles. */
export function horizonStops(snapshot: Pick<DashboardSnapshot, "now" | "movements">, gap = 1): HorizonStop[] {
  const now = Date.parse(snapshot.now);
  const points = [...snapshot.movements.departures, ...snapshot.movements.returns].flatMap(row => {
    const hour = row.offsetDays === 0 ? civilHour(row.at) : null;
    return hour == null ? [] : [{ row, hour, state: Date.parse(row.at) < now ? "late" as const : "upcoming" as const }];
  }).sort((a, b) => a.hour - b.hour);
  const stops: HorizonStop[] = [];
  for (const { row, hour, state } of points) {
    const last = stops.at(-1);
    if (last && last.state === state && hour - last.hour < gap) last.rows.push(row);
    else stops.push({ hour, state, rows: [row] });
  }
  return stops;
}

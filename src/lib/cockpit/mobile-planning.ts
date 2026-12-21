import type { FleetPlanningRow, PlanningSegment } from "./fleet-planning";

export type MobileDayGroup = "departures" | "returns" | "ongoing" | "late" | "unavailable" | "reserved" | "completed";
export type MobileDayEvent = { row: FleetPlanningRow; segment: PlanningSegment };

/** Project the existing day-level segments without treating gaps as availability. */
export function projectMobileDay(rows: readonly FleetPlanningRow[], keys: readonly string[], day: number): Record<MobileDayGroup, MobileDayEvent[]> {
  const result: Record<MobileDayGroup, MobileDayEvent[]> = { departures: [], returns: [], ongoing: [], late: [], unavailable: [], reserved: [], completed: [] };
  const key = keys[day];
  if (!key) return result;
  for (const row of rows) for (const segment of row.segments) {
    if (segment.tone === "free" || segment.start > day || segment.end < day) continue;
    const item = { row, segment };
    if (segment.tone === "unavailable") result.unavailable.push(item);
    else if (segment.tone === "overdue") result.late.push(item);
    else {
      const starts = segment.from === key && segment.departure;
      const ends = segment.to === key && segment.returnDue;
      if (starts) result.departures.push(item);
      if (ends) result.returns.push(item);
      if (segment.tone === "rented") result.ongoing.push(item);
      else if (segment.tone === "departure_late" || segment.tone === "no_show") result.late.push(item);
      else if (segment.tone === "completed") result.completed.push(item);
      else if (!starts && !ends) result.reserved.push(item);
    }
  }
  return result;
}

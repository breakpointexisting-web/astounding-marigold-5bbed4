import { sortActions } from "./dashboard-cockpit";
import type { ActionItemData, DashboardSnapshot, MovementRow } from "./dashboard-types";

type Attention =
  | { kind: "critical" | "high"; action: ActionItemData }
  | { kind: "movement"; movement: MovementRow }
  | null;

/** Signal de présentation : reprend le tri et les sévérités existants.
 * Un mouvement passé ou un retour antérieur ne devient pas une alerte.
 */
export function dashboardAttention(snapshot: Pick<DashboardSnapshot, "actions" | "movements" | "now">, canSeeMovements: boolean): Attention {
  const [first] = sortActions(snapshot.actions);
  if (first?.severity === "critical" || first?.severity === "high") {
    return { kind: first.severity, action: first };
  }
  if (!canSeeMovements) return null;

  const now = Date.parse(snapshot.now);
  let next: MovementRow | undefined;
  let nextTime = Infinity;
  for (const row of [...snapshot.movements.departures, ...snapshot.movements.returns]) {
    const time = Date.parse(row.at);
    if (row.offsetDays === 0 && time >= now && time < nextTime) {
      next = row;
      nextTime = time;
    }
  }
  return next ? { kind: "movement", movement: next } : null;
}

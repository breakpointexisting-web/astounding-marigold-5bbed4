import type { MovementRow } from "./dashboard-types";

/** The snapshot exposes pending/confirmed departures and active returns.
 * Signed contracts still qualify; "success" does not mean a completed handover.
 * Use the same civil-day eligibility and timestamp cutoff as dashboardAttention.
 */
export function rankDispatchMovements(rows: readonly MovementRow[], now: string) {
  const cutoff = Date.parse(now);
  return rows.flatMap(row => {
    const time = Date.parse(row.at);
    if (!Number.isFinite(time)) return [];
    const state = row.offsetDays < 0 ? "late" : row.offsetDays === 0 && time >= cutoff ? "upcoming" : "past";
    return [{ row, time, state } as const];
  }).sort((a, b) => {
    const rank = { upcoming: 0, past: 1, late: 2 };
    return rank[a.state] - rank[b.state] || (a.state === "upcoming" ? a.time - b.time : b.time - a.time);
  });
}

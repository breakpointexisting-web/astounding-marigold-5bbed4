import type { ActionItemData, DashboardSnapshot, MovementRow } from "@/lib/cockpit/dashboard-types";

const severityRank = { critical: 0, high: 1, medium: 2 };

export function deadlineDays(action: ActionItemData) {
  return action.inDays ?? action.invoiceDueInDays ?? (action.ageDays == null ? undefined : -action.ageDays);
}

/** Use only record destinations the existing cockpit knows how to open. The demo
 * can show its own alert details but has no backing reservation or invoice. */
export function selectHeroAlerts(actions: ActionItemData[], snapshot: DashboardSnapshot) {
  return actions.filter(action => {
    if (deadlineDays(action) == null) return false;
    if (snapshot.source === "demo") return true;
    if (action.kind === "late_return") {
      return snapshot.movements.returns.some(row => action.id === `ret-${row.id}`);
    }
    return Boolean(action.recordId && (action.kind === "document" || action.kind === "unpaid"));
  }).sort((a, b) => severityRank[a.severity] - severityRank[b.severity] ||
    deadlineDays(a)! - deadlineDays(b)!).slice(0, 2);
}

/** Counts are uncapped. Movement rows are a preview: never infer a count or
 * missing event time from the length of that preview. */
export function nextMovement(rows: MovementRow[], count: number | null | undefined, now: Date) {
  if (count == null || count <= 0) return;
  return rows.reduce<MovementRow | undefined>((next, row) => {
    const at = Date.parse(row.at);
    if (row.offsetDays !== 0 || !Number.isFinite(at) || at < now.getTime()) return next;
    return !next || at < Date.parse(next.at) ? row : next;
  }, undefined);
}

import { ATTENTION_IGNORED_RESERVATION_STATUSES, isOpenStatus } from "./pre-declaration";

export type DeclarationState = { status: string; periodNeedsUpdate?: boolean; createdAt: string };
export type WorkflowState = "todo" | "review" | "declared" | "closed";

export function reservationWorkflow(status: string, declarations: DeclarationState[]): WorkflowState {
  if ((ATTENTION_IGNORED_RESERVATION_STATUSES as readonly string[]).includes(status)) return "closed";
  const open = declarations.filter(d => isOpenStatus(d.status));
  if (open.some(d => d.status === "ACTIVE" && !d.periodNeedsUpdate)) return "declared";
  if (open.some(d => d.periodNeedsUpdate || d.status === "REJETEE" || d.status === "EN_ATTENTE_TRANSMISSION")) return "review";
  if (open.length || !declarations.length) return "todo";
  return "closed";
}

export function needsDepartureReminder(status: string, declarations: DeclarationState[]) {
  const state = reservationWorkflow(status, declarations);
  return state === "todo" || state === "review" ||
    (state === "closed" && !(ATTENTION_IGNORED_RESERVATION_STATUSES as readonly string[]).includes(status));
}

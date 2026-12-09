import { dateDuJourMaroc, jourCivilMaroc } from "@/lib/date-maroc";

export type CreditSnapshot = {
  totalAmount: number;
  monthlyAmount: number;
  firstDueDate: Date | string;
  payments: { amount: number; paidDate: Date | string | null }[];
};

/** La date DATE de PostgreSQL représente un jour civil, pas un instant. */
export function civilDate(value: Date | string): string {
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

export function creditPosition(credit: CreditSnapshot, now = new Date()) {
  const today = dateDuJourMaroc(now);
  const first = civilDate(credit.firstDueDate);
  const paid = credit.payments.reduce((sum, payment) => sum + payment.amount, 0);
  const remaining = Math.max(0, credit.totalAmount - paid);
  const current = jourCivilMaroc(now);
  const [startYear, startMonth, startDay] = first.split("-").map(Number);
  const months = (current.annee - startYear) * 12 + current.mois - startMonth;
  if (months < -1 || remaining === 0) return { paid, remaining, due: 0, dueDate: null };
  const lastDay = new Date(Date.UTC(current.annee, current.mois, 0)).getUTCDate();
  const dueDay = Math.min(startDay, lastDay);
  const dueDate = months < 0 ? first : `${current.annee}-${String(current.mois).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;
  // L'échéance du mois est visible sept jours avant ; les retards précédents
  // restent dus. Les paiements anticipés réduisent aussi les échéances futures.
  const daysUntilDue = Math.round((Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const installments = Math.max(0, months) + (daysUntilDue <= 7 ? 1 : 0);
  const accrued = Math.min(credit.totalAmount, Math.max(0, installments) * credit.monthlyAmount);
  return { paid, remaining, due: Math.min(remaining, Math.max(0, accrued - paid)), dueDate };
}

export function isCivilDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

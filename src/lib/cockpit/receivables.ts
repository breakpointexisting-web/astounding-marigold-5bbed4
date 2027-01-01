import type { PrismaClient } from "@prisma/client";
import { todayWindow } from "./dashboard-period";

export type CollectionFilter = "outstanding" | "overdue";

export function receivablesWhere(invoice: Pick<PrismaClient["invoice"], "fields">, scope: CollectionFilter, now: Date) {
  return {
    deletedAt: null,
    paymentStatus: { in: ["unpaid", "partial"] },
    status: { not: "cancelled" },
    totalTTC: { gt: invoice.fields.paidAmount },
    ...(scope === "overdue" && { dueDate: { lt: todayWindow(now).gte } }),
  };
}

export function unbilledWhere(reservation: Pick<PrismaClient["reservation"], "fields">) {
  return {
    status: { not: "cancelled" }, paymentStatus: { not: "paid" },
    totalTTC: { gt: reservation.fields.paidAmount },
    invoices: { none: { status: { not: "cancelled" } } },
  };
}

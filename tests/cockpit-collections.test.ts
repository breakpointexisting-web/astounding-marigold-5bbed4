import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { db, requireUser } = vi.hoisted(() => ({
  db: {
    invoice: { fields: { paidAmount: "invoice-paid" }, findMany: vi.fn() },
    reservation: { fields: { paidAmount: "reservation-paid" }, findMany: vi.fn(), aggregate: vi.fn() },
    $transaction: vi.fn(),
  },
  requireUser: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/api-auth", () => ({ requireUser }));

import { GET as billing } from "@/app/api/dashboard/cockpit/billing/route";
import { GET as invoices } from "@/app/api/invoices/route";

const request = (path: string) => new NextRequest(`http://localhost${path}`);
const signIn = (role: string) => requireUser.mockResolvedValue({ ok: true, user: { role } });

describe("listes de suivi du cockpit", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    signIn("admin");
    db.$transaction.mockImplementation((queries: Promise<unknown>[]) => Promise.all(queries));
    db.reservation.aggregate.mockResolvedValue({ _sum: { totalTTC: 5000, paidAmount: 1400 }, _count: 26 });
    db.reservation.findMany.mockResolvedValue([{ id: "r", reference: "REF", totalTTC: 200, paidAmount: 40 }]);
    db.invoice.findMany.mockResolvedValue([]);
  });

  it("paginer les dossiers ne réduit ni le montant total ni leur compteur", async () => {
    const response = await billing(request("/api/dashboard/cockpit/billing?page=1"));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ count: 26, amount: 3600, rows: [{ id: "r", reference: "REF", balance: 160 }] });
    const [aggregate] = db.reservation.aggregate.mock.calls[0];
    expect(db.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: aggregate.where, skip: 25, take: 25,
    }));
    expect(aggregate.where.invoices).toEqual({ none: { status: { not: "cancelled" } } });
  });

  it("n'autorise pas un agent sans accès aux factures à ouvrir ces files", async () => {
    signIn("agent");
    expect((await billing(request("/api/dashboard/cockpit/billing"))).status).toBe(403);
    expect((await invoices(request("/api/invoices?collection=overdue"))).status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(db.invoice.findMany).not.toHaveBeenCalled();
  });

  it("le retard de paiement exige une échéance antérieure et un solde positif", async () => {
    expect((await invoices(request("/api/invoices?collection=overdue"))).status).toBe(200);
    expect(db.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        deletedAt: null, paymentStatus: { in: ["unpaid", "partial"] }, status: { not: "cancelled" },
        totalTTC: { gt: "invoice-paid" }, dueDate: { lt: expect.any(Date) },
      },
    }));
  });
});

import { describe, expect, it } from "vitest";
import { creditPosition, isCivilDate } from "@/lib/vehicle-finance";
import { buildNotifications } from "@/lib/notifications";

const credit = { id: "c1", totalAmount: 2500, monthlyAmount: 1000, firstDueDate: "2026-01-31", createdAt: "2026-01-01T00:00:00Z", vehicle: { brand: "Dacia", model: "Logan", plate: "123" }, payments: [] as { amount: number; paidDate: string | null }[] };

describe("suivi du crédit véhicule", () => {
  it("garde le solde et ne montre l'échéance qu'à sept jours", () => {
    expect(creditPosition(credit, new Date("2026-01-20T12:00:00Z"))).toMatchObject({ paid: 0, remaining: 2500, due: 0 });
    expect(creditPosition(credit, new Date("2026-01-24T12:00:00Z"))).toMatchObject({ remaining: 2500, due: 1000, dueDate: "2026-01-31" });
  });
  it("adapte le 31 à février et conserve les échéances impayées", () => {
    expect(creditPosition(credit, new Date("2026-02-22T12:00:00Z"))).toMatchObject({ due: 2000, dueDate: "2026-02-28" });
    expect(creditPosition({ ...credit, payments: [{ amount: 1200, paidDate: null }] }, new Date("2026-03-25T12:00:00Z"))).toMatchObject({ paid: 1200, remaining: 1300, due: 1300 });
  });
  it("affiche la première échéance du mois suivant avant la fin du mois", () => {
    const nextMonth = { ...credit, firstDueDate: "2026-02-03" };
    expect(creditPosition(nextMonth, new Date("2026-01-29T12:00:00Z"))).toMatchObject({ due: 1000, dueDate: "2026-02-03" });
    expect(creditPosition(nextMonth, new Date("2026-01-20T12:00:00Z")).due).toBe(0);
  });
  it("cesse les alertes après remboursement et crée une alerte par mois", () => {
    expect(creditPosition({ ...credit, payments: [{ amount: 2500, paidDate: null }] }).remaining).toBe(0);
    const notification = buildNotifications({ credits: [credit] }, new Date("2026-02-22T12:00:00Z")).find(n => n.kind === "credit_due");
    expect(notification).toMatchObject({ id: "credit_due:c1:2026-02", view: "vehicles" });
    expect(notification?.detail).toContain("2 000");
    expect(buildNotifications({ credits: [{ ...credit, payments: [{ amount: 2500, paidDate: null }] }] }, new Date("2026-02-22T12:00:00Z")).some(n => n.kind === "credit_due")).toBe(false);
  });
  it("refuse les dates civiles invalides", () => {
    expect(isCivilDate("2026-02-30")).toBe(false);
    expect(isCivilDate("2028-02-29")).toBe(true);
  });
});

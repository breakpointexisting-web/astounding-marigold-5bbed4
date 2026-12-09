import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ requireUser: vi.fn(), count: vi.fn(), findMany: vi.fn(), logs: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/lib/db", () => ({ db: { infraction: { count: mocks.count, findMany: mocks.findMany }, auditLog: { findMany: mocks.logs } } }));
vi.mock("@/lib/audit", () => ({ logAction: vi.fn() }));
import { GET } from "@/app/api/infractions/route";
import { infractionDueLabel } from "@/lib/infraction-labels";

const request = (query: string) => GET(new NextRequest(`http://localhost/api/infractions?${query}`));

describe("filtres des dossiers d'infraction", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requireUser.mockResolvedValue({ ok: true, user: { role: "admin" } });
    mocks.count.mockResolvedValue(1);
    mocks.findMany.mockResolvedValue([{ id: "i1", type: "speeding", amount: 12345, amountPaid: 2345, description: "Texte conservé" }]);
    mocks.logs.mockResolvedValue([]);
  });
  it("filtre le type et les bornes exactes avant pagination sans changer les données", async () => {
    const response = await request("type=speeding&minAmount=12345&maxAmount=12345&group=type&sort=amount&dir=asc&page=2&pageSize=10");
    expect(response.status).toBe(200);
    expect(mocks.findMany.mock.calls[0][0]).toMatchObject({ where: { type: "speeding", amount: { gte: 12345, lte: 12345 } }, orderBy: [{ type: "asc" }, { amount: "asc" }, { id: "asc" }], skip: 10, take: 10 });
    expect(mocks.count.mock.calls[0][0].where).toEqual(mocks.findMany.mock.calls[0][0].where);
    expect((await response.json()).items[0]).toMatchObject({ amount: 12345, amountPaid: 2345, description: "Texte conservé" });
  });
  it("recherche aussi les libellés de type en français et en arabe", async () => {
    await request(`search=${encodeURIComponent("exces de vitesse")}`);
    expect(mocks.findMany.mock.calls[0][0].where.OR).toContainEqual({ type: { in: ["speeding"] } });
    await request(`search=${encodeURIComponent("تجاوز السرعة")}`);
    expect(mocks.findMany.mock.calls[1][0].where.OR).toContainEqual({ type: { in: ["speeding"] } });
  });
  it("rejette une borne invalide ou inversée et un type inconnu", async () => {
    for (const query of ["minAmount=-1", "minAmount=1.5", "maxAmount=2147483648", "minAmount=20&maxAmount=10", "type=inconnu"]) {
      expect((await request(query)).status).toBe(400);
    }
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
  it("préserve la requête historique sans nouveaux paramètres", async () => {
    await request("");
    expect(mocks.findMany.mock.calls[0][0]).toMatchObject({ where: {}, orderBy: { offenseDate: "desc" }, skip: 0, take: 10 });
  });
  it("affiche le délai exact sans arrondir en mois", () => {
    expect(infractionDueLabel(45, "fr")).toBe("Dans 45 jours");
    expect(infractionDueLabel(45, "ar")).toContain("45");
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { findMany, requireUser } = vi.hoisted(() => ({ findMany: vi.fn(), requireUser: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { reservation: { findMany } } }));
vi.mock("@/lib/api-auth", () => ({ requireUser }));
import { GET } from "@/app/api/dashboard/search/reservations/route";
import { reservationSearchDay } from "@/lib/cockpit/reservation-search";

const request = (q: string) => GET(new NextRequest(`http://localhost/api/dashboard/search/reservations?q=${encodeURIComponent(q)}`));
const row = (n: number) => ({ id: `id-${n}`, reference: `RES-${n}`, status: "active", startDate: new Date("2026-11-02T12:00:00Z"), endDate: new Date("2026-11-04T12:00:00Z"), vehicle: { brand: "Renault", model: "Clio 5", plate: "34567-A-8" } });

describe("API de recherche des réservations", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireUser.mockResolvedValue({ ok: true, user: { role: "admin" } });
    findMany.mockResolvedValue([]);
  });
  it("refuse les visiteurs et les rôles sans accès sans interroger les réservations", async () => {
    const response = new Response(null, { status: 401 });
    requireUser.mockResolvedValueOnce({ ok: false, response });
    expect(await request("Clio")).toBe(response);
    requireUser.mockResolvedValueOnce({ ok: true, user: { role: "comptable" } });
    expect((await request("Clio")).status).toBe(403);
    expect(findMany).not.toHaveBeenCalled();
  });
  it("recherche toutes les périodes chevauchant la journée et exclut les annulations", async () => {
    findMany.mockResolvedValue(Array.from({ length: 45 }, (_, i) => row(i)));
    const response = await request("03/11/2026");
    const results = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(results).toHaveLength(45);
    expect(results[0]).toMatchObject({ id: "r-id-0", kind: "reservation", label: "RES-0", plate: "34567-A-8", reservationStatus: "active" });
    expect(results[0].meta).toContain("Renault Clio 5");
    const args = findMany.mock.calls[0][0];
    const { start, end } = reservationSearchDay({ annee: 2026, mois: 11, jour: 3 });
    expect(args.where).toEqual({ status: { not: "cancelled" }, startDate: { lt: end }, endDate: { gte: start } });
    expect(args).not.toHaveProperty("take");
  });
  it("recherche chaque terme du véhicule ou la référence sans plafonner les résultats", async () => {
    await request("Renault Clio");
    const args = findMany.mock.calls[0][0];
    expect(args.where.OR[0]).toEqual({ reference: { contains: "Renault Clio", mode: "insensitive" } });
    const terms = args.where.OR[1].AND;
    expect(terms).toHaveLength(2);
    expect(terms[0].OR[0].vehicle.is.brand.contains).toBe("Renault");
    expect(terms[1].OR[1].vehicle.is.model.contains).toBe("Clio");
    expect(terms[1].OR[2].vehicle.is.plate.contains).toBe("Clio");
    expect(args).not.toHaveProperty("take");
  });
  it("rejette les dates incorrectes et ne révèle pas les erreurs internes", async () => {
    expect((await request("31/02/2026")).status).toBe(400);
    expect(findMany).not.toHaveBeenCalled();
    findMany.mockRejectedValueOnce(new Error("secret database detail"));
    const response = await request("Clio");
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
  });
});

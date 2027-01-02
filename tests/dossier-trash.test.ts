import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), audit: vi.fn(),
  invoice: { findMany: vi.fn(), updateMany: vi.fn(), count: vi.fn(), create: vi.fn() },
  infraction: { findMany: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
  sinistre: { findMany: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("@/lib/api-auth", () => ({ requireAdmin: mocks.guard, requireUser: mocks.guard }));
vi.mock("@/lib/audit", () => ({ logAction: mocks.audit }));
vi.mock("@/lib/db", () => ({ db: { invoice: mocks.invoice, infraction: mocks.infraction, sinistre: mocks.sinistre } }));

import { GET, POST } from "@/app/api/record-trash/[module]/route";
import { GET as invoices, POST as createInvoice } from "@/app/api/invoices/route";
import { GET as claims } from "@/app/api/sinistres/route";
import { GET as infractions } from "@/app/api/infractions/route";
import { GET as accountingExport } from "@/app/api/invoices/export/route";

const request = (path: string) => new NextRequest(`http://localhost${path}`);
const context = (module: string) => ({ params: Promise.resolve({ module }) });
const post = (module: string, action: string, id: unknown) =>
  POST(new NextRequest("http://localhost/api/record-trash", { method: "POST", body: JSON.stringify({ action, id }) }), context(module));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ ok: true, user: { role: "admin", agency: "Casablanca" } });
  mocks.invoice.findMany.mockResolvedValue([]);
  mocks.infraction.findMany.mockResolvedValue([]);
  mocks.infraction.count.mockResolvedValue(0);
  mocks.sinistre.findMany.mockResolvedValue([]);
});

describe("corbeille des dossiers", () => {
  it("applique la permission administrateur avant toute opération", async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
    expect((await post("invoices", "trash", "inv")).status).toBe(403);
    expect((await GET(request("/api/record-trash/invoices"), context("invoices"))).status).toBe(403);
    expect(mocks.invoice.updateMany).not.toHaveBeenCalled();
    expect(mocks.invoice.findMany).not.toHaveBeenCalled();
  });

  it("met une facture à la corbeille et la restaure sans toucher à ses données", async () => {
    mocks.invoice.updateMany.mockResolvedValue({ count: 1 });
    expect((await post("invoices", "trash", "inv")).status).toBe(200);
    expect(mocks.invoice.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: "inv", deletedAt: null }, data: { deletedAt: expect.any(Date) },
    });
    expect((await post("invoices", "restore", "inv")).status).toBe(200);
    expect(mocks.invoice.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: "inv", deletedAt: { not: null } }, data: { deletedAt: null },
    });
    expect(mocks.audit).toHaveBeenCalledTimes(2);
  });

  it("autorise le retrait d’une infraction sans condition de statut ni de paiement", async () => {
    mocks.infraction.updateMany.mockResolvedValue({ count: 1 });
    expect((await post("infractions", "trash", "inf")).status).toBe(200);
    expect(mocks.infraction.updateMany).toHaveBeenCalledWith({
      where: { id: "inf", deletedAt: null }, data: { deletedAt: expect.any(Date) },
    });
  });

  it("limite la corbeille des sinistres et ses écritures à l’agence de l’utilisateur", async () => {
    const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    mocks.sinistre.updateMany.mockResolvedValue({ count: 0 });
    expect((await post("sinistres", "trash", id)).status).toBe(404);
    expect(mocks.sinistre.updateMany).toHaveBeenCalledWith({
      where: { id, agencyId: "Casablanca", deletedAt: null }, data: { deletedAt: expect.any(Date) },
    });
    expect(mocks.audit).not.toHaveBeenCalled();
    expect((await GET(request("/api/record-trash/sinistres?page=2"), context("sinistres"))).status).toBe(200);
    expect(mocks.sinistre.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { agencyId: "Casablanca", deletedAt: { not: null } }, skip: 25, take: 26,
    }));
  });

  it("affiche les numéros des factures dans la corbeille et signale la page suivante", async () => {
    mocks.invoice.findMany.mockResolvedValue(Array.from({ length: 26 }, (_, index) => ({
      id: String(index), number: `FACT-${index}`, deletedAt: new Date("2026-12-31T12:00:00Z"),
    })));
    const response = await GET(request("/api/record-trash/invoices"), context("invoices"));
    const body = await response.json();
    expect(body.hasMore).toBe(true);
    expect(body.items).toHaveLength(25);
    expect(body.items[0]).toEqual({ id: "0", reference: "FACT-0", deletedAt: "2026-12-31T12:00:00.000Z" });
  });

  it("rejette les opérations et identifiants inconnus", async () => {
    expect((await post("sinistres", "trash", "invalid")).status).toBe(400);
    expect((await post("invoices", "erase", "inv")).status).toBe(400);
    expect((await post("audit", "trash", "inv")).status).toBe(404);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("séparation des listes courantes et des archives", () => {
  it("exclut les dossiers en corbeille des trois registres", async () => {
    await invoices(request("/api/invoices"));
    await claims(request("/api/sinistres"));
    await infractions(request("/api/infractions"));
    for (const model of [mocks.invoice, mocks.sinistre, mocks.infraction]) {
      expect(model.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ deletedAt: null }) }));
    }
  });

  it("conserve les factures retirées dans la séquence et l’export comptable", async () => {
    mocks.invoice.count.mockResolvedValue(17);
    mocks.invoice.create.mockResolvedValue({ id: "new", number: "FACT-0000-0018" });
    const response = await createInvoice(new NextRequest("http://localhost/api/invoices", {
      method: "POST", body: JSON.stringify({ clientName: "Fixture", lines: [] }),
    }));
    expect(response.status).toBe(201);
    expect(mocks.invoice.count).toHaveBeenCalledWith({ where: { number: { startsWith: expect.stringMatching(/^FACT-/) } } });
    await accountingExport(request("/api/invoices/export?year=2026"));
    expect(mocks.invoice.findMany.mock.calls[0][0].where).not.toHaveProperty("deletedAt");
  });
});

import { describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { BackupError, generateBackup, parseBackupRequest } from "@/lib/backup-workbook";
import { POST } from "@/app/api/backup/export/route";

const mocks = vi.hoisted(() => ({ transaction: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { $transaction: mocks.transaction } }));
vi.mock("@/lib/api-auth", () => ({ requireAdmin: mocks.requireAdmin }));

const req = (data: unknown) => new NextRequest("http://localhost/api/backup/export", {
  method: "POST", body: JSON.stringify(data),
});

describe("sauvegarde Excel", () => {
  it("refuse une date impossible, un filtre non pertinent ou une table arbitraire", () => {
    for (const input of [
      { table: "public.User" }, { table: "reservations", from: "2026-02-30", to: "2026-03-01" },
      { table: "all", from: "2026-12-01", to: "2026-12-02" }, { table: "clients", from: "2026-12-01" },
    ]) expect(() => parseBackupRequest(input)).toThrow(BackupError);
    const bounds = parseBackupRequest({ table: "reservations", from: "2026-12-09", to: "2026-12-09" }).bounds!;
    const civil = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    expect(bounds.map(d => civil.format(d))).toEqual(["2026-12-09 00:00:00", "2026-12-10 00:00:00"]);
  });

  it("refuse un non-admin avant toute lecture d’export", async () => {
    mocks.transaction.mockClear();
    mocks.requireAdmin.mockResolvedValueOnce({ ok: false, response: new NextResponse(null, { status: 403 }) });
    expect((await POST(req({ table: "all" }))).status).toBe(403);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("signale la RLS avant toute lecture de lignes, y compris pour la connexion propriétaire", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({ ok: true, user: { agency: "Test" } });
    const query = vi.fn().mockResolvedValueOnce([{ name: "TasrihPreDeclaration", rls: true, canSelect: true }]);
    mocks.transaction.mockImplementationOnce(fn => fn({ $executeRaw: vi.fn(), $queryRaw: query }));
    const response = await POST(req({ table: "pre-declarations" }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ code: "RLS", tables: ["pre-declarations"] });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("refuse une politique qui ne lie pas la session à l’admin actif", async () => {
    const uid = "11111111-1111-4111-8111-111111111111";
    const query = vi.fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ valid: true }])
      .mockResolvedValueOnce([{ name: "TasrihPlateLetterMap", rls: true, canSelect: true, backupPolicy: true,
        backupExpression: `(auth.uid() = '${uid}'::uuid)`, restrictivePolicy: false },
        { name: "User", rls: false, canSelect: true }]);
    mocks.transaction.mockImplementationOnce(fn => fn({ $executeRaw: vi.fn(), $queryRaw: query }));
    await expect(generateBackup(parseBackupRequest({ table: "tasrih-letters" }), { id: "admin", agency: "Test" },
      { sub: uid, role: "atlas_backup_readonly", atlas_admin_id: "admin", atlas_agency: "Test" }))
      .rejects.toMatchObject({ code: "RLS", tables: ["tasrih-letters"] });
  });

  it("produit 1001 lignes, garde les montants numériques et neutralise une formule", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({ ok: true, user: { agency: "Test" } });
    const rows = Array.from({ length: 1001 }, (_, i) => ({
      id: String(i + 1000), title: "Été · العربية", amountTTC: 123, description: " =2+2",
    }));
    const query = vi.fn()
      .mockResolvedValueOnce([{ name: "VehicleExpense", rls: false, canSelect: true }])
      .mockResolvedValueOnce([{ count: BigInt(1001) }])
      .mockResolvedValueOnce(rows.slice(0, 1000))
      .mockResolvedValueOnce(rows.slice(1000));
    mocks.transaction.mockImplementationOnce(fn => fn({ $executeRaw: vi.fn(), $queryRaw: query }));
    const response = await POST(req({ table: "expenses" }));
    expect(response.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await response.arrayBuffer());
    const sheet = wb.getWorksheet("Dépenses")!;
    expect(sheet.rowCount).toBe(1002);
    expect(sheet.getRow(1002).values).toEqual(expect.arrayContaining(["2000", "Été · العربية", 123, "' =2+2"]));
    expect(sheet.views[0].state).toBe("frozen");
    expect(sheet.autoFilter).toBeTruthy();
    expect(wb.getWorksheet("Résumé")?.getRow(7).values).toEqual(expect.arrayContaining(["Dépenses", 1001]));
  });
});

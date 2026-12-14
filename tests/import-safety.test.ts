import { afterEach, describe, expect, it, vi } from "vitest";
import { importTarget, validateImportActor, verifyImportTarget } from "../scripts/import-safety.mjs";

const url = "postgresql://user@localhost:5432/testdb";
const token = "abcdefghijklmnop";

function confirmTestTarget() {
  vi.stubEnv("FINANCE_DB_TARGET", "test");
  vi.stubEnv("FINANCE_DB_NAME", "testdb");
  vi.stubEnv("FINANCE_DB_HOST", "localhost");
  vi.stubEnv("FINANCE_DB_MARKER", token);
  vi.stubEnv("FINANCE_IMPORT_ACTOR", "admin");
}

afterEach(() => vi.unstubAllEnvs());

describe("import target protection", () => {
  it("rejects missing confirmation, production and the wrong host", () => {
    confirmTestTarget();
    vi.stubEnv("FINANCE_DB_TARGET", "");
    expect(() => importTarget(url)).toThrow();
    vi.stubEnv("FINANCE_DB_TARGET", "production");
    expect(() => importTarget(url)).toThrow();
    vi.stubEnv("FINANCE_DB_TARGET", "test");
    expect(() => importTarget("postgresql://user@elsewhere:5432/testdb")).toThrow();
  });

  it("checks the database marker before import", async () => {
    confirmTestTarget();
    const target = importTarget(url);
    const query = vi.fn().mockResolvedValueOnce([{ name: "testdb", marker: `finance-nonprod:test:${token}`, fallback: false }]);
    const db = { $queryRaw: query } as never;
    await expect(verifyImportTarget(db, target)).resolves.toBeUndefined();
    query.mockResolvedValueOnce([{ name: "testdb", marker: "finance-nonprod:production:other", fallback: false }]);
    await expect(verifyImportTarget(db, target)).rejects.toThrow();
  });

  it("requires an active administrator before importing vehicles", async () => {
    const findUnique = vi.fn().mockResolvedValueOnce({ role: "admin", active: true })
      .mockResolvedValueOnce({ role: "agent", active: true })
      .mockResolvedValueOnce({ role: "admin", active: false });
    const db = { user: { findUnique } } as never;
    await expect(validateImportActor(db, "admin")).resolves.toBeUndefined();
    await expect(validateImportActor(db, "agent")).rejects.toThrow();
    await expect(validateImportActor(db, "inactive")).rejects.toThrow();
  });
});

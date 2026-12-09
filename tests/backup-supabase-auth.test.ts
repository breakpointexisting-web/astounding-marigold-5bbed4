import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticateBackupIdentity } from "@/lib/backup-supabase-auth";

const uid = "11111111-1111-4111-8111-111111111111";
const token = (claims: object) => ["header", Buffer.from(JSON.stringify(claims)).toString("base64url"), "signature"].join(".");
const goodClaims = { sub: uid, role: "authenticated", app_metadata: { agency: "Casablanca" } };
const goodUser = { id: uid, email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: { agency: "Casablanca" } };
const ok = (data: object, status = 200) => new Response(JSON.stringify(data), { status });

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("identité Supabase pour la sauvegarde", () => {
  function config() {
    vi.stubEnv("SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("SUPABASE_ANON_KEY", "public-example");
    vi.stubEnv("BACKUP_SUPABASE_UID", uid);
  }
  it("utilise les revendications après vérification par Supabase", async () => {
    config();
    const fetcher = vi.fn().mockResolvedValueOnce(ok({ access_token: token(goodClaims) })).mockResolvedValueOnce(ok(goodUser));
    vi.stubGlobal("fetch", fetcher);
    expect(await authenticateBackupIdentity({ email: "admin@example.test", password: "synthetic" }, "Casablanca")).toEqual(goodClaims);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("refuse un utilisateur non vérifié ou une agence incohérente", async () => {
    config();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ access_token: token(goodClaims) })).mockResolvedValueOnce(ok({ ...goodUser, id: "22222222-2222-4222-8222-222222222222" })));
    await expect(authenticateBackupIdentity({ email: "x", password: "x" }, "Casablanca")).rejects.toMatchObject({ code: "AUTH_INVALID" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ access_token: token(goodClaims) })).mockResolvedValueOnce(ok(goodUser)));
    await expect(authenticateBackupIdentity({ email: "x", password: "x" }, "Rabat")).rejects.toMatchObject({ code: "AUTH_AGENCY" });
  });
  it("signale une panne réseau sans exposer les identifiants", async () => {
    config();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("secret technique")));
    await expect(authenticateBackupIdentity({ email: "x", password: "x" }, "Casablanca")).rejects.toMatchObject({ code: "AUTH_NETWORK" });
  });
  it("refuse un jeton de rôle élevé ou rejeté par Supabase", async () => {
    config();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ access_token: token({ ...goodClaims, role: "service_role" }) })).mockResolvedValueOnce(ok(goodUser)));
    await expect(authenticateBackupIdentity({ email: "x", password: "x" }, "Casablanca")).rejects.toMatchObject({ code: "AUTH_AGENCY" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(ok({ access_token: token(goodClaims) })).mockResolvedValueOnce(ok({}, 401)));
    await expect(authenticateBackupIdentity({ email: "x", password: "x" }, "Casablanca")).rejects.toMatchObject({ code: "AUTH_INVALID" });
  });
});

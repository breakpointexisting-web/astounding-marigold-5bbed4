import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { authenticateBackupIdentity, BackupIdentityError } from "@/lib/backup-supabase-auth";
import { BackupError, generateBackup, parseBackupRequest } from "@/lib/backup-workbook";

export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new BackupError("INVALID");
    const { credentials, ...request } = body as Record<string, unknown>;
    let claims: Awaited<ReturnType<typeof authenticateBackupIdentity>> | undefined;
    if (credentials !== undefined) {
      if (!credentials || typeof credentials !== "object" || Array.isArray(credentials) ||
          Object.keys(credentials).some(key => !["email", "password"].includes(key))) throw new BackupError("INVALID");
      const { email, password } = credentials as Record<string, unknown>;
      if (typeof email !== "string" || typeof password !== "string") throw new BackupError("INVALID");
      claims = await authenticateBackupIdentity({ email, password }, admin.user.agency);
    }
    const { bytes, filename } = await generateBackup(parseBackupRequest(request), admin.user, claims);
    return new Response(bytes, { headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof BackupIdentityError) {
      return Response.json({ code: error.code }, { status: (error.code === "AUTH_CONFIG" || error.code === "AUTH_NETWORK") ? 503 : 403, headers });
    }
    if (error instanceof BackupError) {
      const status = { INVALID: 400, RLS: 403, MISSING: 409, VOLUME: 413, CELL: 422, COUNT: 409 }[error.code];
      return Response.json({ code: error.code, tables: error.tables }, { status, headers });
    }
    return Response.json({ code: "FAILED" }, { status: 503, headers });
  }
}

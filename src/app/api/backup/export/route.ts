import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { BackupError, generateBackup, parseBackupRequest } from "@/lib/backup-workbook";

export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin.ok) return admin.response;
  try {
    const body: unknown = await req.json().catch(() => null);
    const { bytes, filename } = await generateBackup(parseBackupRequest(body), admin.user.agency);
    return new Response(bytes, { headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    if (error instanceof BackupError) {
      const status = { INVALID: 400, RLS: 403, MISSING: 409, VOLUME: 413, CELL: 422, COUNT: 409 }[error.code];
      return Response.json({ code: error.code, tables: error.tables }, { status, headers });
    }
    return Response.json({ code: "FAILED" }, { status: 503, headers });
  }
}

import { PrismaClient } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { canModify, PERMISSIONS, type Role } from "@/lib/permissions";

let client: PrismaClient | undefined;
export function financeDb() {
  const url = process.env.FINANCE_DATABASE_URL;
  if (!url) throw new Error("Finance database not configured");
  return client ??= new PrismaClient({ datasourceUrl: url, log: [] });
}

export function financeResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function financeAccess(req: NextRequest, purpose: "report" | "fleet" | "fleet-edit" = "report") {
  const session = await requireUser(req);
  if (!session.ok) return { ok: false as const, response: financeResponse({ error: "Authentification requise." }, 401) };
  const { id, role } = session.user;
  const allowed = purpose === "fleet-edit" ? role === "admin" : purpose === "fleet" ? canModify(role,"vehicles") :
    Object.hasOwn(PERMISSIONS, role) && PERMISSIONS[role as Role].canAccessAccounting;
  if (!allowed) return { ok: false as const, response: financeResponse({ error: "Accès refusé." }, 403) };
  const memberships = await financeDb().agencyAccess.findMany({
    where: { userId: id }, select: { agency: { select: { id: true, name: true } } }, orderBy: { agency: { name: "asc" } },
  });
  if (!memberships.length) return { ok: false as const, response: financeResponse({ error: "Aucune agence autorisée." }, 403) };
  return { ok: true as const, userId: id, agencies: memberships.map(({ agency }) => agency) };
}

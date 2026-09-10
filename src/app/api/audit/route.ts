import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-auth";

// GET /api/audit — Liste des logs avec filtres
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const entity = searchParams.get("entity");
  const userEmail = searchParams.get("userEmail");
  const limit = parseInt(searchParams.get("limit") || "100");

  const where: any = {};
  if (action && action !== "all") where.action = action;
  if (entity && entity !== "all") where.entity = entity;
  if (userEmail && userEmail !== "all") where.userEmail = userEmail;

  const logs = await db.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json(logs);
}

// DELETE /api/audit — Vider le journal (admin only)
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;
  await db.auditLog.deleteMany({});
  return NextResponse.json({ success: true });
}

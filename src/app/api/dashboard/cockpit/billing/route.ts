import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { db } from "@/lib/db";
import { canAccess } from "@/lib/permissions";
import { unbilledWhere } from "@/lib/cockpit/receivables";

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  if (!canAccess(auth.user.role, "reservations") || !canAccess(auth.user.role, "invoices")) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const where = unbilledWhere(db.reservation);
  const value = req.nextUrl.searchParams.get("page") ?? "0";
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 0 || page > Math.floor(2147483647 / 25)) {
    return NextResponse.json({ error: "Page invalide." }, { status: 400 });
  }
  const [total, records] = await db.$transaction([
    db.reservation.aggregate({ where, _sum: { totalTTC: true, paidAmount: true }, _count: true }),
    db.reservation.findMany({
      where, select: { id: true, reference: true, totalTTC: true, paidAmount: true },
      orderBy: [{ startDate: "asc" }, { id: "asc" }], skip: page * 25, take: 25,
    }),
  ]);
  return NextResponse.json({
    count: total._count,
    amount: (total._sum.totalTTC ?? 0) - (total._sum.paidAmount ?? 0),
    rows: records.map(r => ({ id: r.id, reference: r.reference, balance: r.totalTTC - r.paidAmount })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

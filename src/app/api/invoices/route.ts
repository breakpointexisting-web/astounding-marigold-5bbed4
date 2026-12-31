import { NextRequest, NextResponse } from "next/server";
import { logAction } from "@/lib/audit";
import { requireUser } from "@/lib/api-auth";
import { canAccess } from "@/lib/permissions";
import { receivablesWhere } from "@/lib/cockpit/receivables";
import { db } from "@/lib/db";

// GET /api/invoices — Liste avec filtres
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const paymentStatus = searchParams.get("paymentStatus");
  const search = searchParams.get("search");
  const scope = searchParams.get("collection");
  if (scope === "outstanding" || scope === "overdue") {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;
    if (!canAccess(auth.user.role, "invoices")) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
    const invoices = await db.invoice.findMany({
      where: receivablesWhere(db.invoice, scope, new Date()),
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    });
    return NextResponse.json(invoices, { headers: { "Cache-Control": "private, no-store" } });
  }

  const where: any = { deletedAt: null };
  if (status && status !== "all") where.status = status;
  if (paymentStatus && paymentStatus !== "all") where.paymentStatus = paymentStatus;
  if (search) {
    where.OR = [
      { number: { contains: search } },
      { clientName: { contains: search } },
      { clientCompany: { contains: search } },
      { clientCin: { contains: search } },
      { vehicleLabel: { contains: search } },
    ];
  }

  const invoices = await db.invoice.findMany({
    where,
    orderBy: { issueDate: "desc" },
  });

  return NextResponse.json(invoices);
}

// POST /api/invoices — Création manuelle
export async function POST(req: NextRequest) {
  const body = await req.json();

  // Calcul des totaux depuis les lignes
  const lines = body.lines || [];
  const subtotalHT = lines.reduce((sum: number, l: any) => sum + (l.totalHT || l.unitPriceHT * l.quantity), 0);
  const tvaRate = 0.20;
  const tvaAmount = Math.round(subtotalHT * tvaRate);
  const totalTTC = subtotalHT + tvaAmount;

  // Numérotation séquentielle annuelle
  const year = new Date().getFullYear();
  const count = await db.invoice.count({
    where: { number: { startsWith: `FACT-${year}-` } },
  });
  const number = `FACT-${year}-${String(count + 1).padStart(4, "0")}`;

  // Date d'échéance par défaut : 30 jours
  const issueDate = body.issueDate ? new Date(body.issueDate) : new Date();
  const dueDate = body.dueDate ? new Date(body.dueDate) : new Date(issueDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  const invoice = await db.invoice.create({
    data: {
      number,
      reservationId: body.reservationId || null,
      clientId: body.clientId || null,
      clientName: body.clientName,
      clientCin: body.clientCin || null,
      clientPhone: body.clientPhone || null,
      clientEmail: body.clientEmail || null,
      clientAddress: body.clientAddress || null,
      clientCity: body.clientCity || null,
      clientCompany: body.clientCompany || null,
      clientIce: body.clientIce || null,
      vehicleLabel: body.vehicleLabel || null,
      startDate: body.startDate ? new Date(body.startDate) : null,
      endDate: body.endDate ? new Date(body.endDate) : null,
      days: body.days || null,
      lines: JSON.stringify(lines),
      subtotalHT,
      tvaRate,
      tvaAmount,
      totalTTC,
      paymentStatus: body.paymentStatus || "unpaid",
      paymentMethod: body.paymentMethod || null,
      paidAmount: body.paidAmount ? parseInt(body.paidAmount) : 0,
      depositAmount: body.depositAmount ? parseInt(body.depositAmount) : 0,
      depositStatus: body.depositStatus || "pending",
      status: body.status || "issued",
      notes: body.notes || null,
      issueDate,
      dueDate,
    },
  });

  await logAction({ action: "create", entity: "invoice", entityId: invoice.id, entityLabel: invoice.number });
  return NextResponse.json(invoice, { status: 201 });
}

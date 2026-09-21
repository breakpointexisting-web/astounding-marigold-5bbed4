import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/accounting — Statistiques comptables pour le dashboard
export async function GET(req: NextRequest) {
  const now = new Date();
  const year = now.getFullYear();

  // TVA collectée par mois (année en cours)
  const startOfYear = new Date(year, 0, 1);
  const invoices = await db.invoice.findMany({
    where: {
      issueDate: { gte: startOfYear },
      status: { not: "cancelled" },
    },
    select: {
      issueDate: true,
      subtotalHT: true,
      tvaAmount: true,
      totalTTC: true,
      paymentStatus: true,
    },
  });

  const monthlyTVA: { month: string; tva: number; revenue: number; paid: number }[] = [];
  const monthNames = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];

  for (let m = 0; m < 12; m++) {
    const monthStart = new Date(year, m, 1);
    const monthEnd = new Date(year, m + 1, 1);
    const monthInvoices = invoices.filter(
      (i) => i.issueDate >= monthStart && i.issueDate < monthEnd
    );
    monthlyTVA.push({
      month: monthNames[m],
      tva: monthInvoices.reduce((s, i) => s + i.tvaAmount, 0),
      revenue: monthInvoices.reduce((s, i) => s + i.subtotalHT, 0),
      paid: monthInvoices.filter(i => i.paymentStatus === "paid").reduce((s, i) => s + i.totalTTC, 0),
    });
  }

  // Stats globales année
  const totalTVA = invoices.reduce((s, i) => s + i.tvaAmount, 0);
  const totalHT = invoices.reduce((s, i) => s + i.subtotalHT, 0);
  const totalTTC = invoices.reduce((s, i) => s + i.totalTTC, 0);
  const totalUnpaid = invoices
    .filter(i => i.paymentStatus !== "paid")
    .reduce((s, i) => s + i.totalTTC, 0);

  // Top clients par revenu
  const topClients = await db.invoice.groupBy({
    by: ["clientName"],
    where: {
      issueDate: { gte: startOfYear },
      status: { not: "cancelled" },
    },
    _sum: { totalTTC: true },
    _count: true,
    orderBy: { _sum: { totalTTC: "desc" } },
    take: 5,
  });

  return NextResponse.json({
    year,
    monthlyTVA,
    summary: {
      totalHT,
      totalTVA,
      totalTTC,
      totalUnpaid,
      invoiceCount: invoices.length,
    },
    topClients: topClients.map(c => ({
      name: c.clientName,
      totalTTC: c._sum.totalTTC || 0,
      count: c._count,
    })),
  });
}

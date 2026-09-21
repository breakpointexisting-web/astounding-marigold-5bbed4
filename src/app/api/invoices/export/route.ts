import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/invoices/export — Export comptable CSV (format Sage/Ciel compatible)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const year = searchParams.get("year") || String(new Date().getFullYear());
  const status = searchParams.get("status") || "all";

  const where: any = {
    issueDate: {
      gte: new Date(`${year}-01-01`),
      lte: new Date(`${year}-12-31T23:59:59`),
    },
  };
  if (status !== "all") where.status = status;

  const invoices = await db.invoice.findMany({
    where,
    orderBy: { issueDate: "asc" },
  });

  // En-têtes CSV format comptable marocain
  // Format compatible Sage / Ciel : journal de ventes
  const headers = [
    "Date piece",
    "N° piece",
    "Compte general",
    "Compte tiers",
    "Libelle",
    "Debit",
    "Credit",
    "Centre de cout",
    "Date echeance",
    "Statut",
  ];

  const rows: string[] = [headers.join(";")];

  // Comptes comptables standards pour agence de location au Maroc
  const COMPTE_CLIENT = "4110000"; // Clients - Ventes au Maroc
  const COMPTE_VENTE_LOCATION = "7060000"; // Prestations de services
  const COMPTE_TVA = "4455600"; // TVA facturée
  const COMPTE_BANQUE = "5140000"; // Banque

  invoices.forEach((inv) => {
    const dateStr = formatDate(inv.issueDate).split("/").reverse().join("/"); // YYYY/MM/DD
    const dueStr = formatDate(inv.dueDate || inv.issueDate).split("/").reverse().join("/");
    const statut = inv.paymentStatus === "paid" ? "PAYEE" : inv.paymentStatus === "partial" ? "PARTIEL" : "IMPAYEE";

    // Ligne 1 : Débit client (total TTC)
    rows.push([
      dateStr,
      inv.number,
      COMPTE_CLIENT,
      inv.clientId || "",
      `Facture ${inv.number} - ${inv.clientName}`.replace(/;/g, ","),
      inv.totalTTC.toFixed(2),
      "0.00",
      "",
      dueStr,
      statut,
    ].join(";"));

    // Ligne 2 : Crédit vente (HT)
    rows.push([
      dateStr,
      inv.number,
      COMPTE_VENTE_LOCATION,
      "",
      `Vente location - ${inv.number}`.replace(/;/g, ","),
      "0.00",
      inv.subtotalHT.toFixed(2),
      "",
      dueStr,
      statut,
    ].join(";"));

    // Ligne 3 : Crédit TVA
    rows.push([
      dateStr,
      inv.number,
      COMPTE_TVA,
      "",
      `TVA 20% - ${inv.number}`.replace(/;/g, ","),
      "0.00",
      inv.tvaAmount.toFixed(2),
      "",
      dueStr,
      statut,
    ].join(";"));
  });

  // Ligne de total
  const totalDebit = invoices.reduce((s, i) => s + i.totalTTC, 0);
  const totalCredit = invoices.reduce((s, i) => s + i.subtotalHT + i.tvaAmount, 0);
  rows.push("");
  rows.push(`;;TOTAL;${invoices.length} facture(s);;${totalDebit.toFixed(2)};${totalCredit.toFixed(2)};;;`);

  const csv = "\uFEFF" + rows.join("\n"); // BOM UTF-8 pour Excel

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="export-comptable-${year}.csv"`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

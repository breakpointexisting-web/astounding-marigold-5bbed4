import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import PDFDocument from "pdfkit";
import { getAgencySettings } from "@/lib/agency";
import { formatMAD, formatDate } from "@/lib/format";

// GET /api/invoices/[id]/pdf — Facture 1 page, en-tête épuré
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const invoice = await db.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
  }

  const lines: Array<{ designation: string; quantity: number; unitPriceHT: number; totalHT: number }> = JSON.parse(invoice.lines);

  const agency = await getAgencySettings();

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 40, bottom: 40, left: 50, right: 50 },
    info: { Title: `Facture ${invoice.number}`, Author: "AHMED-RED-CARS", Subject: "Facture" },
  });

  doc.registerFont("DejaVu", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf");
  doc.registerFont("DejaVu-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf");
  doc.font("DejaVu");

  const buffers: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 100;

  // ============ HEADER (même style que contrat) ============
  doc.rect(0, 0, pageWidth, 70).fill("#1f2937");

  try {
    doc.image("/home/z/my-project/public/logo-agence-small.png", 45, 15, { fit: [40, 40] });
  } catch (e) {}

  doc.fillColor("#FFFFFF").font("DejaVu-Bold").fontSize(15).text(agency.name, 95, 18);
  doc.font("DejaVu").fontSize(7.5).fillColor("#d1d5db");
  doc.text(`Agence de location · ${agency.city}, Maroc · Tél : ${agency.phone}`, 95, 38);
  doc.text(`ICE : ${agency.ice} · IF : ${agency.ifNumber} · Patente : ${agency.patente}`, 95, 49);

  doc.fillColor("#FFFFFF").font("DejaVu-Bold").fontSize(10);
  doc.text("FACTURE", pageWidth - 190, 18, { width: 145, align: "right" });
  doc.font("DejaVu").fontSize(8.5).fillColor("#d1d5db");
  doc.text(`N° ${invoice.number}`, pageWidth - 190, 34, { width: 145, align: "right" });
  doc.text(`Date : ${formatDate(invoice.issueDate)}`, pageWidth - 190, 47, { width: 145, align: "right" });

  doc.fillColor("#000000");

  // ============ ÉMETTEUR + DESTINATAIRE (compact) ============
  let y = 85;

  // Émetteur (gauche)
  doc.font("DejaVu-Bold").fontSize(7).fillColor("#6b7280");
  doc.text("ÉMETTEUR", 50, y);
  doc.font("DejaVu-Bold").fontSize(9).fillColor("#111827");
  doc.text("AHMED-RED-CARS", 50, y + 10);
  doc.font("DejaVu").fontSize(7.5).fillColor("#374151");
  doc.text("Casablanca, Maroc · ICE : 00245789000047", 50, y + 21);

  // Destinataire (droite)
  doc.font("DejaVu-Bold").fontSize(7).fillColor("#6b7280");
  doc.text("FACTURÉ À", 320, y);
  doc.font("DejaVu-Bold").fontSize(9).fillColor("#111827");
  doc.text(invoice.clientName, 320, y + 10, { width: 220 });
  doc.font("DejaVu").fontSize(7.5).fillColor("#374151");
  let destY = y + 21;
  if (invoice.clientCompany) { doc.text(invoice.clientCompany, 320, destY, { width: 220 }); destY += 10; }
  if (invoice.clientAddress) { doc.text(invoice.clientAddress, 320, destY, { width: 220 }); destY += 10; }
  if (invoice.clientCity) { doc.text(invoice.clientCity, 320, destY, { width: 220 }); destY += 10; }
  if (invoice.clientCin) { doc.text(`CIN : ${invoice.clientCin}`, 320, destY, { width: 220 }); destY += 10; }
  if (invoice.clientPhone) { doc.text(`Tél : ${invoice.clientPhone}`, 320, destY, { width: 220 }); }

  y = 155;

  // ============ DÉTAIL LOCATION (si présent, compact) ============
  if (invoice.vehicleLabel || invoice.startDate) {
    drawSectionTitle(doc, "DÉTAIL DE LA LOCATION", y);
    y += 20;
    if (invoice.vehicleLabel) {
      drawKVRow(doc, y, "Véhicule", invoice.vehicleLabel, "Durée", invoice.days ? `${invoice.days} jour(s)` : "—");
      y += 20;
    }
    if (invoice.startDate) {
      drawKVRow(doc, y, "Départ", formatDate(invoice.startDate), "Retour", formatDate(invoice.endDate));
      y += 22;
    }
  }

  // ============ TABLEAU PRESTATIONS (compact) ============
  drawSectionTitle(doc, "PRESTATIONS", y);
  y += 20;

  const tableX = 50;
  const tableW = contentWidth;
  const cols = { designation: tableW * 0.50, qty: tableW * 0.10, unitPrice: tableW * 0.20, total: tableW * 0.20 };

  // Header
  doc.rect(tableX, y, tableW, 18).fill("#1f2937");
  doc.fillColor("#FFFFFF").font("DejaVu-Bold").fontSize(8);
  doc.text("DÉSIGNATION", tableX + 6, y + 5, { width: cols.designation - 8 });
  doc.text("QTÉ", tableX + cols.designation + 6, y + 5, { width: cols.qty - 8, align: "center" });
  doc.text("P.U. HT", tableX + cols.designation + cols.qty + 6, y + 5, { width: cols.unitPrice - 8, align: "right" });
  doc.text("TOTAL HT", tableX + cols.designation + cols.qty + cols.unitPrice + 6, y + 5, { width: cols.total - 12, align: "right" });
  y += 18;

  // Lignes
  lines.forEach((l, idx) => {
    const rowH = 16;
    doc.rect(tableX, y, tableW, rowH).fill(idx % 2 === 0 ? "#f9fafb" : "#ffffff");
    doc.font("DejaVu").fontSize(8).fillColor("#111827");
    doc.text(l.designation, tableX + 6, y + 4, { width: cols.designation - 8 });
    doc.text(String(l.quantity), tableX + cols.designation + 6, y + 4, { width: cols.qty - 8, align: "center" });
    doc.text(formatMAD(l.unitPriceHT), tableX + cols.designation + cols.qty + 6, y + 4, { width: cols.unitPrice - 8, align: "right" });
    doc.font("DejaVu-Bold").fontSize(8);
    doc.text(formatMAD(l.totalHT), tableX + cols.designation + cols.qty + cols.unitPrice + 6, y + 4, { width: cols.total - 12, align: "right" });
    y += rowH;
  });
  y += 6;

  // ============ TOTAUX (compact, à droite) ============
  const totalsX = tableX + tableW * 0.55;
  const totalsW = tableW * 0.45;

  doc.font("DejaVu").fontSize(8.5).fillColor("#374151");
  doc.text("Sous-total HT", totalsX + 6, y, { width: totalsW * 0.6 });
  doc.text(formatMAD(invoice.subtotalHT), totalsX + 6, y, { width: totalsW - 12, align: "right" });
  y += 15;

  doc.text(`TVA (${(invoice.tvaRate * 100).toFixed(0)}%)`, totalsX + 6, y, { width: totalsW * 0.6 });
  doc.text(formatMAD(invoice.tvaAmount), totalsX + 6, y, { width: totalsW - 12, align: "right" });
  y += 15;

  doc.rect(totalsX, y, totalsW, 22).fill("#f3f4f6");
  doc.font("DejaVu-Bold").fontSize(10).fillColor("#1f2937");
  doc.text("TOTAL TTC", totalsX + 6, y + 6, { width: totalsW * 0.6 });
  doc.text(formatMAD(invoice.totalTTC), totalsX + 6, y + 6, { width: totalsW - 12, align: "right" });
  y += 28;

  // Caution + statut paiement (sur la même ligne)
  if (invoice.depositAmount > 0) {
    doc.font("DejaVu").fontSize(8).fillColor("#374151");
    doc.text(`Caution : ${formatMAD(invoice.depositAmount)}`, totalsX + 6, y, { width: totalsW - 12 });
    y += 12;
  }

  const paymentLabel = invoice.paymentStatus === "paid" ? "PAYÉE" : invoice.paymentStatus === "partial" ? "PARTIELLEMENT PAYÉE" : "IMPAYÉE";
  const paymentColor = invoice.paymentStatus === "paid" ? "#16a34a" : invoice.paymentStatus === "partial" ? "#d97706" : "#dc2626";
  doc.font("DejaVu-Bold").fontSize(8.5).fillColor(paymentColor);
  doc.text(paymentLabel, totalsX + 6, y, { width: totalsW - 12 });
  y += 20;

  // ============ PAIEMENT (compact, une ligne) ============
  const paymentMethodLabel = invoice.paymentMethod === "cash" ? "Espèces"
    : invoice.paymentMethod === "card" ? "Carte bancaire"
    : invoice.paymentMethod === "cheque" ? "Chèque"
    : invoice.paymentMethod === "bank_transfer" ? "Virement" : "—";

  drawKVRow(doc, y, "Mode de règlement", paymentMethodLabel, "Échéance", formatDate(invoice.dueDate || invoice.issueDate));
  y += 24;

  // ============ MENTIONS LÉGALES (très compact, 2 lignes) ============
  doc.font("DejaVu").fontSize(6.5).fillColor("#6b7280");
  doc.text("TVA 20% conforme à l'art. 89 CGI marocain. Loi 47-06 fiscale. Pénalités 1%/mois (loi 15-95). Tribunaux de Casablanca compétents.", 50, y, { width: contentWidth, lineGap: 1 });
  y += 16;
  doc.text("Cette facture doit être conservée pour servir de pièce justificative comptable.", 50, y, { width: contentWidth });
  y += 16;

  // ============ FOOTER ============
  if (y < 790) {
    doc.fontSize(6.5).fillColor("#9ca3af").font("DejaVu");
    doc.text("AHMED-RED-CARS · Casablanca, Maroc — Facture générée électroniquement, conforme à la législation marocaine.", 50, y, { width: contentWidth, align: "center" });
  }

  doc.end();

  const pdfBuffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
  });

  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

function drawSectionTitle(doc: typeof PDFDocument, title: string, y: number) {
  doc.rect(50, y, 3, 12).fill("#1f2937");
  doc.font("DejaVu-Bold").fontSize(9).fillColor("#1f2937");
  doc.text(title, 60, y);
}

function drawKVRow(doc: typeof PDFDocument, y: number, label1: string, value1: string, label2: string, value2: string) {
  const colWidth = (doc.page.width - 100) / 2;
  doc.font("DejaVu-Bold").fontSize(7).fillColor("#6b7280");
  doc.text(label1, 50, y, { width: colWidth - 10 });
  doc.font("DejaVu").fontSize(9).fillColor("#111827");
  doc.text(value1, 50, y + 9, { width: colWidth - 10 });
  doc.font("DejaVu-Bold").fontSize(7).fillColor("#6b7280");
  doc.text(label2, 50 + colWidth, y, { width: colWidth - 10 });
  doc.font("DejaVu").fontSize(9).fillColor("#111827");
  doc.text(value2, 50 + colWidth, y + 9, { width: colWidth - 10 });
}

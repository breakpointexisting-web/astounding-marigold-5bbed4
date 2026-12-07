import { renderArabicPaymentReceipt } from "@/lib/arabic-billing-pdf";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import PDFDocument from "pdfkit";
import { getAgencySettings } from "@/lib/agency";
import { formatMAD, formatNumber, formatDateTime, formatDate } from "@/lib/format";

// GET /api/invoices/[id]/receipt — Génère une quittance de paiement PDF
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const invoice = await db.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return NextResponse.json({ error: "Facture introuvable" }, { status: 404 });
  }

  // Vérifier qu'il y a un paiement
  if (invoice.paidAmount <= 0) {
    return NextResponse.json({ error: "Aucun paiement enregistré sur cette facture" }, { status: 400 });
  }

  const receiptNumber = `QUI-${invoice.number.replace("FACT-", "")}`;
  const agency = await getAgencySettings();

  if (req.nextUrl.searchParams.get("lang") === "ar") {
    return pdfResponse(await renderArabicPaymentReceipt(invoice, agency, receiptNumber, numberToFrenchWords(invoice.paidAmount)), receiptNumber);
  }

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
    info: {
      Title: `Quittance ${invoice.number}`,
      Author: "AHMED-RED-CARS",
      Subject: "Quittance de paiement",
    },
  });

  doc.font("Helvetica");

  const buffers: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 100;
  const now = invoice.paidAt || new Date();

  // ============ HEADER ============
  doc.rect(0, 0, pageWidth, 90).fill("#047857"); // vert pour quittance
  try {
    doc.image("/home/z/my-project/public/logo-agence-small.png", 50, 15, { fit: [60, 60] });
  } catch (e) {}
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15).text(agency.name, 95, 18);
  doc.font("Helvetica").fontSize(9).fillColor("#cfe9dc");
  doc.text("Agence de location", 95, 38);
  doc.text(`Tél : ${agency.phone}`, 95, 49);
  doc.text(`ICE : ${agency.ice} · IF : ${agency.ifNumber}`, 95, 60);

  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11);
  doc.text("QUITTANCE", pageWidth - 250, 30, { width: 200, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#cfe9dc");
  doc.text("DE PAIEMENT", pageWidth - 250, 48, { width: 200, align: "right" });
  doc.text(`N° ${receiptNumber}`, pageWidth - 250, 62, { width: 200, align: "right" });
  doc.text(`Date : ${formatDate(now)}`, pageWidth - 250, 76, { width: 200, align: "right" });

  doc.fillColor("#1c1917");

  // ============ TITRE ============
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#047857");
  doc.text("QUITTANCE DE PAIEMENT", 50, 110, { align: "center", width: contentWidth });

  // Sous-titre
  doc.font("Helvetica").fontSize(9).fillColor("#57534e");
  doc.text("Reçu officiel conforme à la législation marocaine", 50, 130, { align: "center", width: contentWidth });
  doc.fillColor("#1c1917");

  // ============ BANDEAU "PAYÉ" ============
  let y = 160;
  doc.save();
  doc.translate(pageWidth / 2, y + 30);
  doc.rotate(-15);
  doc.strokeColor("#047857").lineWidth(3);
  doc.rect(-60, -20, 120, 40).stroke();
  doc.font("Helvetica-Bold").fontSize(20).fillColor("#047857");
  doc.text("PAYÉ", -50, -12, { width: 100, align: "center" });
  doc.restore();
  y += 70;

  // ============ INFOS PAIEMENT ============
  drawSectionTitle(doc, "1. INFORMATIONS DU PAIEMENT", y, "#047857");
  y += 22;

  const paymentMethodLabel = invoice.paymentMethod === "cash" ? "Espèces"
    : invoice.paymentMethod === "card" ? "Carte bancaire"
    : invoice.paymentMethod === "cheque" ? "Chèque"
    : invoice.paymentMethod === "bank_transfer" ? "Virement bancaire"
    : "—";

  drawKVRow(doc, y, "N° QUITTANCE", receiptNumber, "FACTURE RÉFÉRENCE", invoice.number);
  y += 22;
  drawKVRow(doc, y, "DATE DE PAIEMENT", formatDate(now), "MODE DE PAIEMENT", paymentMethodLabel);
  y += 22;
  drawKVRow(doc, y, "CLIENT", invoice.clientName, "ÉMETTEUR", "AHMED-RED-CARS");
  y += 28;

  // ============ MONTANTS ============
  drawSectionTitle(doc, "2. MONTANTS", y, "#047857");
  y += 22;

  // Tableau
  const tableX = 55;
  const tableW = contentWidth - 10;

  // Ligne 1 : Montant total facturé
  doc.rect(tableX, y, tableW, 22).fill("#f7f5f2");
  doc.font("Helvetica").fontSize(10).fillColor("#44403c");
  doc.text("Montant total de la facture (TTC)", tableX + 8, y + 7);
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#1c1917");
  doc.text(formatMAD(invoice.totalTTC), tableX + 8, y + 7, { width: tableW - 16, align: "right" });
  y += 22;

  // Ligne 2 : Montant payé
  doc.rect(tableX, y, tableW, 22).fill("#e7f5ee");
  doc.font("Helvetica").fontSize(10).fillColor("#44403c");
  doc.text("Montant reçu", tableX + 8, y + 7);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#047857");
  doc.text(formatMAD(invoice.paidAmount), tableX + 8, y + 7, { width: tableW - 16, align: "right" });
  y += 22;

  // Ligne 3 : Reste à payer
  const reste = invoice.totalTTC - invoice.paidAmount;
  if (reste > 0) {
    doc.rect(tableX, y, tableW, 22).fill("#FFF8E1");
    doc.font("Helvetica").fontSize(10).fillColor("#44403c");
    doc.text("Reste à payer", tableX + 8, y + 7);
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#8A5A00");
    doc.text(formatMAD(reste), tableX + 8, y + 7, { width: tableW - 16, align: "right" });
    y += 22;
  }

  // Ligne principale : Montant en toutes lettres
  y += 10;
  doc.rect(tableX, y, tableW, 36).fill("#047857");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11);
  doc.text("MONTANT REÇU", tableX + 8, y + 6);
  doc.text(formatMAD(invoice.paidAmount), tableX + 8, y + 6, { width: tableW - 16, align: "right" });
  doc.font("Helvetica").fontSize(8).fillColor("#cfe9dc");
  const montantLettres = numberToFrenchWords(invoice.paidAmount);
  doc.text(`Soit : ${montantLettres} dirhams marocains`, tableX + 8, y + 22, { width: tableW - 16 });
  y += 50;

  // ============ CLIENT ============
  drawSectionTitle(doc, "3. REÇU DE", y, "#047857");
  y += 22;

  drawKVRow(doc, y, "NOM / RAISON SOCIALE", invoice.clientName, "TÉLÉPHONE", invoice.clientPhone || "—");
  y += 22;
  if (invoice.clientCin) {
    drawKVRow(doc, y, "CIN / PASSEPORT", invoice.clientCin, "EMAIL", invoice.clientEmail || "—");
    y += 22;
  }
  if (invoice.vehicleLabel) {
    drawKVRow(doc, y, "VEHICULE", invoice.vehicleLabel, "PÉRIODE",
      invoice.startDate ? `${formatDate(invoice.startDate)} → ${formatDate(invoice.endDate)}` : "—");
    y += 22;
  }
  y += 12;

  // ============ DÉCLARATION ============
  if (y > 580) { doc.addPage(); y = 50; }
  doc.rect(50, y, contentWidth, 70).fill("#e7f5ee").strokeColor("#047857").lineWidth(1).rect(50, y, contentWidth, 70).stroke();
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#047857");
  doc.text("DÉCLARATION", 60, y + 8);
  doc.font("Helvetica").fontSize(9.5).fillColor("#44403c");
  doc.text(
    `Je soussigné(e), représentant légal d'AHMED-RED-CARS, reconnais avoir reçu de ${invoice.clientName} ` +
    `la somme de ${formatMAD(invoice.paidAmount)} au titre du paiement de la facture ${invoice.number}.`,
    60, y + 24, { width: contentWidth - 20 }
  );
  doc.text(
    `La présente quittance est donnée pour acquit et libère le client de toute obligation relative à ce paiement.`,
    60, y + 50, { width: contentWidth - 20 }
  );
  y += 85;

  // ============ SIGNATURES ============
  if (y > 650) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "4. SIGNATURES", y, "#047857");
  y += 22;

  const sigW = (contentWidth - 30) / 2;
  doc.save();
  doc.strokeColor("#d6d3d1").lineWidth(0.5);
  doc.rect(55, y, sigW, 80).stroke();
  doc.rect(55 + sigW + 30, y, sigW, 80).stroke();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(9).fillColor("#1c1917");
  doc.text("LE CLIENT", 55 + 8, y + 8, { width: sigW - 16, align: "center" });
  doc.text("ATLASDRIVE (Cachet)", 55 + sigW + 38, y + 8, { width: sigW - 16, align: "center" });
  doc.font("Helvetica").fontSize(8).fillColor("#57534e");
  doc.text(invoice.clientName, 55 + 8, y + 65, { width: sigW - 16, align: "center" });
  doc.text("Casablanca, le " + formatDate(now), 55 + sigW + 38, y + 65, { width: sigW - 16, align: "center" });
  y += 95;

  // ============ FOOTER ============
  doc.fontSize(7).fillColor("#78716c").font("Helvetica");
  doc.text(
    "AHMED-RED-CARS · Quittance de paiement — Document à conserver par le client. Conforme à la législation marocaine en vigueur.",
    50, 800, { width: contentWidth, align: "center" }
  );

  doc.end();

  const pdfBuffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
  });

  return pdfResponse(pdfBuffer, receiptNumber);
}

function pdfResponse(pdfBuffer: Buffer, reference: string) {
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${reference}.pdf"`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

function drawSectionTitle(doc: typeof PDFDocument, title: string, y: number, color: string = "#292524") {
  doc.rect(50, y, 3, 14).fill(color);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(color);
  doc.text(title, 60, y);
}

function drawKVRow(
  doc: typeof PDFDocument,
  y: number,
  label1: string,
  value1: string,
  label2: string,
  value2: string
) {
  const colWidth = (doc.page.width - 110) / 2;
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#57534e");
  doc.text(label1, 55, y, { width: colWidth - 10 });
  doc.font("Helvetica").fontSize(9.5).fillColor("#1c1917");
  doc.text(value1, 55, y + 10, { width: colWidth - 10 });
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#57534e");
  doc.text(label2, 55 + colWidth, y, { width: colWidth - 10 });
  doc.font("Helvetica").fontSize(9.5).fillColor("#1c1917");
  doc.text(value2, 55 + colWidth, y + 10, { width: colWidth - 10 });
}

// Conversion nombre en toutes lettres (français)
function numberToFrenchWords(n: number): string {
  if (n === 0) return "zéro";
  const units = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
  const tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

  function below100(num: number): string {
    if (num < 20) return units[num];
    const t = Math.floor(num / 10);
    const u = num % 10;
    if (t === 7 || t === 9) {
      return tens[t] + "-" + units[10 + u];
    }
    if (u === 0) return tens[t];
    if (u === 1 && t !== 8) return tens[t] + "-et-un";
    return tens[t] + "-" + units[u];
  }

  function below1000(num: number): string {
    if (num < 100) return below100(num);
    const h = Math.floor(num / 100);
    const r = num % 100;
    let result = "";
    if (h === 1) result = "cent";
    else result = units[h] + " cent";
    if (r > 0) result += " " + below100(r);
    else if (h > 1) result += "s";
    return result;
  }

  let result = "";
  if (n >= 1000000) {
    const m = Math.floor(n / 1000000);
    result += (m === 1 ? "un million" : below1000(m) + " millions") + " ";
    n %= 1000000;
  }
  if (n >= 1000) {
    const t = Math.floor(n / 1000);
    result += (t === 1 ? "mille" : below1000(t) + " mille") + " ";
    n %= 1000;
  }
  if (n > 0) {
    result += below1000(n);
  }
  return result.trim();
}

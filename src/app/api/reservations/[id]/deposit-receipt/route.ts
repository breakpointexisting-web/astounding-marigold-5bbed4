import { renderArabicDepositReceipt } from "@/lib/arabic-rental-pdf";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import PDFDocument from "pdfkit";
import { getAgencySettings } from "@/lib/agency";
import { formatMAD, formatNumber, formatDateTime, formatDate } from "@/lib/format";
import { parseStoredSecondDriver } from "@/lib/second-driver";

// GET /api/reservations/[id]/deposit-receipt — Génère un reçu de caution PDF
// Query: action=take (prise de caution) | action=return (restitution)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "take"; // take | return

  const reservation = await db.reservation.findUnique({
    where: { id },
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
  });

  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  if (reservation.depositAmount <= 0) {
    return NextResponse.json({ error: "Aucune caution sur cette réservation" }, { status: 400 });
  }

  const isReturn = action === "return";
  const accentColor = isReturn ? "#0369a1" : "#8A5A00"; // cyan pour retour, ambre pour prise
  const accentLight = isReturn ? "#e3f1f9" : "#FFF8E1";

  const agency = await getAgencySettings();
  const receiptNumber = `CAU-${reservation.reference.replace("RES-", "")}`;
  const fileName = isReturn ? `${receiptNumber}-restitution.pdf` : `${receiptNumber}-prise.pdf`;

  if (searchParams.get("lang") === "ar") {
    return pdfResponse(await renderArabicDepositReceipt(reservation, agency, receiptNumber, isReturn, numberToFrenchWords(reservation.depositAmount)), fileName);
  }

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
    info: {
      Title: `Reçu caution ${reservation.reference}`,
      Author: "AHMED-RED-CARS",
      Subject: isReturn ? "Reçu de restitution de caution" : "Reçu de prise de caution",
    },
  });

  doc.font("Helvetica");

  const buffers: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 100;
  const now = new Date();

  // ============ HEADER ============
  doc.rect(0, 0, pageWidth, 90).fill(accentColor);
  try {
    doc.image("/home/z/my-project/public/logo-agence-small.png", 50, 15, { fit: [60, 60] });
  } catch (e) {}
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15).text(agency.name, 95, 18);
  doc.font("Helvetica").fontSize(9).fillColor(accentLight);
  doc.text("Agence de location", 95, 38);
  doc.text(`Tél : ${agency.phone}`, 95, 49);
  doc.text(`ICE : ${agency.ice} · IF : ${agency.ifNumber}`, 95, 60);

  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11);
  doc.text("REÇU DE CAUTION", pageWidth - 250, 30, { width: 200, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor(accentLight);
  doc.text(isReturn ? "RESTITUTION" : "PRISE EN DÉPÔT", pageWidth - 250, 48, { width: 200, align: "right" });
  doc.text(`N° ${receiptNumber}`, pageWidth - 250, 62, { width: 200, align: "right" });
  doc.text(`Date : ${formatDate(now)}`, pageWidth - 250, 76, { width: 200, align: "right" });

  doc.fillColor("#1c1917");

  // ============ TITRE ============
  doc.font("Helvetica-Bold").fontSize(14).fillColor(accentColor);
  doc.text(
    isReturn ? "REÇU DE RESTITUTION DE CAUTION" : "REÇU DE PRISE DE CAUTION",
    50, 110, { align: "center", width: contentWidth }
  );

  doc.font("Helvetica").fontSize(9).fillColor("#57534e");
  doc.text(
    isReturn ? "Caution restituée au locataire à la fin de la location" : "Caution déposée par le locataire au début de la location",
    50, 130, { align: "center", width: contentWidth }
  );
  doc.fillColor("#1c1917");

  // ============ RÉFÉRENCES ============
  let y = 160;
  drawSectionTitle(doc, "1. RÉFÉRENCES", y, accentColor);
  y += 22;

  drawKVRow(doc, y, "N° REÇU", receiptNumber, "CONTRAT", reservation.reference);
  y += 22;
  drawKVRow(doc, y, "DATE", formatDate(now), "TYPE", isReturn ? "Restitution" : "Prise en dépôt");
  y += 28;

  // ============ LOCATAIRE ============
  drawSectionTitle(doc, "2. LOCATAIRE", y, accentColor);
  y += 22;
  const c = reservation.client;
  const clientName = c.type === "company" ? (c.companyName || "") : `${c.firstName} ${c.lastName}`;
  drawKVRow(doc, y, "NOM / RAISON SOCIALE", clientName, "TÉLÉPHONE", c.phone);
  y += 22;
  drawKVRow(doc, y, "CIN / PASSEPORT", c.cin || c.passportNumber || "—", "NATIONALITÉ", c.nationality || "—");
  y += 22;
  drawKVRow(doc, y, "N° PERMIS", c.licenseNumber || "—", "PAYS PERMIS", c.licenseCountry || "Maroc");
  y += 28;

  // ============ DEUXIÈME CONDUCTEUR (option gratuite) ============
  // Bloc ajouté uniquement s'il existe — les anciens reçus restent identiques.
  const secondDriver = parseStoredSecondDriver(reservation.secondDriver);
  if (secondDriver) {
    drawSectionTitle(doc, "2 BIS. DEUXIÈME CONDUCTEUR", y, accentColor);
    y += 22;
    drawKVRow(doc, y, "NOM / PRÉNOM",
      `${secondDriver.firstName} ${secondDriver.lastName}`.trim() || "—",
      "CIN / PASSEPORT", secondDriver.idNumber || "—");
    y += 22;
    drawKVRow(doc, y, "N° PERMIS", secondDriver.licenseNumber || "—",
      "TÉLÉPHONE", secondDriver.phone || "—");
    y += 28;
  }

  // ============ VÉHICULE ============
  drawSectionTitle(doc, "3. VÉHICULE", y, accentColor);
  y += 22;
  const v = reservation.vehicle;
  drawKVRow(doc, y, "MARQUE / MODÈLE", `${v.brand} ${v.model}`, "IMMATRICULATION", v.plate);
  y += 28;

  // ============ MONTANT ============
  drawSectionTitle(doc, "4. MONTANT DE LA CAUTION", y, accentColor);
  y += 22;

  const tableX = 55;
  const tableW = contentWidth - 10;

  // Bandeau principal
  doc.rect(tableX, y, tableW, 50).fill(accentColor);
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11);
  doc.text(isReturn ? "MONTANT RESTITUÉ" : "MONTANT DE LA CAUTION", tableX + 8, y + 8);
  doc.text(formatMAD(reservation.depositAmount), tableX + 8, y + 8, { width: tableW - 16, align: "right" });
  doc.font("Helvetica").fontSize(8).fillColor(accentLight);
  const montantLettres = numberToFrenchWords(reservation.depositAmount);
  doc.text(`Soit : ${montantLettres} dirhams marocains`, tableX + 8, y + 30, { width: tableW - 16 });
  y += 62;

  // ============ CONDITIONS ============
  if (y > 480) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "5. CONDITIONS", y, accentColor);
  y += 22;

  doc.font("Helvetica").fontSize(8.5).fillColor("#44403c");
  const conditions = isReturn ? [
    "La présente caution est restituée au locataire à l'issue de la période de location, après vérification de l'état du véhicule.",
    "Conformément au contrat de location, des déductions peuvent être appliquées sur la caution en cas de :",
    "  • Dommages constatés sur le véhicule lors de l'état des lieux de retour",
    "  • Carburant manquant (le véhicule doit être rendu avec le plein)",
    "  • Frais de nettoyage intérieur/extérieur si nécessaire",
    "  • Retard de retour (facturation d'une journée supplémentaire au tarif en vigueur)",
    "  • Amendes et infractions au Code de la Route marocain (Loi 52-05) commises durant la location",
    "Le solde de la caution est restitué au locataire par le même mode de paiement que celui utilisé lors de la prise de caution.",
  ] : [
    "La caution est collectée au début de la location et constitue une garantie contre les dommages éventuels causés au véhicule.",
    "Le montant de la caution correspond à 2 jours de location au tarif journalier TTC en vigueur.",
    "La caution sera restituée à la fin de la location, déduction faite des éventuels frais (dommages, carburant, nettoyage, amendes).",
    "Si le véhicule est restitué en bon état, avec le plein de carburant et sans amende, la caution est intégralement remboursée.",
    "La caution ne se substitue pas au paiement de la location qui doit être réglée intégralement au départ.",
  ];

  conditions.forEach((cond) => {
    const lines = doc.heightOfString(cond, { width: contentWidth - 10 });
    if (y + lines > 770) { doc.addPage(); y = 50; }
    doc.text(cond, 55, y, { width: contentWidth - 10, lineGap: 1 });
    y += lines + 3;
  });
  y += 8;

  // ============ DÉCLARATION ============
  if (y > 620) { doc.addPage(); y = 50; }
  doc.rect(50, y, contentWidth, 60).fill(accentLight).strokeColor(accentColor).lineWidth(1).rect(50, y, contentWidth, 60).stroke();
  doc.font("Helvetica-Bold").fontSize(10).fillColor(accentColor);
  doc.text("DÉCLARATION", 60, y + 8);
  doc.font("Helvetica").fontSize(9.5).fillColor("#44403c");
  const declaration = isReturn
    ? `Je soussigné(e), représentant légal d'AHMED-RED-CARS, reconnais avoir restitué à ${clientName} la somme de ${formatMAD(reservation.depositAmount)} au titre de la caution déposée lors de la location ${reservation.reference}.`
    : `Je soussigné(e), représentant légal d'AHMED-RED-CARS, reconnais avoir reçu de ${clientName} la somme de ${formatMAD(reservation.depositAmount)} au titre de caution pour la location ${reservation.reference}.`;
  doc.text(declaration, 60, y + 24, { width: contentWidth - 20 });
  y += 75;

  // ============ SIGNATURES ============
  if (y > 680) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "6. SIGNATURES", y, accentColor);
  y += 22;

  const sigW = (contentWidth - 30) / 2;
  doc.save();
  doc.strokeColor("#d6d3d1").lineWidth(0.5);
  doc.rect(55, y, sigW, 75).stroke();
  doc.rect(55 + sigW + 30, y, sigW, 75).stroke();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(9).fillColor("#1c1917");
  doc.text("LE LOCATAIRE", 55 + 8, y + 8, { width: sigW - 16, align: "center" });
  doc.text("ATLASDRIVE (Cachet)", 55 + sigW + 38, y + 8, { width: sigW - 16, align: "center" });
  doc.font("Helvetica").fontSize(8).fillColor("#57534e");
  doc.text(clientName, 55 + 8, y + 58, { width: sigW - 16, align: "center" });
  doc.text("Casablanca, le " + formatDate(now), 55 + sigW + 38, y + 58, { width: sigW - 16, align: "center" });
  y += 90;

  // ============ FOOTER ============
  doc.fontSize(7).fillColor("#78716c").font("Helvetica");
  doc.text(
    "AHMED-RED-CARS · Reçu de caution — Document à conserver par les deux parties. Conforme à la législation marocaine en vigueur.",
    50, 800, { width: contentWidth, align: "center" }
  );

  doc.end();

  const pdfBuffer = await new Promise<Buffer>((resolve) => {
    doc.on("end", () => resolve(Buffer.concat(buffers)));
  });

  return pdfResponse(pdfBuffer, fileName);
}

function pdfResponse(pdfBuffer: Buffer, fileName: string) {
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName}"`,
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
    if (t === 7 || t === 9) return tens[t] + "-" + units[10 + u];
    if (u === 0) return tens[t];
    if (u === 1 && t !== 8) return tens[t] + "-et-un";
    return tens[t] + "-" + units[u];
  }

  function below1000(num: number): string {
    if (num < 100) return below100(num);
    const h = Math.floor(num / 100);
    const r = num % 100;
    let result = h === 1 ? "cent" : units[h] + " cent";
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
  if (n > 0) result += below1000(n);
  return result.trim();
}

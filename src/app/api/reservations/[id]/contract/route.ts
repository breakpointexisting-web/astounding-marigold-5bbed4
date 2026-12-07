import { renderArabicContract } from "@/lib/arabic-rental-pdf";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import PDFDocument from "pdfkit";
import { formatMAD, formatNumber, formatDateTime, formatDate } from "@/lib/format";
import { getAgencySettings } from "@/lib/agency";
import { normalizeSignatureImage } from "@/lib/signature-image";
import { parseStoredSecondDriver } from "@/lib/second-driver";

// GET /api/reservations/[id]/contract — Génère le contrat PDF (2 pages)
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Les signatures (omis GLOBALEMENT, cf. lib/db.ts) sont réellement
  // nécessaires ici : elles sont imprimées dans le PDF.
  const reservation = await db.reservation.findUnique({
    where: { id },
    omit: { clientSignature: false, ownerSignature: false },
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
  });

  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  const agency = await getAgencySettings();
  const fileName = `contrat-${reservation.reference}.pdf`;

  if (req.nextUrl.searchParams.get("lang") === "ar") {
    return pdfResponse(await renderArabicContract(reservation, agency), fileName);
  }

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 40, bottom: 40, left: 50, right: 50 },
    info: {
      Title: `Contrat ${reservation.reference}`,
      Author: "AHMED-RED-CARS",
      Subject: "Contrat de location de voiture",
    },
  });

  doc.font("Helvetica");

  const buffers: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 100;
  const now = new Date();

  // ============ HEADER (épuré, aéré) ============
  doc.rect(0, 0, pageWidth, 70).fill("#292524");

  try {
    doc.image("/home/z/my-project/public/logo-agence-small.png", 45, 15, { fit: [40, 40] });
  } catch (e) {}

  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15).text(agency.name, 95, 18);
  doc.font("Helvetica").fontSize(7.5).fillColor("#d6d3d1");
  doc.text(`Agence de location · ${agency.city}, Maroc · Tél : ${agency.phone}`, 95, 38);
  doc.text(`ICE : ${agency.ice} · IF : ${agency.ifNumber} · Patente : ${agency.patente}`, 95, 49);

  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(10);
  doc.text("CONTRAT DE LOCATION", pageWidth - 190, 18, { width: 145, align: "right" });
  doc.font("Helvetica").fontSize(8.5).fillColor("#d6d3d1");
  doc.text(`N° ${reservation.reference}`, pageWidth - 190, 34, { width: 145, align: "right" });
  doc.text(`Émis le ${formatDate(now)}`, pageWidth - 190, 47, { width: 145, align: "right" });

  doc.fillColor("#1c1917");

  let y = 90;

  // ============ SECTION LOCATAIRE ============
  drawSectionTitle(doc, "1. INFORMATIONS DU LOCATAIRE", y);
  y += 24;

  const clientName = reservation.client.type === "company"
    ? (reservation.client.companyName || "")
    : `${reservation.client.firstName} ${reservation.client.lastName}`;

  drawKVRow(doc, y, "NOM / RAISON SOCIALE", clientName, "TYPE",
    reservation.client.type === "company" ? "Entreprise" : "Particulier");
  y += 22;
  drawKVRow(doc, y, "CIN / PASSEPORT", reservation.client.cin || reservation.client.passportNumber || "—",
    "NATIONALITÉ", reservation.client.nationality || "—");
  y += 22;
  drawKVRow(doc, y, "N° PERMIS", reservation.client.licenseNumber || "—",
    "PAYS PERMIS", reservation.client.licenseCountry || "Maroc");
  y += 22;
  drawKVRow(doc, y, "TÉLÉPHONE", reservation.client.phone,
    "EMAIL", reservation.client.email || "—");
  y += 22;
  drawKVRow(doc, y, "ADRESSE",
    `${reservation.client.address || "—"}${reservation.client.city ? ", " + reservation.client.city : ""}`,
    "VILLE", reservation.client.city || "—");
  y += 24;

  // ============ DEUXIÈME CONDUCTEUR (option gratuite) ============
  // Bloc ajouté UNIQUEMENT s'il existe : les anciens contrats restent
  // identiques, sans saut de numérotation (le bloc reste dans la section 1).
  // Aucun numéro de CIN / passeport / permis n'est journalisé ici : il est
  // seulement imprimé dans le PDF, à la demande de l'agence.
  const secondDriver = parseStoredSecondDriver(reservation.secondDriver);
  if (secondDriver) {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#292524");
    doc.text("DEUXIÈME CONDUCTEUR", 50, y);
    y += 14;
    drawKVRow(doc, y, "NOM / PRÉNOM",
      `${secondDriver.firstName} ${secondDriver.lastName}`.trim() || "—",
      "CIN / PASSEPORT", secondDriver.idNumber || "—");
    y += 22;
    drawKVRow(doc, y, "N° PERMIS", secondDriver.licenseNumber || "—",
      "TÉLÉPHONE", secondDriver.phone || "—");
    y += 24;
  }

  // ============ SECTION VÉHICULE ============
  drawSectionTitle(doc, "2. INFORMATIONS DU VÉHICULE", y);
  y += 22;

  const v = reservation.vehicle;
  drawKVRow(doc, y, "MARQUE / MODÈLE", `${v.brand} ${v.model}`, "IMMATRICULATION", v.plate);
  y += 20;
  drawKVRow(doc, y, "ANNÉE", String(v.year), "CATÉGORIE", v.category.name);
  y += 20;
  drawKVRow(doc, y, "CARBURANT", v.fuelType, "BOÎTE", v.transmission);
  y += 20;
  drawKVRow(doc, y, "KILOMÉTRAGE DÉPART", v.mileage ? `${formatNumber(v.mileage)} km` : "—", "COULEUR", v.color || "—");
  y += 24;

  // ============ SECTION PÉRIODE ============
  drawSectionTitle(doc, "3. PÉRIODE DE LOCATION", y);
  y += 22;

  drawKVRow(doc, y, "DATE / HEURE DE DÉPART", formatDateTime(reservation.startDate),
    "DATE / HEURE DE RETOUR", formatDateTime(reservation.endDate));
  y += 20;
  drawKVRow(doc, y, "DURÉE", `${reservation.days} jour(s)`, "LIEU DE RETOUR", "Agence Casablanca");
  y += 24;

  // ============ SECTION TARIFICATION ============
  drawSectionTitle(doc, "4. TARIFICATION (TVA 20 % incluse)", y);
  y += 22;

  const tableX = 50;
  const tableW = contentWidth;
  const colLabel = tableW * 0.55;
  const colValue = tableW * 0.45;

  // Header du tableau
  doc.rect(tableX, y, tableW, 20).fill("#292524");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
  doc.text("DÉSIGNATION", tableX + 8, y + 6, { width: colLabel - 8 });
  doc.text("MONTANT (MAD)", tableX + colLabel + 8, y + 6, { width: colValue - 16, align: "right" });
  y += 20;

  // Lignes tarif
  drawPriceRow(doc, tableX, y, tableW, colLabel, `Tarif journalier TTC × ${reservation.days} jour(s)`, formatMAD(reservation.subtotalHT));
  y += 18;
  if (reservation.tvaAmount > 0) {
    drawPriceRow(doc, tableX, y, tableW, colLabel, `TVA (20%)`, formatMAD(reservation.tvaAmount));
    y += 18;
  } else {
    drawPriceRow(doc, tableX, y, tableW, colLabel, `TVA 20 % incluse`, "—");
    y += 18;
  }

  // Total TTC
  doc.rect(tableX, y, tableW, 24).fill("#f2f0ec");
  doc.fillColor("#292524").font("Helvetica-Bold").fontSize(11);
  doc.text("TOTAL TTC À PAYER", tableX + 8, y + 7, { width: colLabel - 8 });
  doc.text(formatMAD(reservation.totalTTC), tableX + colLabel + 8, y + 7, { width: colValue - 16, align: "right" });
  y += 30;

  // Caution
  drawKVRow(doc, y, "CAUTION (Restituée au retour)", formatMAD(reservation.depositAmount), "MODE DE PAIEMENT",
    reservation.paymentMethod === "cash" ? "Espèces"
    : reservation.paymentMethod === "card" ? "Carte bancaire"
    : reservation.paymentMethod === "cheque" ? "Chèque"
    : reservation.paymentMethod === "bank_transfer" ? "Virement" : "—");
  y += 28;

  // ============ SECTION CONDITIONS (compact) ============
  drawSectionTitle(doc, "5. CONDITIONS GÉNÉRALES DE LOCATION", y);
  y += 20;

  doc.font("Helvetica").fontSize(8).fillColor("#44403c");
  const conditions = [
    "1. Le locataire déclare être titulaire d'un permis de conduire valide et reconnait avoir pris possession du véhicule en bon état de fonctionnement.",
    "2. Le locataire s'engage à restituer le véhicule à la date et heure convenues. Tout retard entraînera la facturation d'une journée supplémentaire au tarif en vigueur.",
    "3. Le locataire est responsable des amendes et infractions au Code de la Route marocain (Loi n° 52-05) commises durant la période de location.",
    "4. Le véhicule est couvert par une assurance responsabilité civile conforme à la législation marocaine. La franchise reste à la charge du locataire en cas de dommages.",
    "5. La caution sera restituée à la fin du contrat, déduction faite des éventuels frais de carburant, nettoyage ou dommages constatés lors de l'état des lieux de retour.",
    "6. Le présent contrat est régi par le droit marocain. Tout litige relèvera de la compétence des tribunaux de Casablanca. TVA 20 % incluse conformément au CGI.",
  ];

  conditions.forEach((c) => {
    const lines = doc.heightOfString(c, { width: contentWidth });
    if (y + lines > 720) {
      doc.addPage();
      y = 40;
    }
    doc.text(c, 50, y, { width: contentWidth, lineGap: 1 });
    y += lines + 3;
  });

  y += 10;

  // ============ SIGNATURES ============
  if (y > 580) {
    doc.addPage();
    y = 40;
  }

  drawSectionTitle(doc, "6. SIGNATURES", y);
  y += 20;

  // Indicateur de signature électronique
  if (reservation.clientSignature && reservation.ownerSignature) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#047857");
    doc.text(`✓ Contrat signé électroniquement par les deux parties`, 50, y);
    y += 14;
    if (reservation.signedAt) {
      doc.font("Helvetica").fontSize(7.5).fillColor("#57534e");
      doc.text(`  • Client : ${formatDate(reservation.signedAt)}`, 50, y); y += 10;
    }
    if (reservation.ownerSignedAt) {
      doc.font("Helvetica").fontSize(7.5).fillColor("#57534e");
      doc.text(`  • Propriétaire : ${formatDate(reservation.ownerSignedAt)}`, 50, y); y += 10;
    }
    y += 4;
  } else if (reservation.clientSignature) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#8A5A00");
    doc.text(`⚠ Signé par le client — en attente signature propriétaire`, 50, y);
    y += 16;
  } else if (reservation.ownerSignature) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#8A5A00");
    doc.text(`⚠ Signé par le propriétaire — en attente signature client`, 50, y);
    y += 16;
  } else {
    doc.font("Helvetica").fontSize(8).fillColor("#8A5A00");
    doc.text("⚠ Contrat non signé — signatures électroniques en attente", 50, y);
    y += 16;
  }

  // Deux blocs signatures côte à côte
  const sigW = (contentWidth - 20) / 2;
  const sigH = 85;
  doc.save();
  doc.strokeColor("#d6d3d1").lineWidth(0.5);
  doc.rect(50, y, sigW, sigH).stroke();
  doc.rect(50 + sigW + 20, y, sigW, sigH).stroke();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(8).fillColor("#1c1917");
  doc.text("LE LOCATAIRE (Client)", 50 + 8, y + 6, { width: sigW - 16, align: "center" });
  doc.text("LE PROPRIÉTAIRE (Agence)", 50 + sigW + 28, y + 6, { width: sigW - 16, align: "center" });

  // Signature client
  if (reservation.clientSignature) {
    try {
      const imgBuffer = await normalizeSignatureImage(reservation.clientSignature);
      doc.image(imgBuffer, 50 + (sigW - 150) / 2, y + 20, { width: 140, height: 38 });
    } catch (e) {
      doc.font("Helvetica").fontSize(7).fillColor("#78716c");
      doc.text("(Signature électronique)", 50 + 8, y + 36, { width: sigW - 16, align: "center" });
    }
  } else {
    doc.font("Helvetica").fontSize(7).fillColor("#78716c");
    doc.text("(Espace réservé à la signature)", 50 + 8, y + 36, { width: sigW - 16, align: "center" });
  }

  const signatureClientName = reservation.client.type === "company"
    ? (reservation.client.companyName || "")
    : `${reservation.client.firstName} ${reservation.client.lastName}`;

  doc.font("Helvetica-Bold").fontSize(7).fillColor("#1c1917");
  doc.text(signatureClientName, 50 + 8, y + 64, { width: sigW - 16, align: "center" });
  doc.font("Helvetica").fontSize(6.5).fillColor("#57534e");
  doc.text(reservation.signedAt ? `Signé le ${formatDate(reservation.signedAt)}` : "Date et signature", 50 + 8, y + 74, { width: sigW - 16, align: "center" });

  // Signature propriétaire
  if (reservation.ownerSignature) {
    try {
      const imgBuffer = await normalizeSignatureImage(reservation.ownerSignature);
      doc.image(imgBuffer, 50 + sigW + 20 + (sigW - 150) / 2, y + 20, { width: 140, height: 38 });
    } catch (e) {
      doc.font("Helvetica").fontSize(7).fillColor("#78716c");
      doc.text("(Signature électronique)", 50 + sigW + 28, y + 36, { width: sigW - 16, align: "center" });
    }
  } else {
    doc.font("Helvetica").fontSize(7).fillColor("#78716c");
    doc.text("(Cachet humide)", 50 + sigW + 28, y + 36, { width: sigW - 16, align: "center" });
  }

  doc.font("Helvetica-Bold").fontSize(7).fillColor("#1c1917");
  doc.text("AHMED-RED-CARS", 50 + sigW + 28, y + 64, { width: sigW - 16, align: "center" });
  doc.font("Helvetica").fontSize(6.5).fillColor("#57534e");
  doc.text(reservation.ownerSignedAt ? `Signé le ${formatDate(reservation.ownerSignedAt)}` : `Casablanca, le ${formatDate(now)}`, 50 + sigW + 28, y + 74, { width: sigW - 16, align: "center" });

  y += sigH + 8;

  // ============ FOOTER (sur la même page, pas de addPage) ============
  if (y < 790) {
    doc.fontSize(6.5).fillColor("#78716c").font("Helvetica");
    doc.text(
      `${agency.name} · ${agency.address}, ${agency.city}, Maroc — Document généré électroniquement, conforme à la législation marocaine en vigueur.`,
      50, y, { width: contentWidth, align: "center" }
    );
  }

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

// ============ Helpers ============

function drawSectionTitle(doc: typeof PDFDocument, title: string, y: number) {
  doc.rect(50, y, 3, 14).fill("#292524");
  doc.font("Helvetica-Bold").fontSize(10).fillColor("#292524");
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
  const colWidth = (doc.page.width - 100) / 2;

  doc.font("Helvetica-Bold").fontSize(7).fillColor("#57534e");
  doc.text(label1, 50, y, { width: colWidth - 10 });
  doc.font("Helvetica").fontSize(9.5).fillColor("#1c1917");
  doc.text(value1, 50, y + 10, { width: colWidth - 10 });

  doc.font("Helvetica-Bold").fontSize(7).fillColor("#57534e");
  doc.text(label2, 50 + colWidth, y, { width: colWidth - 10 });
  doc.font("Helvetica").fontSize(9.5).fillColor("#1c1917");
  doc.text(value2, 50 + colWidth, y + 10, { width: colWidth - 10 });
}

function drawPriceRow(
  doc: typeof PDFDocument,
  x: number,
  y: number,
  totalW: number,
  colLabel: number,
  label: string,
  value: string
) {
  doc.rect(x, y, totalW, 18).fill("#f7f5f2");
  doc.font("Helvetica").fontSize(9).fillColor("#1c1917");
  doc.text(label, x + 8, y + 5, { width: colLabel - 8 });
  doc.text(value, x + colLabel + 8, y + 5, { width: totalW - colLabel - 16, align: "right" });
}

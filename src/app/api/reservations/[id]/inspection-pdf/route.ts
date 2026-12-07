import { renderArabicInspection } from "@/lib/arabic-inspection-pdf";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import PDFDocument from "pdfkit";
import { getAgencySettings } from "@/lib/agency";
import { formatMAD, formatNumber, formatDateTime, formatDate } from "@/lib/format";
import { normalizeSignatureImage } from "@/lib/signature-image";
import { parseStoredSecondDriver } from "@/lib/second-driver";

// GET /api/reservations/[id]/inspection-pdf?inspectionId=xxx
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const inspectionId = searchParams.get("inspectionId");

  if (!inspectionId) {
    return NextResponse.json({ error: "inspectionId requis" }, { status: 400 });
  }

  // La signature (omise GLOBALEMENT, cf. lib/db.ts) est réellement
  // nécessaire ici : elle est imprimée dans le PV.
  const inspection = await db.inspection.findUnique({
    where: { id: inspectionId },
    omit: { signature: false },
    include: {
      reservation: {
        include: {
          vehicle: { include: { category: true } },
          client: true,
        },
      },
    },
  });

  if (!inspection) {
    return NextResponse.json({ error: "État des lieux introuvable" }, { status: 404 });
  }

  const r = inspection.reservation;
  const v = r.vehicle;
  const c = r.client;

  const checklist: Record<string, string> = JSON.parse(inspection.checklist || "{}");
  const damages: Array<{ description: string; severity: string; location: string; photo?: string }> = inspection.damages ? JSON.parse(inspection.damages) : [];

  // Build PDF
  const agency = await getAgencySettings();
  const fileName = `etat-lieux-${inspection.type === "checkout" ? "depart" : "retour"}-${r.reference}.pdf`;

  if (searchParams.get("lang") === "ar") {
    return pdfResponse(await renderArabicInspection(inspection, agency, checklist, damages), fileName);
  }

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
    info: {
      Title: `État des lieux ${inspection.type === "checkout" ? "de départ" : "de retour"} ${r.reference}`,
      Author: "AHMED-RED-CARS",
      Subject: "Procès-verbal d'état des lieux",
    },
  });

  doc.font("Helvetica");

  const buffers: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => buffers.push(chunk));

  const pageWidth = doc.page.width;
  const contentWidth = pageWidth - 100;
  const now = new Date();

  // ============ HEADER ============
  doc.rect(0, 0, pageWidth, 90).fill("#292524");
  try {
    doc.image("/home/z/my-project/public/logo-agence-small.png", 50, 15, { fit: [60, 60] });
  } catch (e) {}
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(15).text(agency.name, 95, 18);
  doc.font("Helvetica").fontSize(9).fillColor("#d6d3d1");
  doc.text("Agence de location", 95, 38);
  doc.text(`Tél : ${agency.phone}`, 95, 49);
  doc.text(`ICE : ${agency.ice} · IF : ${agency.ifNumber}`, 95, 60);

  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(11);
  doc.text("PROCÈS-VERBAL", pageWidth - 250, 30, { width: 200, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#d6d3d1");
  doc.text(`d'état des lieux`, pageWidth - 250, 48, { width: 200, align: "right" });
  doc.text(`${inspection.type === "checkout" ? "DE DÉPART" : "DE RETOUR"}`, pageWidth - 250, 62, { width: 200, align: "right" });
  doc.text(`${formatDate(now)}`, pageWidth - 250, 80, { width: 200, align: "right" });

  doc.fillColor("#1c1917");

  // ============ TITRE ============
  doc.font("Helvetica-Bold").fontSize(14).fillColor("#292524");
  doc.text(
    `ÉTAT DES LIEUX ${inspection.type === "checkout" ? "DE DÉPART" : "DE RETOUR"}`,
    50, 110, { align: "center", width: contentWidth }
  );
  doc.fillColor("#1c1917");

  // ============ RÉFÉRENCE ============
  let y = 145;
  drawSectionTitle(doc, "1. RÉFÉRENNCES", y);
  y += 22;

  drawKVRow(doc, y, "CONTRAT", r.reference, "TYPE ÉTAT DES LIEUX",
    inspection.type === "checkout" ? "Départ (retrait véhicule)" : "Retour (restitution véhicule)");
  y += 22;
  drawKVRow(doc, y, "DATE / HEURE", formatDateTime(inspection.inspectedAt), "INSPECTÉ PAR",
    inspection.inspectedBy || "Agent AHMED-RED-CARS");
  y += 28;

  // ============ LOCATAIRE ============
  drawSectionTitle(doc, "2. LOCATAIRE", y);
  y += 22;
  const clientName = c.type === "company" ? (c.companyName || "") : `${c.firstName} ${c.lastName}`;
  drawKVRow(doc, y, "NOM / RAISON SOCIALE", clientName, "TÉLÉPHONE", c.phone);
  y += 22;
  drawKVRow(doc, y, "CIN / PASSEPORT", c.cin || c.passportNumber || "—", "NATIONALITÉ", c.nationality || "—");
  y += 22;
  drawKVRow(doc, y, "N° PERMIS", c.licenseNumber || "—", "PAYS PERMIS", c.licenseCountry || "Maroc");
  y += 28;

  // ============ DEUXIÈME CONDUCTEUR (option gratuite) ============
  // Bloc ajouté uniquement s'il existe — les anciens PV restent identiques.
  const secondDriver = parseStoredSecondDriver(r.secondDriver);
  if (secondDriver) {
    drawSectionTitle(doc, "2 BIS. DEUXIÈME CONDUCTEUR", y);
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
  drawSectionTitle(doc, "3. VÉHICULE", y);
  y += 22;
  drawKVRow(doc, y, "MARQUE / MODÈLE", `${v.brand} ${v.model}`, "IMMATRICULATION", v.plate);
  y += 22;
  drawKVRow(doc, y, "ANNÉE", String(v.year), "CATÉGORIE", v.category.name);
  y += 28;

  // ============ RELEVÉS ============
  drawSectionTitle(doc, "4. RELEVÉS AU MOMENT DE L'ÉTAT DES LIEUX", y);
  y += 22;

  drawKVRow(doc, y, "KILOMÉTRAGE RELEVÉ", `${formatNumber(inspection.mileage)} km`,
    "NIVEAU CARBURANT", `${inspection.fuelLevel}/8 (${inspection.fuelLevel === 8 ? "Plein" : inspection.fuelLevel === 0 ? "Vide" : "Partiel"})`);
  y += 28;

  // ============ CHECKLIST ============
  if (y > 480) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "5. ÉTAT DU VÉHICULE — CHECKLIST", y);
  y += 22;

  const checklistLabels: Record<string, string> = {
    body: "Carrosserie",
    tires: "Pneus",
    interior: "Intérieur / Sièges",
    lights: "Éclairages / Feux",
    mirrors: "Rétroviseurs",
    wipers: "Essuie-glaces",
    glass: "Vitres / Pare-brise",
    tools: "Outillage / Roue de secours",
  };

  const statusLabels: Record<string, string> = {
    good: "Bon état",
    issue: "Anomalie",
    broken: "Cassé / HS",
  };

  const statusColors: Record<string, string> = {
    good: "#047857",
    issue: "#8A5A00",
    broken: "#b91c1c",
  };

  // Table header
  doc.rect(55, y, contentWidth - 10, 18).fill("#292524");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
  doc.text("ÉLÉMENT", 63, y + 5, { width: 200 });
  doc.text("ÉTAT", 280, y + 5, { width: 100 });
  doc.text("OBSERVATION", 380, y + 5, { width: contentWidth - 340 });
  y += 18;

  Object.entries(checklistLabels).forEach(([key, label]) => {
    const status = checklist[key] || "good";
    const observation = checklist[`${key}_notes`] || "";
    const statusLabel = statusLabels[status] || status;

    doc.rect(55, y, contentWidth - 10, 22).fill(y % 44 === 0 ? "#f7f5f2" : "#ffffff");
    doc.font("Helvetica").fontSize(9.5).fillColor("#1c1917");
    doc.text(label, 63, y + 7, { width: 200 });

    // Pastille de couleur + statut
    doc.fillColor(statusColors[status] || "#57534e");
    doc.circle(290, y + 11, 3).fill();
    doc.fillColor("#1c1917");
    doc.font("Helvetica-Bold").fontSize(9);
    doc.text(statusLabel, 298, y + 7, { width: 80 });

    doc.font("Helvetica").fontSize(8.5).fillColor("#44403c");
    doc.text(observation, 380, y + 7, { width: contentWidth - 340 });
    y += 22;
  });
  y += 8;

  // ============ DOMMAGES ============
  if (y > 580) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "6. DOMMAGES CONSTATÉS", y);
  y += 22;

  if (damages.length === 0) {
    doc.font("Helvetica").fontSize(10).fillColor("#047857");
    doc.text("✓ Aucun dommage constaté — Véhicule en bon état apparent.", 55, y, { width: contentWidth - 10 });
    y += 22;
  } else {
    // Table dommages
    doc.rect(55, y, contentWidth - 10, 18).fill("#292524");
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(9);
    doc.text("ZONE", 63, y + 5, { width: 120 });
    doc.text("GRAVITÉ", 200, y + 5, { width: 80 });
    doc.text("DESCRIPTION", 290, y + 5, { width: contentWidth - 250 });
    y += 18;

    damages.forEach((d) => {
      const severityLabels: Record<string, string> = { minor: "Mineur", major: "Majeur", critical: "Critique" };
      const severityColors: Record<string, string> = { minor: "#8A5A00", major: "#8A5A00", critical: "#b91c1c" };
      const lines = doc.heightOfString(d.description, { width: contentWidth - 250 });
      const rowH = Math.max(22, lines + 12);

      doc.rect(55, y, contentWidth - 10, rowH).fill("#ffffff");
      doc.strokeColor("#e7e5e4").lineWidth(0.3).rect(55, y, contentWidth - 10, rowH).stroke();

      doc.font("Helvetica-Bold").fontSize(9).fillColor("#1c1917");
      doc.text(d.location || "—", 63, y + 7, { width: 130 });

      doc.fillColor(severityColors[d.severity] || "#57534e");
      doc.circle(212, y + 11, 3).fill();
      doc.fillColor("#1c1917");
      doc.font("Helvetica-Bold").fontSize(8.5);
      doc.text(severityLabels[d.severity] || d.severity, 220, y + 7, { width: 70 });

      doc.font("Helvetica").fontSize(9).fillColor("#44403c");
      doc.text(d.description, 290, y + 7, { width: contentWidth - 250 });
      y += rowH;
    });
    y += 8;
  }

  // ============ NOTES ============
  if (inspection.notes) {
    if (y > 680) { doc.addPage(); y = 50; }
    drawSectionTitle(doc, "7. OBSERVATIONS COMPLÉMENTAIRES", y);
    y += 22;
    doc.font("Helvetica").fontSize(9.5).fillColor("#44403c");
    const notesLines = doc.heightOfString(inspection.notes, { width: contentWidth - 10 });
    if (y + notesLines > 750) { doc.addPage(); y = 50; }
    doc.text(inspection.notes, 55, y, { width: contentWidth - 10 });
    y += notesLines + 16;
  }

  // ============ SIGNATURES ============
  if (y > 680) { doc.addPage(); y = 50; }
  drawSectionTitle(doc, "8. SIGNATURES", y);
  y += 22;

  doc.font("Helvetica").fontSize(8.5).fillColor("#57534e");
  doc.text("Le locataire reconnait avoir vérifié l'état du véhicule et confirmé les informations ci-dessus.", 55, y, { width: contentWidth - 10 });
  y += 18;

  const sigW = (contentWidth - 30) / 2;

  // Bloc locataire
  doc.save();
  doc.strokeColor("#d6d3d1").lineWidth(0.5);
  doc.rect(55, y, sigW, 100).stroke();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(9).fillColor("#1c1917");
  doc.text("LE LOCATAIRE", 55 + 8, y + 8, { width: sigW - 16, align: "center" });

  // Signature du locataire (image base64 si présente)
  if (inspection.signature) {
    try {
      const imgBuffer = await normalizeSignatureImage(inspection.signature);
      doc.image(imgBuffer, 55 + (sigW - 150) / 2, y + 28, { width: 150, height: 50 });
    } catch (e) {
      // Ignorer les erreurs de signature
    }
  }
  doc.font("Helvetica").fontSize(8).fillColor("#57534e");
  doc.text(`${c.firstName} ${c.lastName}`, 55 + 8, y + 82, { width: sigW - 16, align: "center" });
  doc.text("Date et signature", 55 + 8, y + 92, { width: sigW - 16, align: "center" });

  // Bloc agence
  doc.save();
  doc.strokeColor("#d6d3d1").lineWidth(0.5);
  doc.rect(55 + sigW + 30, y, sigW, 100).stroke();
  doc.restore();

  doc.font("Helvetica-Bold").fontSize(9).fillColor("#1c1917");
  doc.text("L'AGENCE (AHMED-RED-CARS)", 55 + sigW + 38, y + 8, { width: sigW - 16, align: "center" });
  doc.font("Helvetica").fontSize(8).fillColor("#57534e");
  doc.text(inspection.inspectedBy || "Agent AHMED-RED-CARS", 55 + sigW + 38, y + 82, { width: sigW - 16, align: "center" });
  doc.text("Cachet et signature", 55 + sigW + 38, y + 92, { width: sigW - 16, align: "center" });
  y += 115;

  // ============ FOOTER ============
  doc.fontSize(7).fillColor("#78716c").font("Helvetica");
  doc.text(
    "AHMED-RED-CARS · Procès-verbal d'état des lieux — Document à conserver par les deux parties. Conforme à la législation marocaine.",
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

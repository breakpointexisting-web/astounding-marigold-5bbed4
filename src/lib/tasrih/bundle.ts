// =============================================================================
// Tasrih Saeq — dossier PDF unique pour le portail (Phase 3) — SERVEUR.
//
// Règle du guide NARSA : la déclaration du conducteur après un PV se fait
// avec UN SEUL fichier PDF de 2 Mo maximum, contenant dans cet ordre :
//   1. un justificatif d'affectation du véhicule — ici le CONTRAT SIGNÉ de
//      la réservation concernée, réutilisé TEL QUEL depuis la génération
//      existante (route /api/reservations/[id]/contract, pdfkit) ;
//   2. une copie de la pièce d'identité du déclaré (CNIE / carte de séjour
//      / passeport) ;
//   3. une copie de son permis de conduire.
//
// Fusion via pdf-lib (léger, serveur). Les images sont compressées avec
// sharp (1600 px max, JPEG qualité 70, réduction progressive ; compression
// renforcée 1200 px / qualité 50 si le résultat dépasse la limite). Le
// fichier n'est JAMAIS tronqué : si la taille dépasse la limite, l'UI
// affiche un avertissement et propose une compression plus forte.
//
// Le PDF généré est enregistré comme DOSSIER_UNIQUE (bucket privé) puis
// téléchargé par l'utilisateur via URL signée : c'est LUI qui le téléverse
// ensuite sur le portail (100 % manuel, aucune API, aucun scraping).
// =============================================================================

import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import {
  BUNDLE_IMAGE_JPEG_QUALITY,
  BUNDLE_IMAGE_MAX_DIMENSION,
  BUNDLE_IMAGE_STRONG_JPEG_QUALITY,
  BUNDLE_IMAGE_STRONG_MAX_DIMENSION,
} from "@/lib/tasrih/documents";

/** Une page A4 en points pdf-lib. */
const A4 = { width: 595.28, height: 841.89 };
const PAGE_MARGIN = 24;

/**
 * Génère le contrat de location PDF via la ROUTE EXISTANTE
 * (/api/reservations/[id]/contract — pdfkit, 2 pages, signatures). Le
 * handler est une fonction ordinaire : on l'appelle avec une requête
// fabriquée et on lit le PDF renvoyé. AUCUNE réécriture de la génération.
 */
export async function generateContractPdf(reservationId: string): Promise<Uint8Array | null> {
  try {
    const { GET } = await import("@/app/api/reservations/[id]/contract/route");
    const req = new NextRequest(`http://internal/api/reservations/${reservationId}/contract`);
    const res = await GET(req, { params: Promise.resolve({ id: reservationId }) });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0) return null;
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

/** Options de compression des images du dossier. */
export type BundleCompression = "standard" | "strong";

/**
 * Compresse une image (JPEG / PNG / WebP) pour le dossier unique :
 * redimensionnement (1600 px max par côté), JPEG qualité 70, réduction
 * progressive — renforcé (1200 px / qualité 50) sur demande.
 */
export async function compressImageForBundle(
  bytes: Uint8Array,
  compression: BundleCompression = "standard"
): Promise<Buffer> {
  const maxDimension =
    compression === "strong" ? BUNDLE_IMAGE_STRONG_MAX_DIMENSION : BUNDLE_IMAGE_MAX_DIMENSION;
  const quality =
    compression === "strong" ? BUNDLE_IMAGE_STRONG_JPEG_QUALITY : BUNDLE_IMAGE_JPEG_QUALITY;
  return sharp(Buffer.from(bytes))
    .rotate() // respecte l'orientation EXIF
    .resize({ width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality, progressive: true, mozjpeg: true })
    .toBuffer();
}

export interface BundleSource {
  bytes: Uint8Array;
  /** Type RÉEL déjà vérifié par magic bytes (PDF, JPEG, PNG, WebP). */
  mime: string;
}

/**
 * Fusionne les sources dans l'ORDRE du guide : justificatif d'affectation
 * (contrat signé), pièce d'identité, permis. Les PDF sont copiés page à
 * page ; les images sont compressées (sharp) puis placées sur une page A4.
 */
export interface BundleCover {
  plate: string;
  periodStart: string;
  periodEnd: string;
  declaredName: string;
  /** Libellés uniquement : aucun numéro d'identité ou de permis. */
  selectedLabels: string[];
}

/** Service partagé de génération : les deux workflows utilisent exactement la même fusion et couverture. */
export async function buildBundlePdf(parts: {
  justificatif: BundleSource | null;
  identity: BundleSource | null;
  license: BundleSource | null;
  compression?: BundleCompression;
  cover?: BundleCover;
}): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setTitle("Dossier Tasrih-Saeq");
  out.setProducer("AHMED-RED-CARS — gestion");

  const sources: BundleSource[] = [
    parts.justificatif,
    parts.identity,
    parts.license,
  ].filter((s): s is BundleSource => s !== null);

  if (parts.cover) {
    const { StandardFonts } = await import("pdf-lib");
    const font = await out.embedFont(StandardFonts.Helvetica);
    const cover = out.addPage([A4.width, A4.height]);
    cover.drawText("DOSSIER UNIQUE POUR LE PORTAIL", { x: PAGE_MARGIN, y: A4.height - 60, size: 16, font });
    cover.drawText(`Plaque : ${parts.cover.plate || "—"}`, { x: PAGE_MARGIN, y: A4.height - 100, size: 10, font });
    cover.drawText(`Période d'affectation : ${parts.cover.periodStart} — ${parts.cover.periodEnd}`, { x: PAGE_MARGIN, y: A4.height - 120, size: 10, font });
    cover.drawText(`Déclaré : ${parts.cover.declaredName || "—"}`, { x: PAGE_MARGIN, y: A4.height - 140, size: 10, font });
    cover.drawText("Pièces incluses (numéro de page) :", { x: PAGE_MARGIN, y: A4.height - 185, size: 10, font });
    let pageNo = 2;
    for (const [index, source] of sources.entries()) {
      const count = source.mime === "application/pdf" ? (await PDFDocument.load(source.bytes, { ignoreEncryption: true })).getPageCount() : 1;
      const label = parts.cover.selectedLabels[index] || "Pièce";
      cover.drawText(`- ${label} : page${count > 1 ? "s" : ""} ${pageNo}${count > 1 ? ` à ${pageNo + count - 1}` : ""}`, { x: PAGE_MARGIN + 10, y: A4.height - 210 - index * 20, size: 9, font });
      pageNo += count;
    }
  }

  for (const source of sources) {
    if (source.mime === "application/pdf") {
      const src = await PDFDocument.load(source.bytes, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      for (const page of pages) out.addPage(page);
      continue;
    }
    // Image (JPEG / PNG / WebP) : compression sharp puis page A4.
    const jpeg = await compressImageForBundle(source.bytes, parts.compression || "standard");
    const image = await out.embedJpg(jpeg);
    const page = out.addPage([A4.width, A4.height]);
    const maxWidth = A4.width - PAGE_MARGIN * 2;
    const maxHeight = A4.height - PAGE_MARGIN * 2;
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
    const width = image.width * scale;
    const height = image.height * scale;
    page.drawImage(image, {
      x: (A4.width - width) / 2,
      y: (A4.height - height) / 2,
      width,
      height,
    });
  }

  if (out.getPageCount() === 0) {
    throw new Error("Aucune page à fusionner dans le dossier PDF unique.");
  }
  return out.save({ useObjectStreams: true });
}

import type { ClientPhotoSide } from "./client-photo-attachment";

export type ClientScanKind = "PIECE_IDENTITE" | "PERMIS";

export class ClientDocumentReaderUnavailableError extends Error {}
export class ClientDocumentReaderTimeoutError extends Error {}
export class ClientDocumentNoTextError extends Error {}

const OCR_IMAGE_MAX_SIDE = 2200;
const IMAGE_READ_TIMEOUT_MS = 30_000;
const PDF_READ_TIMEOUT_MS = 60_000;

const labels = {
  firstName: /^(?:pr[ée]noms?)\s*[:：-]?\s+(.+)$/iu,
  lastName: /^(?:noms?(?: de famille)?)\s*[:：-]?\s+(.+)$/iu,
  firstNameAr: /^(?:الاسم الشخصي|الإسم الشخصي|الاسم|الإسم)\s*[:：-]?\s+(.+)$/u,
  lastNameAr: /^(?:الاسم العائلي|الإسم العائلي|النسب)\s*[:：-]?\s+(.+)$/u,
  city: /^(?:ville(?: de résidence)?)[\s:：-]+([\p{Script=Latin}\p{M} .’'-]{2,120})$/iu,
  cityAr: /^المدينة[\s:：-]+([\p{Script=Arabic}\p{M} ]{2,120})$/u,
  locality: /^(?:province|localit[ée]|العمالة|الجماعة)[\s:：-]+([\p{L}\p{M} .’'-]{2,120})$/iu,
  postalCode: /^(?:code postal|الرمز البريدي)\s*[:：-]?\s+(\d{4,10})$/iu,
  licenseNumber: /^(?:n[°º.]?\s*(?:du\s+)?permis|permis\s+n[°º.]|num[ée]ro (?:du )?permis|رقم (?:رخصة السياقة|الرخصة))\s*[:：-]?\s+([\p{L}\d/ -]{3,24})$/iu,
  licenseIssueDate: /^(?:d[ée]livr[ée] le|date de d[ée]livrance|تاريخ الإصدار)\s*[:：-]?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})$/iu,
  licenseExpiryDate: /^(?:valable jusqu['’]au|date d['’]expiration|تاريخ انتهاء الصلاحية)\s*[:：-]?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})$/iu,
} as const;

const printedCinLabel = /^(?:(?:n[°º.]?\s*)?(?:c\.?i\.?n\.?|c\.?n\.?i\.?e?\.?|بطاقة التعريف)|رقم البطاقة)(?=$|[\s:：-])[\s:：-]*/iu;
const printedPermitLabel = /^(?:n[°º.]?\s*(?:du\s+)?permis|permis\s+n[°ºo.]|num[ée]ro (?:du )?permis|رقم (?:رخصة السياقة|الرخصة))(?=$|[\s:：-])[\s:：-]*/iu;
const printedIssueLabel = /^(?:d[ée]livr[ée] le|date de d[ée]livrance|تاريخ الإصدار)(?=$|[\s:：-])[\s:：-]*/iu;
const printedExpiryLabel = /^(?:valable jusqu['’]au|date d['’]expiration|fin de validit[ée]|تاريخ انتهاء الصلاحية|نهاية الصلاحية)(?=$|[\s:：-])[\s:：-]*/iu;

const addressLabel = /^(?:[\p{L}\d][.\s]+)?(adresse(?:[\s/–-]+العنوان)?|العنوان(?:[\s/–-]+adresse)?)(?=$|[\s:：–-])[\s:：–-]*/iu;
const otherField = /^(?:noms?|pr[ée]noms?|date|n[ée]e?\b|lieu|ville|nationalit[ée]|sexe|code postal|pays|royaume|c\.?n\.?i\.?e?\b|permis|d[ée]livr[ée]|valable|الاسم|الإسم|النسب|تاريخ|مكان|المدينة|الجنسية|الجنس|المملكة|رقم البطاقة|الرمز البريدي)(?=$|[\s:：–-])/iu;

function documentLines(text: string) {
  return text.normalize("NFKC").replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function labeledValue(lines: string[], index: number, label: RegExp) {
  const match = label.exec(lines[index]);
  if (!match) return "";
  return lines[index].slice(match[0].length) || lines[index + 1] || "";
}

function readPrintedCin(lines: string[]) {
  for (let i = 0; i < lines.length; i++) {
    const value = labeledValue(lines, i, printedCinLabel);
    if (/^[a-z]{1,2}\s*\d{3,8}$/iu.test(value)) return value.replace(/\s/g, "").toUpperCase();
  }
}

function readDocumentAddresses(text: string) {
  const result: { address?: string; addressAr?: string } = {};
  const explicit = new Set<keyof typeof result>();
  for (const page of text.split("\f")) {
    const lines = documentLines(page);
    for (const [i, line] of lines.entries()) {
      const label = addressLabel.exec(line);
      if (!label) continue;
      const french = /adresse/iu.test(label[1]);
      const arabic = label[1].includes("العنوان");
      const inline = line.slice(label[0].length);
      const hasSeparator = !inline || /[:：–-]\s*$/u.test(label[0]);
      const candidates = inline ? [inline] : lines.slice(i + 1, i + (french && arabic ? 3 : 2));
      for (const candidate of candidates) {
        // Edge marks on older cards are sometimes returned as one isolated Latin character.
        const lineEnd = candidate.replace(/[\s\p{P}]+$/u, "");
        const value = arabic ? lineEnd.replace(/(?<=\p{Script=Arabic})\s+[a-z]$/iu, "") :
          lineEnd.replace(/(?<=\p{Script=Latin})\s+\p{Script=Arabic}$/u, "");
        if (addressLabel.test(value) || otherField.test(value) || value.includes("<<") || value.length > 500) break;
        const latin = /\p{Script=Latin}/u.test(value);
        const rtl = /\p{Script=Arabic}/u.test(value);
        const key = french && latin && !rtl ? "address" :
          arabic && rtl && !/\p{Script=Latin}{2,}/u.test(value) ? "addressAr" : null;
        if (key && (!result[key] || hasSeparator && !explicit.has(key))) {
          result[key] = value;
          if (hasSeparator) explicit.add(key);
        }
      }
    }
  }
  return result;
}

// Only infer the town from the address when the two printed versions agree.
const bilingualTowns = [
  ["Casablanca", "الدار البيضاء"], ["Rabat", "الرباط"], ["Salé", "سلا"],
  ["Fès", "فاس"], ["Meknès", "مكناس"], ["Marrakech", "مراكش"],
  ["Tanger", "طنجة"], ["Tétouan", "تطوان"], ["Oujda", "وجدة"],
  ["Agadir", "أكادير"], ["Kénitra", "القنيطرة"], ["Safi", "آسفي"],
] as const;

function addressTown(address?: string, addressAr?: string): Record<string, string> {
  if (!address || !addressAr) return {};
  const normalize = (value: string) => value.normalize("NFD").toLowerCase().replace(/\p{M}/gu, "").replace(/[\s\p{P}]+$/u, "");
  const french = " " + normalize(address);
  const arabic = " " + normalize(addressAr);
  const match = bilingualTowns.find(([fr, ar]) => french.endsWith(" " + normalize(fr)) && arabic.endsWith(" " + normalize(ar)));
  return match ? { city: match[0], cityAr: match[1] } : {};
}

// The Moroccan CNIE has a TD1 machine-readable zone on its reverse.
// Read names only when the surrounding three lines match that structure.
function readMoroccanIdZone(lines: string[]) {
  for (let i = 0; i + 2 < lines.length; i++) {
    const [front, dates, names] = lines.slice(i, i + 3).map(line => line.replace(/\s/g, ""));
    if (front.length !== 30 || !/^I[A-Z<]MAR[A-Z0-9<]+$/.test(front) ||
      dates.length !== 30 || dates.slice(15, 18) !== "MAR" || names.length !== 30) continue;
    const nameMatch = /^([A-Z]+(?:<[A-Z]+)*)<<([A-Z]+(?:<[A-Z]+)*)<+$/.exec(names);
    if (!nameMatch) continue;
    const optionalId = /^\d{0,3}([A-Z]{1,2}\d{3,8})<+$/.exec(front.slice(15))?.[1];
    return {
      ...(optionalId ? { cin: optionalId } : {}),
      lastName: nameMatch[1].replace(/</g, " "),
      firstName: nameMatch[2].replace(/</g, " "),
    };
  }
  return {};
}

function readLegacyMoroccanId(lines: string[]) {
  const result: Record<string, string> = {};
  const heading = lines.findIndex(line => /carte nationale d[\s'’]*identit[ée]/iu.test(line));
  const validity = lines.some(line => /^valable\b.*\d{1,2}[./-]\d{1,2}[./-]\d{4}/iu.test(line));
  const born = lines.findIndex((line, i) => i > heading &&
    (/(?:^n[ée]e?\s*le\b|مزداد بتاريخ)/iu.test(line) ||
      validity && /^\p{Script=Latin}{2}\s+le\s+\d{1,2}[./-]\d{1,2}[./-]\d{4}/iu.test(line)));
  const legacy = heading >= 0 && born > heading && born - heading <= 10;
  if (legacy) {
    const printed = lines.slice(heading + 1, born);
    const latin = printed.flatMap(line => {
      const value = line.split(/\p{Script=Arabic}/u)[0].trim();
      return /^[A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ .’'-]{2,80}$/u.test(value) ? [value] : [];
    });
    const arabic = printed.flatMap(line => {
      const value = /[\p{Script=Arabic}\p{M} ]+$/u.exec(line)?.[0].trim();
      return value && value.length >= 3 && !/المملكة|البطاقة|الوطنية|التعريف/u.test(value) ? [value] : [];
    });
    if (latin.length === 2) [result.firstName, result.lastName] = latin;
    if (arabic.length === 2) [result.firstNameAr, result.lastNameAr] = arabic;
  }
  const rear = lines.some(line => /^fils de\b|^fille de\b/iu.test(line)) && lines.some(line => addressLabel.test(line));
  if (legacy || rear) {
    const ids = new Set(lines.flatMap(line => {
      const match = legacy ? /^([A-Z]{1,2}\s*\d{6})$/u.exec(line) :
        /^(?:n[°ºo.]\s*)?([A-Z]{1,2}\s*\d{6})\s*(?:رقم|\p{Script=Arabic})?(?:\s+valable\b.*)?$/iu.exec(line);
      return match ? [match[1].replace(/\s/g, "").toUpperCase()] : [];
    }));
    if (ids.size === 1) result.cin = [...ids][0];
  }
  return result;
}

function readMoroccanLicenseLabels(lines: string[]) {
  const result: Record<string, string> = {};
  const date = "(\\d{1,2}\\s*[./-]\\s*\\d{1,2}\\s*[./-]\\s*\\d{4})(?!\\d)";
  const standaloneDate = new RegExp(`^${date}\\s*[|.:]*$`, "u");
  const expiryLabel = /fin\s+de\s+validit[ée]|(?:نهاية|انتهاء)\s+الصلاحية/iu;
  const permitHeading = lines.some(value => /permis\s+de\s+conduire|\bnaissance\b|مكان\s+الازدياد/iu.test(value));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const name = /^(?:(pr[ée]nom|nom)\s*\(?s?\)?[\s:;,./-]*(?:[a-z]{1,3}\s+)?[\p{Script=Arabic}\p{M} ]{2,40}|[\p{Script=Arabic}\p{M} ]{2,40}\s*\/\s*(pr[ée]nom|nom))\s*[:：-]?$/iu.exec(line);
    if (name) {
      const key = /^pr/iu.test(name[1] || name[2]) ? "firstName" : "lastName";
      for (const value of lines.slice(i + 1, i + 3)) {
        if (otherField.test(value) || addressLabel.test(value)) break;
        if (/^[A-ZÀ-ÖØ-Ý][\p{Script=Latin}\p{M} .’'-]{1,119}$/u.test(value) && !/^(?:nom|prénom|date|adresse|permis)\b/iu.test(value)) result[key] ??= value;
        if (/^[\p{Script=Arabic}\p{M} ]{2,120}$/u.test(value) && /\p{L}/u.test(value) && !/^(?:الاسم|تاريخ|رقم|العنوان)/u.test(value)) result[`${key}Ar`] ??= value;
      }
    }
    const number = /^(?:[=•-]\s*)?permis\s+(?:n[°ºo.]|[a-z][°º])\s*[:：]?\s*(\d{1,4}\s*\/\s*\d{3,8})\b/iu.exec(line);
    const bilingualNumber = /رقم\s+الرخصة\s*(\d{1,4}\s*\/\s*\d{3,8})\s+permis\s+n[°ºo.]/iu.exec(line);
    const permitNumber = number?.[1] ?? bilingualNumber?.[1];
    if (permitNumber) result.licenseNumber ??= permitNumber.replace(/\s/g, "");
    const labeledNumber = labeledValue(lines, i, printedPermitLabel);
    if (/^\d{1,4}\s*\/\s*\d{3,8}$/u.test(labeledNumber)) {
      result.licenseNumber ??= labeledNumber.replace(/\s/g, "");
    }
    for (const [key, label] of [
      ["licenseIssueDate", printedIssueLabel], ["licenseExpiryDate", printedExpiryLabel],
    ] as const) {
      const value = standaloneDate.exec(labeledValue(lines, i, label))?.[1];
      const parsed = value && parseDate(value);
      if (parsed) result[key] ??= parsed;
    }

    const expiry = expiryLabel.exec(line);
    // The exchange and end-of-validity lines are paired on the Moroccan permit reverse.
    const expiryAfterExchange = (/^fin\s+d[eu]\s+\p{L}{3,10}\b/iu.test(line) || /\bvalidit[ée]/iu.test(line)) &&
      /^[ée]change\s+le\s+\d{1,2}[./-]\d{1,2}[./-]\d{4}/iu.test(lines[i - 1] ?? "");
    if (expiry || expiryAfterExchange) {
      const inline = expiry && new RegExp(date, "u").exec(line.slice(expiry.index + expiry[0].length))?.[1];
      const value = inline || standaloneDate.exec(lines[i + 1] ?? "")?.[1];
      const parsed = value && parseDate(value);
      if (parsed) result.licenseExpiryDate ??= parsed;
    }
    // This front layout prints “Le” below the place of issue, while birth has its own label.
    if (result.licenseNumber) {
      const frontLayout = permitHeading || Boolean(result.firstName && result.lastName);
      const issue = frontLayout
        ? new RegExp(`^le\\s+${date}(?:\\s+[0-9])?[\\s\\p{P}\\p{Script=Arabic}]*$`, "iu").exec(line)?.[1]
        : undefined;
      let belowPlace: string | undefined;
      if (/^d[ée]livr[ée]\s+[^\s\d]+\s+[\p{L}\p{M} .'-]+$/iu.test(line)) {
        const next = lines[i + 1] ?? "";
        belowPlace = standaloneDate.exec(next)?.[1] ??
          (/^[\p{L}\p{M}]{1,3}[.\s]*$/u.test(next) ? standaloneDate.exec(lines[i + 2] ?? "")?.[1] : undefined);
      }
      const issueDate = issue ?? belowPlace;
      const parsed = issueDate && parseDate(issueDate);
      if (parsed) result.licenseIssueDate ??= parsed;
    }
  }
  return result;
}

function parseDate(value: string) {
  const [day, month, year] = value.split(/[./-]/).map(Number);
  if (year < 1900 || year > 2200) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 ? date.toISOString().slice(0, 10) : "";
}

export function extractClientDocumentFields(text: string, kind: ClientScanKind): Record<string, string> {
  const lines = documentLines(text.replace(/\f/g, "\n"));
  const pages = text.split("\f").map(documentLines);
  const result: Record<string, string> = {};
  for (const page of pages) {
    const found = kind === "PIECE_IDENTITE"
      ? { ...readLegacyMoroccanId(page), ...readMoroccanIdZone(page) }
      : readMoroccanLicenseLabels(page);
    for (const [key, value] of Object.entries(found)) result[key] ??= value;
  }
  if (kind === "PIECE_IDENTITE") {
    const printedCin = pages.map(readPrintedCin).find(Boolean);
    if (printedCin) result.cin = printedCin;
  }
  for (const [key, regex] of Object.entries(labels)) {
    if (key.startsWith("license") && kind !== "PERMIS") continue;
    const match = lines.map(line => regex.exec(line)).find(Boolean);
    let value = match?.[1].trim() || "";
    if (key === "licenseNumber" && (result.licenseNumber || !/\d/.test(value))) continue;
    if (key.endsWith("Date") && value) value = parseDate(value);
    if (["firstName", "lastName", "firstNameAr", "lastNameAr"].includes(key) &&
      !/^[\p{L}\p{M} .’'-]{2,120}$/u.test(value)) continue;
    if (value && value.length <= 500) result[key] = value;
  }
  const addresses = readDocumentAddresses(text);
  return { ...addressTown(addresses.address, addresses.addressAr), ...result, ...addresses };
}

// Bound the render work on mobile. The original PDF is still attached intact.
async function readPdfPages(
  file: File,
  recognize: (canvas: HTMLCanvasElement) => Promise<string>,
  signal: AbortSignal,
  kind: ClientScanKind,
  reportPartial: (fields: Record<string, string>) => void,
) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const task = getDocument({ data, maxImageSize: 20_000_000 });
  let destruction: Promise<void> | undefined;
  const destroy = () => destruction ??= task.destroy();
  const cancel = () => void destroy().catch(() => {});
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
      const page = await pdf.getPage(i);
      signal.throwIfAborted();
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, OCR_IMAGE_MAX_SIDE / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      try {
        await page.render({ canvas, viewport }).promise;
        pages.push(await recognize(canvas));
        reportPartial(extractClientDocumentFields(pages.join("\f"), kind));
      } finally {
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    }
    return pages.join("\f");
  } finally {
    signal.removeEventListener("abort", cancel);
    await destroy();
  }
}

type OcrLayout = "auto" | "sparse" | "block";
type PhotoTurn = 0 | -90 | 90 | 180;
type PhotoFrame = { turn: PhotoTurn; top: number; height: number };

function orientedPhotoSize(bitmap: ImageBitmap, turn: PhotoTurn) {
  return Math.abs(turn) === 90 ? [bitmap.height, bitmap.width] : [bitmap.width, bitmap.height];
}

function drawOrientedPhoto(context: CanvasRenderingContext2D, bitmap: ImageBitmap, width: number, height: number, turn: PhotoTurn) {
  if (turn === -90) context.translate(0, height);
  else if (turn === 90) context.translate(width, 0);
  else if (turn === 180) context.translate(width, height);
  if (turn !== 0) context.rotate(turn * Math.PI / 180);
  if (Math.abs(turn) === 90) context.drawImage(bitmap, 0, 0, height, width);
  else context.drawImage(bitmap, 0, 0, width, height);
}

function clearCanvas(canvas?: HTMLCanvasElement) {
  if (canvas) canvas.width = canvas.height = 0;
}

function stretchGray(context: CanvasRenderingContext2D, width: number, height: number) {
  const pixels = context.getImageData(0, 0, width, height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const gray = Math.round((pixels.data[i] * 77 + pixels.data[i + 1] * 150 + pixels.data[i + 2] * 29) / 256);
    histogram[gray]++;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
  }
  const percentile = (ratio: number) => {
    let sum = 0;
    return histogram.findIndex(count => (sum += count) >= width * height * ratio);
  };
  const black = percentile(0.01);
  const white = percentile(0.99);
  if (white > black) {
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = (pixels.data[i] - black) * 255 / (white - black);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
    }
  }
  context.putImageData(pixels, 0, 0);
}

async function readExpiryRegion(
  file: File,
  recognize: (image: HTMLCanvasElement, layout: OcrLayout, digitsOnly: boolean) => Promise<string>,
  signal: AbortSignal,
  frame: PhotoFrame,
) {
  // Resample this small area directly from the camera image to keep the thin date strokes.
  const bitmap = await createImageBitmap(file);
  const region = document.createElement("canvas");
  try {
    try {
      signal.throwIfAborted();
      const [nativeWidth, nativeHeight] = orientedPhotoSize(bitmap, frame.turn);
      const width = Math.min(1850, nativeWidth);
      const height = width * nativeHeight / nativeWidth;
      region.width = Math.max(1, Math.round(width * .35));
      region.height = Math.max(1, Math.round(height * frame.height * .14));
      const context = region.getContext("2d");
      if (!context) return "";
      context.imageSmoothingQuality = "high";
      context.filter = "grayscale(1) contrast(2)";
      context.translate(-width * .08, -height * (frame.top + frame.height * .6));
      drawOrientedPhoto(context, bitmap, width, height, frame.turn);
    } finally {
      bitmap.close();
    }
    return await recognize(region, "sparse", true);
  } finally {
    clearCanvas(region);
  }
}

async function readPhoto(
  file: File,
  recognize: (image: File | HTMLCanvasElement, layout?: OcrLayout, digitsOnly?: boolean) => Promise<string>,
  signal: AbortSignal,
  limitPhotoSize: boolean,
  kind: ClientScanKind,
  side?: ClientPhotoSide,
  reportPartial?: (fields: Record<string, string>) => void,
) {
  if (!limitPhotoSize || typeof createImageBitmap !== "function") return recognize(file);
  let canvas: HTMLCanvasElement | undefined;
  let portrait = false;
  let useCardLayout = Boolean(side);
  const maxSide = (cardLayout: boolean) =>
    cardLayout ? (kind === "PERMIS" && side === "back" ? 2400 : 1850) : OCR_IMAGE_MAX_SIDE;
  const render = (bitmap: ImageBitmap, frame: PhotoFrame) => {
    signal.throwIfAborted();
    const [nativeWidth, nativeHeight] = orientedPhotoSize(bitmap, frame.turn);
    const scale = Math.min(1, maxSide(useCardLayout) / Math.max(nativeWidth, nativeHeight * frame.height));
    const target = document.createElement("canvas");
    target.width = Math.max(1, Math.round(nativeWidth * scale));
    target.height = Math.max(1, Math.round(nativeHeight * frame.height * scale));
    const context = target.getContext("2d", { alpha: false });
    if (!context) {
      clearCanvas(target);
      return;
    }
    try {
      context.imageSmoothingQuality = kind === "PIECE_IDENTITE" ? "high" : "low";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, target.width, target.height);
      const fullHeight = frame.height === 1 ? target.height : nativeHeight * scale;
      if (frame.top) context.translate(0, -fullHeight * frame.top);
      drawOrientedPhoto(context, bitmap, target.width, fullHeight, frame.turn);
      if (useCardLayout && kind === "PERMIS") stretchGray(context, target.width, target.height);
      return target;
    } catch (error) {
      clearCanvas(target);
      throw error;
    }
  };
  try {
    const bitmap = await createImageBitmap(file);
    let frame: PhotoFrame;
    let cardBand: PhotoFrame;
    try {
      portrait = bitmap.height > bitmap.width;
      useCardLayout ||= portrait;
      frame = { turn: portrait ? -90 : 0, top: 0, height: 1 };
      const bandHeight = Math.min(1, bitmap.width * .75 / bitmap.height);
      cardBand = { turn: 0, top: (1 - bandHeight) / 2, height: bandHeight };
      canvas = render(bitmap, frame);
    } finally {
      bitmap.close();
    }
    if (!canvas) return recognize(file);
    // Try the existing reader first for an imported landscape image, then retry
    // with document layout detection when it recognizes nothing.
    if (!useCardLayout) {
      const text = await recognize(canvas);
      if (Object.keys(extractClientDocumentFields(text, kind)).length) return text;
    }
    const best: Record<string, string> = {};
    const variants: string[] = [];
    let source = canvas;
    const keep = (text: string) => {
      const fields = extractClientDocumentFields(text, kind);
      if (!Object.keys(fields).length) return;
      variants.push(text);
      for (const [key, value] of Object.entries(fields)) best[key] ??= value;
      reportPartial?.(extractClientDocumentFields(variants.join("\f"), kind));
    };
    const attempt = async (region: [number, number, number, number], mode: OcrLayout) => {
      signal.throwIfAborted();
      const [x, y, w, h] = region;
      const crop = document.createElement("canvas");
      const width = Math.round(source.width * w);
      const height = Math.round(source.height * h);
      crop.width = width;
      crop.height = height;
      try {
        const context = crop.getContext("2d");
        if (!context) return;
        context.drawImage(source, source.width * x, source.height * y, width, height, 0, 0, width, height);
        if (kind === "PIECE_IDENTITE" || !useCardLayout) stretchGray(context, crop.width, crop.height);
        const text = await recognize(crop, mode);
        keep(text);
        return text;
      } finally {
        clearCanvas(crop);
      }
    };
    const complete = () => {
      const reverse = side === "back" || (!side && (kind === "PERMIS" ? best.licenseExpiryDate : best.address || best.addressAr));
      const desired = kind === "PERMIS"
        ? (reverse ? ["licenseExpiryDate"] : ["licenseNumber", "licenseIssueDate", "firstName", "lastName"])
        : (reverse ? ["address", "addressAr"] : ["cin", "firstName", "lastName"]);
      return desired.every(key => best[key]);
    };
    const inspect = async (activeFrame: PhotoFrame) => {
      const whole = await attempt([0, 0, 1, 1], "auto");
      if (complete()) return;
      if (kind === "PERMIS" && (side === "back" || (!side && !best.licenseNumber))) {
        const lower = await attempt([.06, .43, .4, .37], "block");
        if (!best.licenseExpiryDate && lower && /(?:^|\n)[ée]change\s+le\s+\d/iu.test(lower) &&
          /(?:^|\n)fin\b|validit[ée]|نهاية/iu.test(lower)) {
          // On this reverse layout the expiry value is below the printed exchange and validity labels.
          const focused = await readExpiryRegion(file, recognize, signal, activeFrame);
          const exchanged = /^[ée]change\s+le\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})/imu.exec(lower)?.[1];
          const exchangeDate = exchanged && parseDate(exchanged);
          const dates = new Set(documentLines(focused).flatMap(line => {
            const compact = line.replace(/\s/g, "");
            if (!/^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/u.test(compact)) return [];
            const date = parseDate(compact);
            return date && (!exchangeDate || date > exchangeDate) ? [compact] : [];
          }));
          if (dates.size === 1) keep(`Fin de validité\n${[...dates][0]}`);
        }
        if (side === "back" || complete()) return;
      }
      if (kind === "PIECE_IDENTITE" && side === "front") {
        // Older cards have a separate column for the unlabeled Latin names and the printed CIN near the portrait.
        const left = await attempt([.18, .23, .315, .51], "block");
        if (!best.cin && best.firstName && best.lastName && left) {
          const right = await attempt([.51, .26, .35, .52], "sparse");
          if (right) keep(`${left}\n${right}`);
        }
      }
      else {
        const wider = await attempt([.08, .12, .85, .72], "sparse");
        if (kind === "PERMIS" && side === "front" && best.licenseNumber && !best.licenseIssueDate) {
          const issue = await attempt([.36, .74, .37, .16], "block");
          if (issue) keep([whole, wider, issue].filter(Boolean).join("\n"));
        }
      }
    };
    await inspect(frame);
    // A tall image may hold either a sideways card or an upright card with margins.
    // Try the complete layout on the alternate orientations, not just a text probe.
    const alternatives: PhotoFrame[] = portrait
      ? [cardBand, { turn: 90, top: 0, height: 1 }, { turn: 0, top: 0, height: 1 }]
      : [{ turn: 180, top: 0, height: 1 }, { turn: 90, top: 0, height: 1 }];
    for (const alternate of alternatives) {
      if (complete() || (!portrait && variants.length)) break;
      signal.throwIfAborted();
      clearCanvas(canvas);
      const alternateBitmap = await createImageBitmap(file);
      try {
        canvas = render(alternateBitmap, alternate);
      } finally {
        alternateBitmap.close();
      }
      if (!canvas) break;
      source = canvas;
      await inspect(alternate);
    }
    return variants.join("\f");
  } finally {
    clearCanvas(canvas);
  }
}

async function startClientDocumentReader(onError: (reason: unknown) => void) {
  const { default: tesseract } = await import("tesseract.js");
  return tesseract.createWorker(["fra", "ara"], 1, {
    workerPath: "/ocr/worker.min.js", corePath: new URL("/ocr", location.origin).href,
    langPath: new URL("/ocr", location.origin).href, workerBlobURL: false, cacheMethod: "none", errorHandler: onError,
  });
}

export async function readClientDocument(file: File, kind: ClientScanKind, pdf: boolean, mobile = false, side?: ClientPhotoSide) {
  const controller = new AbortController();
  const { signal } = controller;
  const interrupted = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const timeout = mobile ? setTimeout(
    () => controller.abort(new ClientDocumentReaderTimeoutError()),
    pdf ? PDF_READ_TIMEOUT_MS : IMAGE_READ_TIMEOUT_MS,
  ) : undefined;
  try {
    const starting = startClientDocumentReader(() => controller.abort()).then(async worker => {
      // Startup has no cancellation API. Dispose of a worker that becomes ready after the deadline.
      if (signal.aborted) {
        await worker.terminate();
        signal.throwIfAborted();
      }
      return worker;
    });
    const worker = await Promise.race([interrupted, starting]).catch(error => {
      if (error instanceof ClientDocumentReaderTimeoutError) throw error;
      throw new ClientDocumentReaderUnavailableError();
    });
    try {
      let partialFields: Record<string, string> | undefined;
      const reportPartial = (fields: Record<string, string>) => {
        if (Object.keys(fields).length) partialFields = fields;
      };
      let sawText = false;
      const recognize = async (image: File | HTMLCanvasElement, layout?: OcrLayout, digitsOnly = false) => {
        signal.throwIfAborted();
        if (layout) {
          const { default: { PSM } } = await import("tesseract.js");
          await Promise.race([interrupted, worker.setParameters({
            tessedit_pageseg_mode: layout === "auto" ? PSM.AUTO : layout === "sparse" ? PSM.SPARSE_TEXT : PSM.SINGLE_BLOCK,
            tessedit_char_whitelist: digitsOnly ? "0123456789/. -" : "",
          })]);
        }
        const { data } = await Promise.race([interrupted, worker.recognize(image)]);
        sawText ||= Boolean(data.text.trim());
        return data.text;
      };
      try {
        const text = await Promise.race([
          interrupted,
          pdf ? readPdfPages(file, recognize, signal, kind, reportPartial) :
            readPhoto(file, recognize, signal, mobile, kind, side, reportPartial),
        ]);
        if (!sawText) throw new ClientDocumentNoTextError();
        return extractClientDocumentFields(text, kind);
      } catch (error) {
        // A slower fallback must not discard fields already read from this document.
        if (error instanceof ClientDocumentReaderTimeoutError && partialFields) return partialFields;
        throw error;
      }
    } finally {
      await worker.terminate();
    }
  } finally {
    clearTimeout(timeout);
  }
}

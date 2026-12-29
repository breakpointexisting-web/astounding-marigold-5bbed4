export type ClientScanKind = "PIECE_IDENTITE" | "PERMIS";

export class ClientDocumentReaderUnavailableError extends Error {}

const labels = {
  firstName: /^(?:pr[ée]noms?)\s*[:：-]?\s+(.+)$/iu,
  lastName: /^(?:noms?(?: de famille)?)\s*[:：-]?\s+(.+)$/iu,
  firstNameAr: /^(?:الاسم الشخصي|الإسم الشخصي|الاسم|الإسم)\s*[:：-]?\s+(.+)$/u,
  lastNameAr: /^(?:الاسم العائلي|الإسم العائلي|النسب)\s*[:：-]?\s+(.+)$/u,
  postalCode: /^(?:code postal|الرمز البريدي)\s*[:：-]?\s+(\d{4,10})$/iu,
  cin: /^(?:(?:n[°º.]?\s*)?(?:c\.?n\.?i\.?e?\.?|بطاقة التعريف)|رقم البطاقة)\s*[:：-]?\s+([a-z]{1,2}\s*\d{3,8})$/iu,
  licenseNumber: /^(?:n[°º.]?\s*(?:du\s+)?permis|permis\s+n[°º.]|num[ée]ro (?:du )?permis|رقم (?:رخصة السياقة|الرخصة))\s*[:：-]?\s+([\p{L}\d/ -]{3,24})$/iu,
  licenseIssueDate: /^(?:d[ée]livr[ée] le|date de d[ée]livrance|تاريخ الإصدار)\s*[:：-]?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})$/iu,
  licenseExpiryDate: /^(?:valable jusqu['’]au|date d['’]expiration|تاريخ انتهاء الصلاحية)\s*[:：-]?\s+(\d{1,2}[./-]\d{1,2}[./-]\d{4})$/iu,
} as const;

const addressLabel = /^(adresse(?:[\s/–-]+العنوان)?|العنوان(?:[\s/–-]+adresse)?)(?=$|[\s:：–-])[\s:：–-]*/iu;
const otherField = /^(?:noms?|pr[ée]noms?|date|n[ée]e?\b|lieu|ville|nationalit[ée]|sexe|code postal|pays|royaume|c\.?n\.?i\.?e?\b|permis|d[ée]livr[ée]|valable|الاسم|الإسم|النسب|تاريخ|مكان|المدينة|الجنسية|الجنس|المملكة|رقم البطاقة|الرمز البريدي)(?=$|[\s:：–-])/iu;

function documentLines(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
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
      for (const value of candidates) {
        if (addressLabel.test(value) || otherField.test(value) || value.includes("<<") || value.length > 500) break;
        const latin = /\p{Script=Latin}/u.test(value);
        const rtl = /\p{Script=Arabic}/u.test(value);
        const key = french && latin && !rtl ? "address" : arabic && rtl && !latin ? "addressAr" : null;
        if (key && (!result[key] || hasSeparator && !explicit.has(key))) {
          result[key] = value;
          if (hasSeparator) explicit.add(key);
        }
      }
    }
  }
  return result;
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

function readMoroccanLicenseLabels(lines: string[]) {
  const result: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const name = /^\s*(pr[ée]nom|nom)\s*\(?s?\)?[\s:;,./-]*(?:[a-z]{1,3}\s+)?(?:الاسم|الإسم|النسب)(?:\s+(?:الشخصي|العائلي))?\s*[:：-]?\s*$/iu.exec(line);
    if (name) {
      const key = /^pr/iu.test(name[1]) ? "firstName" : "lastName";
      for (const value of lines.slice(i + 1, i + 3)) {
        if (/^[A-ZÀ-ÖØ-Ý][\p{Script=Latin}\p{M} .’'-]{1,119}$/u.test(value) && !/^(?:nom|prénom|date|adresse|permis)\b/iu.test(value)) result[key] ??= value;
        if (/^[\p{Script=Arabic}\p{M} ]{2,120}$/u.test(value) && /\p{L}/u.test(value) && !/^(?:الاسم|تاريخ|رقم|العنوان)/u.test(value)) result[`${key}Ar`] ??= value;
      }
    }
    const number = /^(?:[=•-]\s*)?permis\s+(?:n[°ºo.]|[a-z][°º])\s*[:：]?\s*(\d{1,4}\s*\/\s*\d{3,8})\b/iu.exec(line);
    if (number) result.licenseNumber ??= number[1].replace(/\s/g, "");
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
  const result: Record<string, string> = kind === "PIECE_IDENTITE" ? readMoroccanIdZone(lines) : readMoroccanLicenseLabels(lines);
  for (const [key, regex] of Object.entries(labels)) {
    if (key.startsWith("license") && kind !== "PERMIS" || key === "cin" && kind !== "PIECE_IDENTITE") continue;
    const match = lines.map(line => regex.exec(line)).find(Boolean);
    let value = match?.[1].trim() || "";
    if (key === "cin") value = value.replace(/\s/g, "").toUpperCase();
    if (key === "licenseNumber" && !/\d/.test(value)) continue;
    if (key.endsWith("Date") && value) value = parseDate(value);
    if (["firstName", "lastName", "firstNameAr", "lastNameAr"].includes(key) &&
      !/^[\p{L}\p{M} .’'-]{2,120}$/u.test(value)) continue;
    if (value && value.length <= 500) result[key] = value;
  }
  return { ...result, ...readDocumentAddresses(text) };
}

// Bound the render work on mobile. The original PDF is still attached intact.
async function readPdfPages(file: File, recognize: (canvas: HTMLCanvasElement) => Promise<string>) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), maxImageSize: 20_000_000 });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 4); i++) {
      const page = await pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, 2200 / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      try {
        await page.render({ canvas, viewport }).promise;
        pages.push(await recognize(canvas));
      } finally {
        canvas.width = canvas.height = 0;
        page.cleanup();
      }
    }
    return pages.join("\f");
  } finally {
    await task.destroy();
  }
}

async function startClientDocumentReader(onError: (reason: unknown) => void) {
  const { default: tesseract } = await import("tesseract.js");
  return tesseract.createWorker(["fra", "ara"], 1, {
    workerPath: "/ocr/worker.min.js", corePath: new URL("/ocr", location.origin).href,
    langPath: new URL("/ocr", location.origin).href, workerBlobURL: false, cacheMethod: "none", errorHandler: onError,
  });
}

export async function readClientDocument(file: File, kind: ClientScanKind, pdf: boolean) {
  let rejectWorker: (reason: unknown) => void = () => {};
  const workerError = new Promise<never>((_, reject) => { rejectWorker = reject; });
  const worker = await Promise.race([workerError, startClientDocumentReader(rejectWorker)]).catch(() => {
    throw new ClientDocumentReaderUnavailableError();
  });
  try {
    const recognize = async (image: File | HTMLCanvasElement) => (await worker.recognize(image)).data.text;
    const text = await Promise.race([workerError, pdf ? readPdfPages(file, recognize) : recognize(file)]);
    return extractClientDocumentFields(text, kind);
  } finally {
    await worker.terminate();
  }
}

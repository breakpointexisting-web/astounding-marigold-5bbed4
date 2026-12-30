import type { ClientScanKind } from "./client-document-ocr";

export const MAX_VISION_IMAGE_BYTES = 2_000_000;
const names = ["firstName", "lastName", "firstNameAr", "lastNameAr"] as const;
export const visionFields = {
  PIECE_IDENTITE: [...names, "cin", "address", "addressAr", "city", "cityAr", "locality", "postalCode", "birthDate", "identityExpiryDate"],
  PERMIS: [...names, "licenseNumber", "licenseIssueDate", "licenseExpiryDate", "licenseCountry"],
} as const;

type VisionField = (typeof visionFields)[ClientScanKind][number];
type Fields = Partial<Record<VisionField, string>>;
type MrzFields = Pick<Fields, "firstName" | "lastName" | "cin" | "birthDate" | "identityExpiryDate">;
export type VisionPage = {
  fields: Fields;
  mrz?: { status: "unreadable" } | { status: "read"; reference: MrzFields };
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function textValue(value: unknown, limit: number) {
  if (typeof value !== "string") return undefined;
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean || clean.length > limit || !/\p{L}|\p{N}/u.test(clean) ||
    /^(?:null|undefined|unknown|unreadable|not visible|il[l]?isible|inconnu|n\/?a)$/i.test(clean)) return undefined;
  return clean;
}

function checksum(value: string, check: string) {
  const weights = [7, 3, 1];
  return /\d/.test(check) && [...value].reduce((sum, ch, index) => {
    const digit = ch === "<" ? 0 : ch >= "A" ? ch.charCodeAt(0) - 55 : Number(ch);
    return sum + digit * weights[index % 3];
  }, 0) % 10 === Number(check);
}

export function readCnieMrz(value: unknown): VisionPage["mrz"] {
  if (value == null) return;
  const lines = typeof value === "string" ? value.trim().split(/\r?\n/) : value;
  if (!Array.isArray(lines) || lines.length !== 3 || !lines.every((line): line is string => typeof line === "string")) return { status: "unreadable" };
  const [front, dates, namesLine] = lines.map(line => line.replace(/\s/g, "").toUpperCase());
  if (!/^I[A-Z<]MAR[A-Z0-9<]{25}$/.test(front) ||
    !/^\d{7}[MFX<]\d{7}MAR[A-Z0-9<]{11}\d$/.test(dates) || !/^[A-Z<]{30}$/.test(namesLine) ||
    !checksum(front.slice(5, 14), front[14]) ||
    !checksum(dates.slice(0, 6), dates[6]) ||
    !checksum(dates.slice(8, 14), dates[14]) ||
    !checksum(front.slice(5) + dates.slice(0, 7) + dates.slice(8, 15) + dates.slice(18, 29), dates[29])) {
    return { status: "unreadable" };
  }
  const [lastName, firstName] = namesLine.split("<<");
  const cin = /^\d{0,3}([A-Z]{1,2}\d{3,8})<+$/.exec(front.slice(15))?.[1];
  // A full-width name can be truncated by the physical document.
  return { status: "read", reference: {
    ...(namesLine.endsWith("<") && firstName && lastName ? {
      firstName: firstName.replace(/</g, " "),
      lastName: lastName.replace(/</g, " "),
    } : {}),
    cin,
    birthDate: dates.slice(0, 6),
    identityExpiryDate: dates.slice(8, 14),
  } };
}

export function parseVisionResponse(kind: ClientScanKind, content: string): VisionPage {
  const data = JSON.parse(content);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid vision result");
  const source = record(data);
  const fields: Fields = {};
  for (const field of visionFields[kind]) {
    let value = textValue(source[field], field === "address" || field === "addressAr" ? 500 : 120);
    if (!value) continue;
    if (field.endsWith("Date") && !validDate(value)) continue;
    if (field.endsWith("Ar") && (!/\p{Script=Arabic}/u.test(value) || /\p{Script=Latin}/u.test(value))) continue;
    if ((field === "firstName" || field === "lastName") && (!/\p{Script=Latin}/u.test(value) || /\d|\p{Script=Arabic}/u.test(value))) continue;
    if ((field === "address" || field === "city") && !/\p{Script=Latin}/u.test(value)) continue;
    if (field === "cin") {
      value = value.replace(/\s/g, "").toUpperCase();
      if (!/^[A-Z]{1,2}\d{3,8}$/.test(value)) continue;
    }
    if (field === "licenseNumber" && (!/\d/.test(value) || !/^[\p{L}\p{N}/ .-]{1,40}$/u.test(value))) continue;
    if (field === "postalCode" && !/^\d{5}$/.test(value)) continue;
    fields[field] = value;
  }
  const mrz = kind === "PIECE_IDENTITE" ? readCnieMrz(source.mrz) : undefined;
  return { fields, mrz };
}

function folded(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function mergeVisionPages(pages: VisionPage[]) {
  const fields: Fields = {};
  const conflicts = new Set<VisionField>();
  const mrz = pages.flatMap(page => page.mrz ? [page.mrz] : []);
  const checked = new Set<VisionField>();
  for (const page of pages) {
    for (const [key, value] of Object.entries(page.fields) as [VisionField, string][]) {
      if (fields[key] && folded(fields[key]) !== folded(value)) conflicts.add(key);
      fields[key] ??= value;
    }
  }
  if (fields.licenseIssueDate && fields.licenseExpiryDate && fields.licenseIssueDate > fields.licenseExpiryDate) {
    conflicts.add("licenseIssueDate");
    conflicts.add("licenseExpiryDate");
  }
  for (const page of mrz) {
    if (page.status !== "read") continue;
    for (const [key, expected] of Object.entries(page.reference) as [VisionField, string | undefined][]) {
      const value = fields[key];
      if (!value || !expected) continue;
      const actual = key.endsWith("Date") ? value.slice(2).replaceAll("-", "") : folded(value);
      if (actual === folded(expected)) checked.add(key);
      else conflicts.add(key);
    }
  }
  for (const key of conflicts) {
    delete fields[key];
    checked.delete(key);
  }
  delete fields.birthDate;
  delete fields.identityExpiryDate;
  return { fields, conflicts: [...conflicts], mrz: !mrz.length ? "absent" as const
    : checked.size ? "compared" as const : "unverified" as const };
}

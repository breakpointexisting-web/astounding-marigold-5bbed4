const profileTextLimits = {
  firstNameAr: 120, lastNameAr: 120, addressAr: 500, cityAr: 120,
  locality: 120, postalCode: 20, residencePermitNumber: 40,
} as const;

export const IDENTITY_DOCUMENT_TYPES = ["cin", "residence_permit", "passport"] as const;

export type ClientTasrihProfile = Partial<Record<keyof typeof profileTextLimits, string | null>> & {
  foreignAddress?: boolean | null;
  identityDocumentType?: string | null;
};

export const clientTasrihSelect = {
  firstNameAr: true, lastNameAr: true, addressAr: true, cityAr: true, locality: true,
  postalCode: true, residencePermitNumber: true, foreignAddress: true, identityDocumentType: true,
} as const;

export function parseClientTasrihProfile(body: Record<string, unknown>): ClientTasrihProfile | null {
  const profile: ClientTasrihProfile = {};
  for (const field of Object.keys(profileTextLimits) as (keyof typeof profileTextLimits)[]) {
    const value = body[field];
    if (value === undefined) continue;
    if (value !== null && (typeof value !== "string" || value.trim().length > profileTextLimits[field])) return null;
    profile[field] = typeof value === "string" ? value.trim() || null : null;
  }
  if (body.identityDocumentType !== undefined) {
    const type = body.identityDocumentType;
    if (type !== null && type !== "" && !IDENTITY_DOCUMENT_TYPES.some(value => value === type)) return null;
    profile.identityDocumentType = typeof type === "string" ? type || null : null;
  }
  if (body.foreignAddress !== undefined) {
    const value = body.foreignAddress;
    if (value !== null && value !== "" && value !== "yes" && value !== "no" && typeof value !== "boolean") return null;
    profile.foreignAddress = value === null || value === "" ? null : value === true || value === "yes";
  }
  return profile;
}

export function clientPortalAddress(client: ClientTasrihProfile = {}) {
  const { firstNameAr, lastNameAr, addressAr, cityAr, locality, postalCode, foreignAddress } = client;
  return {
    firstNameAr: firstNameAr ?? undefined, lastNameAr: lastNameAr ?? undefined,
    addressAr: addressAr ?? undefined, cityAr: cityAr ?? undefined,
    locality: locality ?? undefined, postalCode: postalCode ?? undefined,
    foreignAddress: foreignAddress == null ? undefined : foreignAddress ? "yes" : "no",
  };
}

export function resolveClientIdentity(client: ClientTasrihProfile & {
  cin?: string | null; passportNumber?: string | null;
} = {}) {
  const numbers = { cin: client.cin, residence_permit: client.residencePermitNumber, passport: client.passportNumber };
  const type = IDENTITY_DOCUMENT_TYPES.find(value => value === client.identityDocumentType);
  if (type) return { idType: type, idNumber: numbers[type] || "" };
  for (const idType of ["cin", "passport", "residence_permit"] as const) {
    if (numbers[idType]) return { idType, idNumber: numbers[idType] };
  }
  return { idType: "", idNumber: "" };
}

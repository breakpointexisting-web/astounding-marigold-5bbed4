import { describe, expect, it } from "vitest";
import { clientPortalAddress, parseClientTasrihProfile, resolveClientIdentity } from "../src/lib/tasrih/client-profile";
import { extractClientDocumentFields } from "../src/lib/tasrih/client-document-ocr";
import { buildSnapshot } from "../src/lib/tasrih/pre-declaration";

describe("client Tasrih profile", () => {
  it("preserves missing fields on updates and distinguishes a domestic address from unknown", () => {
    expect(parseClientTasrihProfile({})).toEqual({});
    expect(parseClientTasrihProfile({ postalCode: " 00120 ", foreignAddress: "no", cityAr: "" }))
      .toEqual({ postalCode: "00120", foreignAddress: false, cityAr: null });
    expect(parseClientTasrihProfile({ foreignAddress: "unknown" })).toBeNull();
    expect(parseClientTasrihProfile({ postalCode: 120 })).toBeNull();
    expect(clientPortalAddress({ foreignAddress: false }).foreignAddress).toBe("no");
    expect(clientPortalAddress({}).foreignAddress).toBeUndefined();
  });

  it("uses the chosen ID and does not substitute another document number", () => {
    expect(resolveClientIdentity({ identityDocumentType: "residence_permit", cin: "AB123456", residencePermitNumber: "R123" }))
      .toEqual({ idType: "residence_permit", idNumber: "R123" });
    expect(resolveClientIdentity({ identityDocumentType: "passport", cin: "AB123456" }))
      .toEqual({ idType: "passport", idNumber: "" });
  });

  it("carries the saved address and Arabic names into reservation snapshots", () => {
    const result = buildSnapshot({
      reference: "TEST", startDate: "2026-12-01", endDate: "2026-12-02",
      vehicle: { brand: "Test", model: "Test", plate: "1-A-1" },
      client: { firstNameAr: "أمين", lastNameAr: "العلوي", addressAr: "شارع النخيل", cityAr: "الرباط", postalCode: "10000", locality: "Rabat", foreignAddress: false },
    });
    expect(result).toMatchObject({ firstNameAr: "أمين", lastNameAr: "العلوي", addressAr: "شارع النخيل", cityAr: "الرباط", postalCode: "10000", locality: "Rabat", foreignAddress: "no" });
  });
});

describe("OCR field extraction", () => {
  it("handles labeled French and Arabic names and normalizes Arabic numerals", () => {
    expect(extractClientDocumentFields("Nom : ALAMI\nPrénom : Amine\nالنسب : العلوي\nالاسم الشخصي : أمين\nCNIE : EE ١٢٣٤٥٦\nالرمز البريدي : ١٠٠٠٠", "PIECE_IDENTITE"))
      .toEqual({ lastName: "ALAMI", firstName: "Amine", lastNameAr: "العلوي", firstNameAr: "أمين", cin: "EE123456", postalCode: "10000" });
  });
  it("only uses labeled licence numbers and real dates", () => {
    expect(extractClientDocumentFields("CNIE : AA123456\nN° du permis : 12/123456\nDélivré le : 09/12/2024\nDate d’expiration : 31/02/2034", "PERMIS"))
      .toEqual({ licenseNumber: "12/123456", licenseIssueDate: "2024-12-09" });
    expect(extractClientDocumentFields("7654321\nDélivré le : 09/12/2024", "PIECE_IDENTITE")).toEqual({});
  });
});

it("reads a structured CNIE machine-readable zone without treating other numbers as a CIN", () => {
  const front = ("IDMAR" + "ABC1234561" + "0EE123456").padEnd(30, "<");
  const dates = ("9001011M3501012MAR").padEnd(30, "<");
  const names = "ALAMI<<AMINE".padEnd(30, "<");
  expect(extractClientDocumentFields([front, dates, names].join("\n"), "PIECE_IDENTITE"))
    .toEqual({ cin: "EE123456", firstName: "AMINE", lastName: "ALAMI" });
  expect(extractClientDocumentFields(names, "PIECE_IDENTITE")).toEqual({});
});

it("accepts the bilingual layout and surrounded licence number from a Moroccan licence", () => {
  const text = "Permis K° 12/123456 رقم الرخصة\nPrénom(s) الاسم الشخصي\nأمين\nAMINE\nNom; XX الاسم\nالعلمي\nALAMI";
  expect(extractClientDocumentFields(text, "PERMIS"))
    .toEqual({ licenseNumber: "12/123456", firstName: "AMINE", firstNameAr: "أمين", lastName: "ALAMI", lastNameAr: "العلمي" });
});

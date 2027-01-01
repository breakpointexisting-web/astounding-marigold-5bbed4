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
  it("accepts the printed CIN abbreviation and an identity number on the immediately following line", () => {
    expect(extractClientDocumentFields("CIN:ZZ123456", "PIECE_IDENTITE")).toEqual({ cin: "ZZ123456" });
    expect(extractClientDocumentFields("N° C.I.N. :\nZZ 123456", "PIECE_IDENTITE")).toEqual({ cin: "ZZ123456" });
    expect(extractClientDocumentFields("CIN :\fZZ 123456", "PIECE_IDENTITE")).toEqual({});
    expect(extractClientDocumentFields("CIN :\nZZ 123456", "PERMIS")).toEqual({});
  });

  it("reads explicitly labelled permit fields when the OCR separates the label and value", () => {
    const text = "N° du permis:\n99/900001\nDate de naissance :\n12/05/1984\nDélivré le:\n12/11/2018\nFin de validité:\n12/11/2035";
    expect(extractClientDocumentFields(text, "PERMIS")).toEqual({
      licenseNumber: "99/900001", licenseIssueDate: "2018-11-12", licenseExpiryDate: "2035-11-12",
    });
    expect(extractClientDocumentFields("N° du permis :\f99/900001\nDélivré le :\f12/11/2018", "PERMIS")).toEqual({});
  });

  it("handles labeled French and Arabic names and normalizes Arabic numerals", () => {
    expect(extractClientDocumentFields("Nom : ALAMI\nPrénom : Amine\nالنسب : العلوي\nالاسم الشخصي : أمين\nCNIE : EE ١٢٣٤٥٦\nالرمز البريدي : ١٠٠٠٠", "PIECE_IDENTITE"))
      .toEqual({ lastName: "ALAMI", firstName: "Amine", lastNameAr: "العلوي", firstNameAr: "أمين", cin: "EE123456", postalCode: "10000" });
  });
  it("only uses labeled licence numbers and real dates", () => {
    expect(extractClientDocumentFields("CNIE : AA123456\nN° du permis : 12/123456\nDélivré le : 09/12/2024\nDate d’expiration : 31/02/2034", "PERMIS"))
      .toEqual({ licenseNumber: "12/123456", licenseIssueDate: "2024-12-09" });
    expect(extractClientDocumentFields("7654321\nDélivré le : 09/12/2024", "PIECE_IDENTITE")).toEqual({});
  });

  it("prefills separately labeled French and Arabic addresses, including values on the next line", () => {
    const text = "ADRESSE DE TEST\nAdresse:12 rue des Fleurs\nالعنوان:\nشارع النخيل ١٢";
    expect(extractClientDocumentFields(text, "PERMIS")).toEqual({
      address: "12 rue des Fleurs", addressAr: "شارع النخيل 12",
    });
  });

  it("routes values under a bilingual address label by script", () => {
    const text = "Adresse / العنوان\n١٢ شارع النخيل\n12 rue des Fleurs\nDate de naissance : 10/10/2000";
    expect(extractClientDocumentFields(text, "PIECE_IDENTITE")).toEqual({
      address: "12 rue des Fleurs", addressAr: "12 شارع النخيل",
    });
  });

  it("does not fill an address from another field, language or page", () => {
    const text = "العنوان:\nمكان الولادة : الرباط\nAdresse :\fNOM : EXEMPLE\nAdresse : شارع النخيل";
    expect(extractClientDocumentFields(text, "PIECE_IDENTITE")).toEqual({ lastName: "EXEMPLE" });
    expect(extractClientDocumentFields("العنوان:شارع النخيل", "PIECE_IDENTITE")).toEqual({ addressAr: "شارع النخيل" });
  });

  it("reads older CIN names between the card heading and the birth label", () => {
    const text = "ROYAUME DU MAROC\nCARTE NATIONALE D’IDENTITE\nAMINE أمين\nTESTANI تستاني\nNé le 12.10.1982\nà FES\nXY123456";
    expect(extractClientDocumentFields(text, "PIECE_IDENTITE")).toEqual({
      firstName: "AMINE", lastName: "TESTANI", firstNameAr: "أمين", lastNameAr: "تستاني", cin: "XY123456",
    });
    expect(extractClientDocumentFields(text.replace("CARTE NATIONALE D’IDENTITE", "DOCUMENT INCONNU"), "PIECE_IDENTITE")).toEqual({});
  });

  it("reads the permit's two printed dates without using the birth or exchange date", () => {
    const text = "PERMIS DE CONDUIRE\nPermis N° 99/900001 رقم الرخصة\nDate et lieu de naissance\n01/02/1990\nLe 12 / 11 / 2018 0\fÉchange le 12/11/2025\nFin de validité / نهاية الصلاحية\n12/11/2035";
    expect(extractClientDocumentFields(text, "PERMIS")).toEqual({
      licenseNumber: "99/900001", licenseIssueDate: "2018-11-12", licenseExpiryDate: "2035-11-12",
    });
    expect(extractClientDocumentFields("Échange le 12/11/2025\nFin de validité\f12/11/2035", "PERMIS")).toEqual({});
    expect(extractClientDocumentFields("Permis N° 99/900001\nDélivré à Fès\nLe\n12/11/2018\fÉchange le 12/11/2025\nFin de validé |\n12/11/2035 |", "PERMIS"))
      .toEqual({ licenseNumber: "99/900001", licenseIssueDate: "2018-11-12", licenseExpiryDate: "2035-11-12" });
  });

  it("reads both address lines with minor OCR edge noise, without using civil registry values", () => {
    const text = "Fils de EXEMPLE\nالعنوان تجزئة النخيل عمارة 04 رقم 46 X\nL Adresse LOT LES FLEURS N° 46\nN° état civil 1234/7/1999";
    expect(extractClientDocumentFields(text, "PIECE_IDENTITE")).toEqual({
      address: "LOT LES FLEURS N° 46", addressAr: "تجزئة النخيل عمارة 04 رقم 46 X",
    });
  });

  it("uses the address town only when the two printed languages agree", () => {
    const text = "Adresse: LOT LES FLEURS RABAT\nالعنوان تجزئة النخيل الرباط";
    expect(extractClientDocumentFields(text, "PIECE_IDENTITE")).toMatchObject({ city: "Rabat", cityAr: "الرباط" });
    expect(extractClientDocumentFields(text.replace("RABAT", "FES"), "PIECE_IDENTITE")).not.toHaveProperty("city");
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

import sharp from "sharp";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, findReservation, findInspection } = vi.hoisted(() => ({
  findUnique: vi.fn(), findReservation: vi.fn(), findInspection: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: {
  invoice: { findUnique }, reservation: { findUnique: findReservation }, inspection: { findUnique: findInspection },
} }));
vi.mock("@/lib/agency", () => ({ getAgencySettings: async () => ({
  name: "وكالة الاختبار", city: "Casablanca", phone: "+212 600 000 000",
  ice: "00245789000047", ifNumber: "1234", patente: "5678",
}) }));

import { GET as getInvoice } from "@/app/api/invoices/[id]/pdf/route";
import { GET as getReceipt } from "@/app/api/invoices/[id]/receipt/route";

import { GET as getContract } from "@/app/api/reservations/[id]/contract/route";
import { GET as getDeposit } from "@/app/api/reservations/[id]/deposit-receipt/route";
import { GET as getInspection } from "@/app/api/reservations/[id]/inspection-pdf/route";

const id = "billing-qa";
const context = { params: Promise.resolve({ id }) };
const issueDate = new Date("2026-12-07T12:00:00Z");
const line = { designation: "كراء سيارة Dacia Logan", quantity: 2, unitPriceHT: 500, totalHT: 1000 };
const fixture = {
  number: "FACT-QA-AR", clientName: "أمينة بنعلي", issueDate, paidAt: issueDate,
  paymentStatus: "partial", paymentMethod: "cash", paidAmount: 500, depositAmount: 2000,
  subtotalHT: 1000, tvaRate: 0.2, tvaAmount: 200, totalTTC: 1200,
  lines: JSON.stringify([line]),
};

const request = (kind: string, query = "") =>
  new NextRequest(`http://localhost/api/invoices/${id}/${kind}${query}`);

describe("billing PDF delivery", () => {
  beforeEach(() => findUnique.mockReset().mockResolvedValue(fixture));

  it.each([
    ["pdf", getInvoice, "FACT-QA-AR.pdf"],
    ["receipt", getReceipt, "QUI-QA-AR.pdf"],
  ] as const)("serves the Arabic %s with embedded fonts and the established filename", async (kind, get, filename) => {
    const response = await get(request(kind, "?lang=ar"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(`inline; filename="${filename}"`);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain("NotoNaskhArabic");
    expect(pdf).toContain("/Lang (ar)");
  });

  it.each(["", "?lang=fr", "?lang=unknown"])("keeps the French invoice for %s", async (query) => {
    const response = await getInvoice(request("pdf", query), context);
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(pdf).toContain("Facture FACT-QA-AR");
    expect(pdf).not.toContain("NotoNaskhArabic");
  });

  it("does not issue a receipt for an unpaid invoice", async () => {
    findUnique.mockResolvedValue({ ...fixture, paidAmount: 0 });
    const response = await getReceipt(request("receipt", "?lang=ar"), context);
    expect(response.status).toBe(400);
  });

  it("paginates an Arabic invoice with many services and a long unbroken reference", async () => {
    const lines = Array.from({ length: 60 }, () => ({ ...line, designation: "AZ".repeat(160) }));
    findUnique.mockResolvedValue({ ...fixture, lines: JSON.stringify(lines) });
    const response = await getInvoice(request("pdf", "?lang=ar"), context);
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect((pdf.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(2);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  });
});

const rental = {
  reference: "RES-QA-AR", days: 2, startDate: issueDate, endDate: issueDate,
  subtotalHT: 1000, tvaAmount: 200, totalTTC: 1200, depositAmount: 2000, paymentMethod: "cash",
  client: { firstName: "أمينة", lastName: "بنعلي", type: "individual", phone: "0612345678" },
  vehicle: { brand: "Dacia", model: "Logan", plate: "12345-ب-7", year: 2024,
    fuelType: "diesel", transmission: "manuelle", category: { name: "Citadine" } },
};
const inspection = {
  reservation: rental, type: "checkout", inspectedAt: issueDate, mileage: 12345, fuelLevel: 6,
  checklist: JSON.stringify({ body: "issue", body_notes: "خدش صغير" }),
  damages: JSON.stringify([{ location: "الباب الأمامي", severity: "minor", description: "خدش قرب المقبض" }]),
};
const rentalRequest = (kind: string, query = "") =>
  new NextRequest(`http://localhost/api/reservations/${id}/${kind}${query}`);

describe("rental PDF delivery", () => {
  beforeEach(() => {
    findReservation.mockReset().mockResolvedValue(rental);
    findInspection.mockReset().mockResolvedValue(inspection);
  });

  it.each([
    ["contract", getContract, "?lang=ar", "contrat-RES-QA-AR.pdf"],
    ["deposit-receipt", getDeposit, "?lang=ar&action=take", "CAU-QA-AR-prise.pdf"],
    ["deposit-receipt", getDeposit, "?lang=ar&action=return", "CAU-QA-AR-restitution.pdf"],
    ["inspection-pdf", getInspection, "?lang=ar&inspectionId=inspection-qa", "etat-lieux-depart-RES-QA-AR.pdf"],
  ] as const)("serves %s in Arabic with the established filename", async (kind, get, query, filename) => {
    const response = await get(rentalRequest(kind, query), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe(`inline; filename="${filename}"`);
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(pdf).toContain("/Lang (ar)");
    expect(pdf).toContain("NotoNaskhArabic");
  });

  it("keeps both signature images in the Arabic signed contract", async () => {
    const signature = async (background: string) => {
      const png = await sharp({ create: { width: 30, height: 20, channels: 3, background } }).png().toBuffer();
      return `data:image/png;base64,${png.toString("base64")}`;
    };
    findReservation.mockResolvedValue({ ...rental,
      clientSignature: await signature("#292524"), ownerSignature: await signature("#0F2342"),
      signedAt: issueDate, ownerSignedAt: issueDate,
    });
    const response = await getContract(rentalRequest("contract", "?lang=ar"), context);
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(pdf.match(/\/Subtype \/Image\b[^>]*\/ColorSpace \/DeviceRGB/g)).toHaveLength(2);
  });

  it("keeps the default French contract used by the Tasrih bundle", async () => {
    const response = await getContract(rentalRequest("contract"), context);
    const pdf = Buffer.from(await response.arrayBuffer()).toString("latin1");
    expect(pdf).toContain("Contrat RES-QA-AR");
    expect(pdf).not.toContain("NotoNaskhArabic");
  });

  it("rejects a receipt when there is no deposit", async () => {
    findReservation.mockResolvedValue({ ...rental, depositAmount: 0 });
    expect((await getDeposit(rentalRequest("deposit-receipt", "?lang=ar"), context)).status).toBe(400);
  });
});

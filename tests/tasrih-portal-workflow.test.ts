import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";

const m = vi.hoisted(() => ({
  requireUser: vi.fn(), declaration: vi.fn(), reservation: vi.fn(), infraction: vi.fn(), declarations: vi.fn(), audit: vi.fn(),
  documentFind: vi.fn(), documentCreate: vi.fn(), documentList: vi.fn(), validateScope: vi.fn(), findDocument: vi.fn(), download: vi.fn(), upload: vi.fn(), remove: vi.fn(), contract: vi.fn(), log: vi.fn(),
}));
vi.mock("@/lib/api-auth", () => ({ requireUser: m.requireUser }));
vi.mock("@/lib/db", () => ({ db: { tasrihPreDeclaration: { findUnique: m.declaration, findMany: m.declarations }, reservation: { findUnique: m.reservation }, infraction: { findUnique: m.infraction }, auditLog: { findMany: m.audit }, tasrihDocument: { findFirst: m.documentFind, create: m.documentCreate, findMany: m.documentList } } }));
vi.mock("@/lib/audit", () => ({ logAction: m.log }));
vi.mock("@/lib/tasrih/upload-token", () => ({ signUploadToken: vi.fn() }));
vi.mock("@/lib/tasrih/settings", () => ({ getTasrihSettings: async () => ({ maxBundleMb: 2 }) }));
vi.mock("@/lib/tasrih/storage", () => ({ tasrihStorageConfigured: () => true, createUploadSignedUrl: vi.fn(), downloadObject: m.download, uploadObject: m.upload, deleteObject: m.remove }));
vi.mock("@/lib/tasrih/documents-server", () => ({ findLatestActiveDocByKind: m.findDocument, validateDocumentScope: m.validateScope, TASRIH_DOCUMENT_SELECT: {}, dossierOfScope: () => "test", toSafeDocument: (d: unknown) => d }));
vi.mock("@/lib/tasrih/bundle", async importOriginal => ({ ...await importOriginal<typeof import("@/lib/tasrih/bundle")>(), generateContractPdf: m.contract }));
import { POST } from "@/app/api/tasrih/pre-declarations/[id]/bundle/route";
import { GET as prefill } from "@/app/api/tasrih/prefill/route";
import { GET as infraction } from "@/app/api/infractions/[id]/route";
import { GET as listDocuments } from "@/app/api/tasrih/documents/route";
import { POST as noticeBundle } from "@/app/api/infractions/[id]/bundle/route";

const params = { params: Promise.resolve({ id: "dossier" }) };
const request = (contents?: object, portalPreparation = false) => POST(new NextRequest("http://localhost/api/tasrih/pre-declarations/dossier/bundle", { method: "POST", body: JSON.stringify({ contents, cover: false, portalPreparation }) }), params);
const client = { id: "client", type: "individual", firstName: "Test", lastName: "Conducteur", cin: "X123", licenseNumber: "P123", licenseCountry: "Maroc", email: "", phone: "", address: "", city: "" };
const vehicle = { brand: "Marque", model: "Modèle", plate: "123-A-6" };

async function onePage(width: number) {
  const pdf = await PDFDocument.create();
  pdf.addPage([width, 200]);
  return pdf.save();
}

describe("Préparation Tasrih : confidentialité et pièces du portail", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    m.requireUser.mockResolvedValue({ ok: true, user: { id: "user", role: "admin" } });
    m.declaration.mockResolvedValue({ id: "dossier", clientId: "client", reservationId: "reservation", periodStart: new Date(), periodEnd: new Date(), reservation: { clientSignature: "signature-sensitive" }, client, vehicle });
    m.contract.mockResolvedValue(await onePage(100));
    const documents: Record<string, unknown> = { PIECE_IDENTITE: { storagePath: "id", mimeType: "application/pdf" }, PERMIS: { storagePath: "permit", mimeType: "application/pdf" } };
    m.findDocument.mockImplementation((kind: string) => Promise.resolve(documents[kind]));
    const identity = await onePage(200), license = await onePage(300);
    m.download.mockImplementation((path: string) => Promise.resolve(path === "id" ? identity : license));
    m.documentFind.mockResolvedValue(null);
    m.documentCreate.mockResolvedValue({ id: "pdf", version: 1 });
    m.declarations.mockResolvedValue([]);
    m.audit.mockResolvedValue([]);
    m.documentList.mockResolvedValue([]);
    m.validateScope.mockResolvedValue({ ok: true, infraction: { id: "dossier", driverClientId: "client", reservationId: "reservation" } });
  });
  it("assemble contrat, identité et permis dans l'ordre, sans page ajoutée", async () => {
    const response = await request({ contract: true, identity: true, license: true });
    expect(response.status).toBe(201);
    const pdf = await PDFDocument.load(m.upload.mock.calls[0][1]);
    expect(pdf.getPages().map(page => page.getWidth())).toEqual([100, 200, 300]);
  });
  it("assemble le contrat importé avant la création du dossier, sans signature numérique", async () => {
    const declaration = await m.declaration();
    m.declaration.mockResolvedValue({ ...declaration, reservation: { clientSignature: null } });
    const files: Record<string, Uint8Array> = { contrat: await onePage(110), identite: await onePage(220), permis: await onePage(330) };
    const paths: Record<string, string> = { JUSTIFICATIF_AFFECTATION: "contrat", PIECE_IDENTITE: "identite", PERMIS: "permis" };
    m.findDocument.mockImplementation(async (kind: string) => ({ storagePath: paths[kind], mimeType: "application/pdf" }));
    m.download.mockImplementation(async (path: string) => files[path]);
    const response = await request({ contract: true, identity: true, license: true }, true);
    expect(m.findDocument).toHaveBeenCalledWith("JUSTIFICATIF_AFFECTATION", { preDeclarationId: "dossier", reservationId: "reservation" });
    expect(response.status).toBe(201);
    expect(m.contract).not.toHaveBeenCalled();
    const pdf = await PDFDocument.load(m.upload.mock.calls[0][1]);
    expect(pdf.getPages().map(page => page.getWidth())).toEqual([110, 220, 330]);
  });
  it("limite la liste des contrats importés à la réservation et à sa déclaration", async () => {
    m.validateScope.mockResolvedValue({ ok: true, preDeclaration: { id: "dossier", reservationId: "reservation", clientId: "client" } });
    const response = await listDocuments(new NextRequest("http://localhost/api/tasrih/documents?preDeclarationId=dossier&portalPreparation=1"));
    expect(response.status).toBe(200);
    expect(m.documentList.mock.calls[0][0].where.AND).toEqual([{ OR: [
      { kind: { not: "JUSTIFICATIF_AFFECTATION" } }, { preDeclarationId: "dossier" }, { reservationId: "reservation" },
    ] }]);
  });
  it("assemble aussi les trois pièces d’un avis sans page ajoutée", async () => {
    m.infraction.mockResolvedValue({ id: "dossier", driverClientId: "client", reservationId: null, driverClient: client, vehicle });
    const contract = await onePage(100), identity = await onePage(200), license = await onePage(300);
    m.findDocument.mockImplementation((kind: string) => Promise.resolve({ storagePath: kind, mimeType: "application/pdf" }));
    m.download.mockImplementation((path: string) => Promise.resolve(path === "JUSTIFICATIF_AFFECTATION" ? contract : path === "PIECE_IDENTITE" ? identity : license));
    const response = await noticeBundle(new NextRequest("http://localhost/api/infractions/dossier/bundle", { method: "POST", body: JSON.stringify({ cover: false, portalPreparation: true }) }), params);
    expect(m.findDocument).toHaveBeenCalledWith("JUSTIFICATIF_AFFECTATION", { infractionId: "dossier", reservationId: null });
    expect(response.status).toBe(201);
    const pdf = await PDFDocument.load(m.upload.mock.calls[0][1]);
    expect(pdf.getPages().map(page => page.getWidth())).toEqual([100, 200, 300]);
  });
  it("limite les contrats proposés au dossier et à sa réservation sans restreindre les pièces du client", async () => {
    const response = await listDocuments(new NextRequest("http://localhost/api/tasrih/documents?infractionId=dossier&clientId=client&portalPreparation=1"));
    expect(response.status).toBe(200);
    const where = m.documentList.mock.calls[0][0].where;
    expect(where.AND).toEqual([{ OR: [
      { kind: { not: "JUSTIFICATIF_AFFECTATION" } },
      { infractionId: "dossier" }, { reservationId: "reservation" },
    ] }]);
    expect(where.OR).toContainEqual({ clientId: "client" });
    await listDocuments(new NextRequest("http://localhost/api/tasrih/documents?infractionId=dossier&clientId=client"));
    expect(m.documentList.mock.calls[1][0].where).not.toHaveProperty("AND");
  });
  it("refuse une pièce manquante ou illisible sans enregistrer de PDF incomplet", async () => {
    m.findDocument.mockImplementation((kind: string) => Promise.resolve(kind === "PERMIS" ? null : { storagePath: "id", mimeType: "application/pdf" }));
    expect((await request({ contract: true, identity: true, license: true })).status).toBe(400);
    m.findDocument.mockResolvedValue({ storagePath: "id", mimeType: "application/pdf" });
    m.download.mockResolvedValue(null);
    expect((await request({ contract: true, identity: true, license: true })).status).toBe(503);
    m.download.mockRejectedValue(new Error("storage private details"));
    const failure = await request({ contract: true, identity: true, license: true });
    expect(failure.status).toBe(503);
    expect(JSON.stringify(await failure.json())).not.toContain("private details");
    expect(m.upload).not.toHaveBeenCalled();
  });
  it("conserve le contrat historique de l'API et refuse le contrat non signé", async () => {
    expect((await request()).status).toBe(201);
    m.declaration.mockResolvedValueOnce({ reservation: { clientSignature: null } });
    expect((await request({ contract: true, identity: true, license: true })).status).toBe(400);
  });
  it("refuse la génération pour un rôle sans droit documentaire", async () => {
    m.requireUser.mockResolvedValueOnce({ ok: true, user: { id: "u", role: "comptable" } });
    expect((await request({ contract: true, identity: true, license: true })).status).toBe(403);
    expect(m.declaration).not.toHaveBeenCalled();
  });
  it("ne donne pas accès aux documents sensibles au comptable", async () => {
    m.requireUser.mockResolvedValueOnce({ ok: true, user: { id: "u", role: "comptable" } });
    const response = await listDocuments(new NextRequest("http://localhost/api/tasrih/documents?infractionId=dossier&portalPreparation=1"));
    expect(response.status).toBe(403);
    expect(m.documentList).not.toHaveBeenCalled();
  });
  it("préremplit le permis sans exposer la signature de la réservation", async () => {
    m.reservation.mockResolvedValue({ id: "reservation", reference: "RES-1", startDate: new Date(), endDate: new Date(), clientSignature: "signature-sensitive", client, vehicle });
    const response = await prefill(new NextRequest("http://localhost/api/tasrih/prefill?reservationId=reservation"));
    const body = await response.json();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body.reservation.client.licenseNumber).toBe("P123");
    expect(body.hasSignedContract).toBe(true);
    expect(JSON.stringify(body)).not.toContain("signature-sensitive");
  });
  it("indique le contrat lié à l'infraction sans exposer sa signature", async () => {
    m.infraction.mockResolvedValue({ id: "dossier", reservation: { id: "reservation", clientSignature: "signature-sensitive" } });
    const response = await infraction(new NextRequest("http://localhost/api/infractions/dossier"), params);
    const body = await response.json();
    expect(body.infraction.hasSignedContract).toBe(true);
    expect(JSON.stringify(body)).not.toContain("signature-sensitive");
  });
});

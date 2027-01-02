import { expect, it, vi, afterEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { mergeVisionPages, parseVisionResponse } from "../src/lib/tasrih/client-document-vision";
import { POST } from "../src/app/api/clients/document-vision/route";
import { requireUser } from "@/lib/api-auth";
import { prepareVisionPhoto, readClientDocumentWithVision } from "../src/lib/tasrih/client-document-vision-browser";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

vi.mock("@/lib/api-auth", () => ({ requireUser: vi.fn() }));
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({ getDocument: vi.fn(), GlobalWorkerOptions: {} }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetAllMocks(); });

const idPage = (fields: object) => parseVisionResponse("PIECE_IDENTITE", JSON.stringify({ documentKind: "PIECE_IDENTITE", ...fields }));
const licensePage = (fields: object) => parseVisionResponse("PERMIS", JSON.stringify({ documentKind: "PERMIS", ...fields }));

// Synthetic TD1 test vector, including the optional Moroccan identity number.
const mrz = [
  "I<MAR1234567897ZZ123456<<<<<<<",
  "9001011M3505012MAR<<<<<<<<<<<9",
  "EXEMPLE<<CAMILLE<<<<<<<<<<<<<<",
].join("\n");

it("combines both CNIE faces and checks the printed identity against the text MRZ", () => {
  const result = mergeVisionPages([
    idPage({ firstName: "Camille", lastName: "Exemple", cin: "ZZ 123456", birthDate: "1990-01-01", identityExpiryDate: "2035-05-01", phone: "invented" }),
    idPage({ address: "10 rue de la Gare", addressAr: "١٠ شارع المحطة", mrz }),
  ]);
  expect(result).toMatchObject({ fields: {
    firstName: "Camille", lastName: "Exemple", cin: "ZZ123456", address: "10 rue de la Gare", addressAr: "١٠ شارع المحطة",
  }, conflicts: [], mrz: "compared" });
});

it("leaves disagreements blank and does not use an MRZ with a bad check digit as a reference", () => {
  const printed = { firstName: "Incorrect", cin: "AA999999", birthDate: "1991-01-01" };
  expect(mergeVisionPages([idPage(printed), idPage({ mrz })])).toMatchObject({
    fields: {}, conflicts: ["firstName", "cin", "birthDate"], mrz: "unverified",
  });
  expect(mergeVisionPages([idPage(printed), idPage({ mrz: mrz.replace("1234567897", "1234567898") })])).toMatchObject({
    fields: { firstName: "Incorrect", cin: "AA999999" }, conflicts: [], mrz: "unverified",
  });
});

it("allows only fields for the chosen document, rejects bad dates and does not pick a side when they disagree", () => {
  expect(mergeVisionPages([
    licensePage({ licenseNumber: "18/204001", licenseIssueDate: "2024-06-12", licenseExpiryDate: "2034-02-31", cin: "AA123456" }),
    licensePage({ licenseNumber: "18/204002", licenseExpiryDate: "2034-02-28", firstNameAr: null, lastNameAr: "Example" }),
  ])).toMatchObject({
    fields: { licenseIssueDate: "2024-06-12", licenseExpiryDate: "2034-02-28" }, conflicts: ["licenseNumber"], mrz: "absent",
  });
});

it("retains both addresses on the old CIN, ignores verso names and warns only after the printed expiry day", () => {
  const front = idPage({ model: "cin_ancienne", side: "front", cin: "ZZ123456", firstName: "Camille", city: "Birthplace", identityExpiryDate: "2024-03-09" });
  const back = idPage({ model: "cin_ancienne", side: "back", cin: "ZZ123456", firstName: "Parent", address: "10 rue fictive", addressAr: "شارع افتراضي", city: "Rabat", mrz });
  expect(back.mrz).toBeUndefined();
  expect(mergeVisionPages([back, front], "2024-03-09")).toEqual({
    fields: { cin: "ZZ123456", firstName: "Camille", address: "10 rue fictive", addressAr: "شارع افتراضي", city: "Rabat" },
    conflicts: [], needsReview: false, mismatched: false, expired: false, mrz: "absent",
  });
  expect(mergeVisionPages([front, back], "2024-03-10").expired).toBe(true);
  expect(mergeVisionPages([front, { ...back, fields: { ...back.fields, cin: "ZZ987654" } }], "2024-03-10"))
    .toMatchObject({ fields: {}, conflicts: ["cin"], expired: false, mismatched: true, needsReview: true });
});

it("checks the new CIN with its MRZ, and requires review when the reverse is missing", () => {
  const front = idPage({ model: "cin_nouvelle", side: "front", firstName: "Camille", lastName: "Exemple", cin: "ZZ123456", birthDate: "1990-01-01", identityExpiryDate: "2035-05-01" });
  expect(mergeVisionPages([front])).toMatchObject({ needsReview: true, mrz: "absent" });
  expect(mergeVisionPages([front, idPage({ model: "cin_nouvelle", side: "back", mrz })]))
    .toMatchObject({ needsReview: false, mrz: "compared" });
});

it("keeps certain fields from unknown models and rejects unrelated documents and mixed models", () => {
  const unknown = licensePage({ model: "other", side: "unknown", licenseNumber: "99/1001" });
  expect(mergeVisionPages([unknown])).toMatchObject({ fields: { licenseNumber: "99/1001" }, needsReview: true });
  expect(licensePage({ documentKind: "PIECE_IDENTITE", licenseNumber: "99/1001" }))
    .toMatchObject({ fields: {}, wrongDocument: true });
  expect(mergeVisionPages([
    licensePage({ model: "permis_rose", side: "front", licenseNumber: "99/1001" }),
    licensePage({ model: "permis_electronique", side: "back", licenseExpiryDate: "2020-01-01" }),
  ])).toMatchObject({ fields: {}, expired: false, mismatched: true, needsReview: true });
  expect(mergeVisionPages([licensePage({ model: "permis_electronique", side: "back", licenseExpiryDate: "2020-01-01" })], "2020-01-02").expired).toBe(true);
});

const request = (body = new Uint8Array([255, 216, 255, 224, ...Array<number>(10).fill(0)])) => new NextRequest(
  "https://preview.example.org/api/clients/document-vision?kind=PERMIS",
  { method: "POST", headers: { "Content-Type": "image/jpeg" }, body },
);

function configurePreview() {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "1".repeat(32));
  vi.stubEnv("CLOUDFLARE_AI_API_TOKEN", "fixture");
  vi.mocked(requireUser).mockResolvedValue({ ok: true, user: { id: "1", role: "admin", agency: "fixture", email: "x@example.org", name: "fixture" } });
}

it("never calls the provider in production, without a session, or for an oversized upload", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("VERCEL_ENV", "production");
  expect((await POST(request())).status).toBe(404);
  expect(requireUser).not.toHaveBeenCalled();
  configurePreview();
  vi.mocked(requireUser).mockResolvedValueOnce({ ok: false, response: NextResponse.json({}, { status: 401 }) });
  expect((await POST(request())).status).toBe(401);
  expect((await POST(request(new Uint8Array(2_000_001)))).status).toBe(413);
  expect(fetch).not.toHaveBeenCalled();
});

it("uses the direct Cloudflare vision endpoint, returns only extracted fields, and handles the free quota", async () => {
  configurePreview();
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ success: true, result: { choices: [{ finish_reason: "stop", message: { content: '{"documentKind":"PERMIS","model":"permis_electronique","side":"front","licenseNumber":"18/204001","email":"hidden@example.org"}' } }] } }))
    .mockResolvedValueOnce(Response.json({ errors: [{ code: 3036 }] }, { status: 429 }));
  vi.stubGlobal("fetch", fetch);
  const valid = await POST(request());
  expect(valid.status).toBe(200);
  expect(valid.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await valid.json()).toEqual({ fields: { licenseNumber: "18/204001" }, model: "permis_electronique", side: "front" });
  expect(fetch.mock.calls[0][0]).toMatch(/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/.+\/ai\/run\/@cf\/google\/gemma-4-26b-a4b-it$/);
  expect(JSON.parse(fetch.mock.calls[0][1].body).messages[0].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
  const stopped = await POST(request());
  expect(stopped.status).toBe(429);
  expect(await stopped.json()).toEqual({ code: "quota" });
  expect(fetch).toHaveBeenCalledTimes(2);
});

function canvasFixtures(sizes: number[] = [28]) {
  const encoded: [number, number, number][] = [];
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0, height: 0,
      getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn(), translate: vi.fn(), rotate: vi.fn() }),
      toBlob(callback: (blob: Blob) => void, type: string, quality: number) {
        encoded.push([this.width, this.height, quality]);
        callback(new Blob([new Uint8Array(sizes.shift() ?? 28)], { type }));
      },
    }),
  });
  return encoded;
}

it("corrects EXIF and chosen quarter turns, scales to 2000px and reduces JPEG size before upload", async () => {
  const encoded = canvasFixtures([2_000_001, 1_500_000]);
  const close = vi.fn();
  const bitmap = vi.fn().mockResolvedValue({ width: 4000, height: 3000, close });
  vi.stubGlobal("createImageBitmap", bitmap);
  const file = new File(["fixture"], "synthetic.jpg");
  const image = await prepareVisionPhoto({ file, turns: 1 });
  expect(bitmap).toHaveBeenCalledWith(file, { imageOrientation: "from-image" });
  expect(encoded).toEqual([[1500, 2000, 0.92], [1500, 2000, 0.86]]);
  expect(image).toMatchObject({ size: 1_500_000, type: "image/jpeg" });
  expect(close).toHaveBeenCalledOnce();
});

it("reads every page of an imported PDF through the same route, including after page four", async () => {
  canvasFixtures();
  const destroy = vi.fn();
  const getPage = vi.fn(async () => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: 100 * scale, height: 100 * scale }),
    render: () => ({ promise: Promise.resolve() }), cleanup: vi.fn(),
  }));
  vi.mocked(getDocument).mockReturnValue({ promise: Promise.resolve({ numPages: 5, getPage }), destroy } as unknown as ReturnType<typeof getDocument>);
  const fetch = vi.fn().mockImplementation(async () => Response.json({
    fields: fetch.mock.calls.length === 5 ? { licenseExpiryDate: "2034-02-28" } : {},
  }));
  vi.stubGlobal("fetch", fetch);
  const progress = vi.fn();
  const result = await readClientDocumentWithVision("PERMIS", [{ file: new File(["fixture"], "five-pages.pdf") }], true, progress);
  expect(result.fields).toEqual({ licenseExpiryDate: "2034-02-28" });
  expect(getPage.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(Array(5).fill("/api/clients/document-vision?kind=PERMIS"));
  expect(progress).toHaveBeenLastCalledWith(5, 5);
  expect(destroy).toHaveBeenCalledOnce();
});

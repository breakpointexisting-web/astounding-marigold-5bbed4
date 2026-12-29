import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientDocumentReaderTimeoutError, readClientDocument } from "../src/lib/tasrih/client-document-ocr";

const { createWorker, getDocument } = vi.hoisted(() => ({ createWorker: vi.fn(), getDocument: vi.fn() }));
vi.mock("tesseract.js", () => ({ default: { createWorker } }));
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({ getDocument, GlobalWorkerOptions: {} }));

const photo = new File(["fixture"], "photo.jpg", { type: "image/jpeg" });
const permit = { data: { text: "N° du permis : 99/900001" } };

describe("client document reader", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("location", { origin: "http://localhost" });
    createWorker.mockReset();
    getDocument.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("terminates a silent OCR job and can read the same file on retry", async () => {
    const hung = { recognize: vi.fn(() => new Promise(() => {})), terminate: vi.fn() };
    const fresh = { recognize: vi.fn().mockResolvedValue(permit), terminate: vi.fn() };
    createWorker.mockResolvedValueOnce(hung).mockResolvedValueOnce(fresh);
    const failure = expect(readClientDocument(photo, "PERMIS", false, true)).rejects.toBeInstanceOf(ClientDocumentReaderTimeoutError);
    await vi.advanceTimersByTimeAsync(30_000);
    await failure;
    expect(hung.recognize).toHaveBeenCalledWith(photo);
    expect(hung.terminate).toHaveBeenCalledOnce();
    await expect(readClientDocument(photo, "PERMIS", false, true)).resolves.toEqual({ licenseNumber: "99/900001" });
    expect(fresh.recognize).toHaveBeenCalledWith(photo);
  });

  it("disposes of a worker whose initialization finishes after the deadline", async () => {
    const late = { recognize: vi.fn(), terminate: vi.fn() };
    let finishStartup!: (worker: typeof late) => void;
    createWorker.mockReturnValue(new Promise(resolve => { finishStartup = resolve; }));
    const failure = expect(readClientDocument(photo, "PIECE_IDENTITE", false, true)).rejects.toBeInstanceOf(ClientDocumentReaderTimeoutError);
    await vi.advanceTimersByTimeAsync(30_000);
    await failure;
    finishStartup(late);
    await vi.advanceTimersByTimeAsync(0);
    expect(late.recognize).not.toHaveBeenCalled();
    expect(late.terminate).toHaveBeenCalledOnce();
  });

  it("stops PDF loading and the OCR worker when a mobile PDF takes too long", async () => {
    const worker = { recognize: vi.fn(), terminate: vi.fn() };
    const pdf = { promise: new Promise(() => {}), destroy: vi.fn().mockResolvedValue(undefined) };
    createWorker.mockResolvedValue(worker);
    getDocument.mockReturnValue(pdf);
    const file = new File(["fixture"], "permis.pdf", { type: "application/pdf" });
    const failure = expect(readClientDocument(file, "PERMIS", true, true)).rejects.toBeInstanceOf(ClientDocumentReaderTimeoutError);
    await vi.advanceTimersByTimeAsync(60_000);
    await failure;
    expect(getDocument).toHaveBeenCalledOnce();
    expect(pdf.destroy).toHaveBeenCalledOnce();
    expect(worker.recognize).not.toHaveBeenCalled();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it("gives OCR a bounded proportional image for a large mobile capture", async () => {
    const bitmap = { width: 4032, height: 3024, close: vi.fn() };
    const context = { fillRect: vi.fn(), drawImage: vi.fn() };
    const canvas = { width: 0, height: 0, getContext: () => context };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
    vi.stubGlobal("document", { createElement: vi.fn().mockReturnValue(canvas) });
    const recognize = vi.fn((image: typeof canvas) => {
      expect([image.width, image.height]).toEqual([2200, 1650]);
      return Promise.resolve(permit);
    });
    createWorker.mockResolvedValue({ recognize, terminate: vi.fn() });
    await expect(readClientDocument(photo, "PERMIS", false, true)).resolves.toEqual({ licenseNumber: "99/900001" });
    expect(recognize).toHaveBeenCalledWith(canvas);
    expect(bitmap.close).toHaveBeenCalledOnce();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });
});

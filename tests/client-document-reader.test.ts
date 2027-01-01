import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClientDocumentNoTextError, ClientDocumentReaderTimeoutError, readClientDocument } from "../src/lib/tasrih/client-document-ocr";

const { createWorker, getDocument } = vi.hoisted(() => ({ createWorker: vi.fn(), getDocument: vi.fn() }));
vi.mock("tesseract.js", () => ({ default: { createWorker, PSM: { AUTO: "3" } } }));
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

  it("distinguishes an empty OCR result from text without any known field", async () => {
    const recognize = vi.fn().mockResolvedValueOnce({ data: { text: " \n" } })
      .mockResolvedValueOnce({ data: { text: "DOCUMENT EXEMPLE" } });
    createWorker.mockResolvedValue({ recognize, terminate: vi.fn() });
    await expect(readClientDocument(photo, "PIECE_IDENTITE", false)).rejects.toBeInstanceOf(ClientDocumentNoTextError);
    await expect(readClientDocument(photo, "PIECE_IDENTITE", false)).resolves.toEqual({});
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

  it("retains fields from a completed PDF page when the next page stalls", async () => {
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0 }) });
    const page = {
      getViewport: () => ({ width: 400, height: 300 }),
      render: () => ({ promise: Promise.resolve() }),
      cleanup: vi.fn(),
    };
    const getPage = vi.fn().mockResolvedValueOnce(page).mockImplementation(() => new Promise(() => {}));
    const destroy = vi.fn().mockResolvedValue(undefined);
    getDocument.mockReturnValue({ promise: Promise.resolve({ numPages: 2, getPage }), destroy });
    const worker = { recognize: vi.fn().mockResolvedValue(permit), terminate: vi.fn() };
    createWorker.mockResolvedValue(worker);

    const result = readClientDocument(new File(["fixture"], "permis.pdf"), "PERMIS", true, true);
    await vi.advanceTimersByTimeAsync(60_000);
    await expect(result).resolves.toEqual({ licenseNumber: "99/900001" });
    expect(getPage).toHaveBeenCalledWith(2);
    expect(destroy).toHaveBeenCalledOnce();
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

  it.each([
    { side: "back" as const, calls: 1, mode: "captured" },
    { side: undefined, calls: 2, mode: "imported" },
  ])("reads an upright landscape verso $mode on mobile", async ({ side, calls }) => {
    const context = {
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: vi.fn(),
    };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 320, height: 240, close: vi.fn() }));
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    let detectsLayout = false;
    const setParameters = vi.fn(({ tessedit_pageseg_mode }) => { detectsLayout = tessedit_pageseg_mode === "3"; });
    const recognize = vi.fn(() => ({
      data: { text: detectsLayout ? "Adresse : 2 rue des Fleurs\nالعنوان : شارع النخيل ٢" : "" },
    }));
    createWorker.mockResolvedValue({ setParameters, recognize, terminate: vi.fn() });

    await expect(readClientDocument(photo, "PIECE_IDENTITE", false, true, side)).resolves.toEqual({
      address: "2 rue des Fleurs", addressAr: "شارع النخيل 2",
    });
    expect(recognize).toHaveBeenCalledTimes(calls);
  });

  function stubPortraitCamera() {
    const bitmap = { width: 240, height: 320, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(bitmap));
    vi.stubGlobal("document", { createElement: () => {
      const canvas = { width: 0, height: 0, angle: 0, getContext: () => context };
      const context = {
        fillRect: vi.fn(),
        translate: vi.fn(),
        rotate: (angle: number) => { canvas.angle = angle; },
        drawImage: (source: { angle?: number }) => { if (source.angle !== undefined) canvas.angle = source.angle; },
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: vi.fn(),
      };
      return canvas;
    } });
  }

  it("runs the card layout on upright text inside a tall portrait frame", async () => {
    stubPortraitCamera();
    const recognize = vi.fn((canvas: { angle: number }) => ({ data: { text: canvas.angle === 0
      ? "Adresse : 2 rue des Fleurs\nالعنوان : شارع النخيل ٢" : "" } }));
    createWorker.mockResolvedValue({ recognize, setParameters: vi.fn(), terminate: vi.fn() });
    await expect(readClientDocument(photo, "PIECE_IDENTITE", false, true, "back")).resolves.toEqual({
      address: "2 rue des Fleurs", addressAr: "شارع النخيل 2",
    });
    expect(recognize).toHaveBeenCalledTimes(3);
  });

  it("keeps a field when an extra pass on a portrait photo reaches the deadline", async () => {
    stubPortraitCamera();
    const recognize = vi.fn().mockResolvedValueOnce({ data: { text: "Adresse : 2 rue des Fleurs" } })
      .mockImplementation(() => new Promise(() => {}));
    const worker = { recognize, setParameters: vi.fn(), terminate: vi.fn() };
    createWorker.mockResolvedValue(worker);
    const result = readClientDocument(photo, "PIECE_IDENTITE", false, true, "back");
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(result).resolves.toEqual({ address: "2 rue des Fleurs" });
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});

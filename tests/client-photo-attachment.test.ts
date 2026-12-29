import { afterEach, expect, it, vi } from "vitest";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { createClientPhotoAttachment } from "../src/lib/tasrih/client-photo-attachment";

afterEach(() => vi.unstubAllGlobals());

it("packages the front then the back into one compatible PDF", async () => {
  const front = new File(["front fixture"], "front.jpg", { type: "image/jpeg" });
  const back = new File(["back fixture"], "back.jpg", { type: "image/jpeg" });
  const frontBitmap = { width: 80, height: 50, close: vi.fn() };
  const backBitmap = { width: 60, height: 40, close: vi.fn() };
  vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValueOnce(frontBitmap).mockResolvedValueOnce(backBitmap));
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ fillRect: vi.fn(), drawImage: vi.fn() }),
      toBlob(callback: (blob: Blob) => void) {
        void sharp({ create: { width: this.width, height: this.height, channels: 3, background: "white" } })
          .jpeg().toBuffer().then(buffer => callback(new Blob([new Uint8Array(buffer)], { type: "image/jpeg" })));
      },
    }),
  });
  const file = await createClientPhotoAttachment(front, back);
  expect(file.type).toBe("application/pdf");
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  expect(pdf.getPages().map(page => page.getSize())).toEqual([
    { width: 80, height: 50 },
    { width: 60, height: 40 },
  ]);
  expect(frontBitmap.close).toHaveBeenCalledOnce();
  expect(backBitmap.close).toHaveBeenCalledOnce();
});

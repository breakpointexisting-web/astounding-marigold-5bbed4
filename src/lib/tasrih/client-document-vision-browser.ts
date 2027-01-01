import type { ClientScanKind } from "./client-document-ocr";
import { MAX_VISION_IMAGE_BYTES, mergeVisionPages, type VisionPage } from "./client-document-vision";

const longEdge = 2000;
type VisionInput = { file: File; turns?: number };

export class DocumentVisionError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function encode(canvas: HTMLCanvasElement) {
  for (const quality of [0.92, 0.86, 0.78]) {
    const jpeg = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!jpeg || jpeg.type !== "image/jpeg") throw new DocumentVisionError("invalid_image");
    if (jpeg.size <= MAX_VISION_IMAGE_BYTES) return jpeg;
  }
  throw new DocumentVisionError("image_too_large");
}

export async function prepareVisionPhoto({ file, turns = 0 }: VisionInput) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.width = turns % 2 ? height : width;
    canvas.height = turns % 2 ? width : height;
    const context = canvas.getContext("2d");
    if (!context) throw new DocumentVisionError("invalid_image");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(turns * Math.PI / 2);
    context.drawImage(bitmap, -width / 2, -height / 2, width, height);
    return await encode(canvas);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

async function readPage(kind: ClientScanKind, image: Blob) {
  const response = await fetch(`/api/clients/document-vision?kind=${kind}`, {
    method: "POST",
    body: image,
    headers: { "Content-Type": "image/jpeg" },
    cache: "no-store",
    signal: AbortSignal.timeout(42_000),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new DocumentVisionError(data?.code ?? (response.status === 401 ? "authentication" : "provider_error"));
  }
  return await response.json() as VisionPage;
}

export async function readClientDocumentWithVision(kind: ClientScanKind, inputs: VisionInput[], pdf: boolean, progress: (page: number, total: number) => void) {
  const pages: VisionPage[] = [];
  if (pdf) {
    const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
    const task = getDocument({ data: await inputs[0].file.arrayBuffer(), maxImageSize: 20_000_000 });
    try {
      const doc = await task.promise;
      for (let index = 1; index <= doc.numPages; index++) {
        progress(index, doc.numPages);
        const page = await doc.getPage(index);
        const canvas = document.createElement("canvas");
        try {
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: longEdge / Math.max(base.width, base.height) });
          canvas.width = Math.max(1, Math.ceil(viewport.width));
          canvas.height = Math.max(1, Math.ceil(viewport.height));
          await page.render({ canvas, viewport, background: "#fff" }).promise;
          pages.push(await readPage(kind, await encode(canvas)));
        } finally {
          canvas.width = canvas.height = 0;
          page.cleanup();
        }
      }
    } finally {
      await task.destroy();
    }
  } else {
    for (const [index, input] of inputs.entries()) {
      progress(index + 1, inputs.length);
      pages.push(await readPage(kind, await prepareVisionPhoto(input)));
    }
  }
  return mergeVisionPages(pages);
}

export type ClientPhotoSide = "front" | "back";
export type ClientPhotoPair = Partial<Record<ClientPhotoSide, File>>;

export async function createClientPhotoAttachment(front: File, back: File, rotations?: Partial<Record<ClientPhotoSide, number>>) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create({ updateMetadata: false });
  for (const [side, file] of [["front", front], ["back", back]] as const) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    try {
      const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const turns = rotations?.[side] ?? 0;
      canvas.width = turns % 2 ? height : width;
      canvas.height = turns % 2 ? width : height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Photo encoding unavailable");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (turns) {
        context.translate(canvas.width / 2, canvas.height / 2);
        context.rotate(turns * Math.PI / 2);
        context.drawImage(bitmap, -width / 2, -height / 2, width, height);
      } else {
        context.drawImage(bitmap, 0, 0, width, height);
      }
      const jpeg = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Photo encoding failed")), "image/jpeg", 0.9);
      });
      const image = await pdf.embedJpg(await jpeg.arrayBuffer());
      const page = pdf.addPage([image.width, image.height]);
      page.drawImage(image, { x: 0, y: 0 });
    } finally {
      bitmap.close();
      canvas.width = canvas.height = 0;
    }
  }
  const bytes = new Uint8Array(await pdf.save());
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error("Combined photos too large");
  return new File([bytes], "recto-verso.pdf", { type: "application/pdf" });
}

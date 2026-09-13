import sharp from "sharp";

/**
 * Normalise une image de signature (data URL, base64 ou Buffer) pour qu'elle
 * puisse être intégrée de façon toujours lisible sur un PDF à fond blanc,
 * quel que soit le thème du site (clair ou sombre) au moment de la signature.
 *
 * Règles appliquées :
 *  - Image à fond transparent : on l'aplatit sur un fond blanc. Si l'encre est
 *    claire (ex. signature blanche tracée sur un pad noir), on inverse l'encre
 *    pour la rendre foncée.
 *  - Image opaque et globalement sombre (ex. pad noir + encre blanche) : on
 *    inverse toute l'image.
 *
 * Retourne un Buffer PNG opaque : encre foncée sur fond blanc.
 */
export async function normalizeSignatureImage(input: string | Buffer): Promise<Buffer> {
  const buf: Buffer =
    typeof input === "string"
      ? Buffer.from(input.includes(",") ? input.split(",")[1] : input, "base64")
      : input;

  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height } = info;
  const px = data as Buffer;

  const hasTransparency = (() => {
    for (let i = 3; i < px.length; i += 4) {
      if (px[i] < 250) return true;
    }
    return false;
  })();

  if (hasTransparency) {
    const alphaThreshold = 40;

    // Luminance moyenne de l'encre (pixels non transparents)
    let inkSum = 0;
    let inkCount = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] >= alphaThreshold) {
        inkSum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        inkCount++;
      }
    }
    const inkLuminance = inkCount ? inkSum / inkCount : 255;
    // Encre claire -> on l'assombrit pour qu'elle ressorte sur fond blanc
    const invertInk = inkLuminance > 150;

    for (let i = 0; i < px.length; i += 4) {
      const alpha = px[i + 3] / 255;
      if (px[i + 3] >= alphaThreshold && invertInk) {
        px[i] = 255 - px[i];
        px[i + 1] = 255 - px[i + 1];
        px[i + 2] = 255 - px[i + 2];
      }
      // Aplatir sur fond blanc
      px[i] = Math.round(px[i] * alpha + 255 * (1 - alpha));
      px[i + 1] = Math.round(px[i + 1] * alpha + 255 * (1 - alpha));
      px[i + 2] = Math.round(px[i + 2] * alpha + 255 * (1 - alpha));
      px[i + 3] = 255;
    }
  } else {
    // Image entièrement opaque : si elle est globalement sombre, on l'inverse.
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    }
    const mean = sum / (px.length / 4);
    if (mean < 128) {
      for (let i = 0; i < px.length; i += 4) {
        px[i] = 255 - px[i];
        px[i + 1] = 255 - px[i + 1];
        px[i + 2] = 255 - px[i + 2];
      }
    }
  }

  return sharp(px, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

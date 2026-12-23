import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const output = new URL("../public/ocr/", import.meta.url);
mkdirSync(output, { recursive: true });
const copy = (source, name) => copyFileSync(source, new URL(name, output));
copy(require.resolve("tesseract.js/dist/worker.min.js"), "worker.min.js");
copy(require.resolve("tesseract.js/dist/worker.min.js.LICENSE.txt"), "worker.min.js.LICENSE.txt");
copy(require.resolve("tesseract.js/LICENSE.md"), "tesseract-license.txt");
copy(require.resolve("pdfjs-dist/LICENSE"), "pdfjs-license.txt");
copy(require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs"), "pdf.worker.min.mjs");
const core = dirname(require.resolve("tesseract.js-core"));
copy(join(core, "LICENSE"), "tesseract-core-license.txt");
for (const variant of ["", "-simd", "-relaxedsimd"]) {
  const file = `tesseract-core${variant}-lstm.wasm.js`;
  copy(join(core, file), file);
}
for (const lang of ["fra", "ara"]) {
  const model = `${lang}.traineddata.gz`;
  copy(join(dirname(require.resolve(`@tesseract.js-data/${lang}`)), "4.0.0_best_int", model), model);
}

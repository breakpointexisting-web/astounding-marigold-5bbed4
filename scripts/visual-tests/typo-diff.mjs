// ============================================================================
// Diff pixel à pixel : node scripts/visual-tests/typo-diff.mjs <dossierAvant> <dossierApres> [seuilPixels]
// Compare les captures de même nom, produit un rapport JSON + une image de
// diff (pixels différents surlignés en rouge) par paire.
// ============================================================================
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, basename, dirname } from "node:path";

const [, , dirA, dirB, maxRaw = "0"] = process.argv;
if (!dirA || !dirB) {
  console.error("Usage : node scripts/visual-tests/typo-diff.mjs <avant> <après>");
  process.exit(1);
}
const outDir = join(dirname(dirB), "diff");
mkdirSync(outDir, { recursive: true });

const files = readdirSync(dirA).filter((f) => f.endsWith(".png"));
const results = [];
for (const f of files) {
  const b = join(dirB, f);
  let r;
  try {
    readFileSync(b);
  } catch {
    results.push({ file: f, missing: true });
    continue;
  }
  const imgA = PNG.sync.read(readFileSync(join(dirA, f)));
  const imgB = PNG.sync.read(readFileSync(b));
  if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
    results.push({ file: f, sizeMismatch: true, a: `${imgA.width}x${imgA.height}`, b: `${imgB.width}x${imgB.height}` });
    continue;
  }
  const diff = new PNG({ width: imgA.width, height: imgA.height });
  const n = pixelmatch(imgA.data, imgB.data, diff.data, imgA.width, imgA.height, { threshold: 0.06 });
  if (n > 0) writeFileSync(join(outDir, f.replace(/\.png$/, ".diff.png")), PNG.sync.write(diff));
  results.push({ file: f, pixelsDifferents: n, ratio: +(n / (imgA.width * imgA.height) * 100).toFixed(4) });
}
writeFileSync(join(outDir, "rapport-diff.json"), JSON.stringify(results, null, 2));
const changed = results.filter((r) => (r.pixelsDifferents ?? 0) > 0);
console.log(`${files.length} paires comparées · ${changed.length} avec différence`);
for (const r of changed) console.log(`  ✗ ${r.file} : ${r.pixelsDifferents} px (${r.ratio} %)`);
if (!changed.length) console.log("  ✓ zéro différence pixel à pixel");

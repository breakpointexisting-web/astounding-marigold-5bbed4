// Sonde : polices réellement chargées sur une page (font Faces + ressources).
// Usage : node scripts/visual-tests/probe-fonts.mjs [url] [lang]
import { chromium as pw } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:3000/login";
const lang = process.argv[3] ?? "fr";
const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  env: { ...process.env, LD_LIBRARY_PATH: "/tmp/nss-libs/lib" },
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  headless: true,
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript((lang) => { localStorage.setItem("theme", "light"); localStorage.setItem("app-lang", lang); }, lang);
const page = await ctx.newPage();
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
// Mode « inject » : simule la LanguageToggle de l'en-tête réel — un
// libellé « العربية » rendu en mode français — et mesure le téléchargement
// de police qu'il déclenche (unicode-range du subset arabe).
if (process.argv[4] === "inject") {
  const before = await page.evaluate(() => performance.getEntriesByType("resource").filter(r => /woff2/.test(r.name)).map(r => ({ n: r.name.split("/").pop().split("?")[0], t: r.transferSize })));
  await page.evaluate(() => {
    const s = document.createElement("span");
    s.textContent = "\u0627\u0644\u0639\u0631\u0628\u064A\u0629"; // العربية
    document.querySelector("header, body").appendChild(s);
  });
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => performance.getEntriesByType("resource").filter(r => /woff2/.test(r.name)).map(r => ({ n: r.name.split("/").pop().split("?")[0], t: r.transferSize })));
  const names = new Set(before.map(b => b.n));
  console.log(JSON.stringify({ avant: before, apres: after, declenche: after.filter(a => !names.has(a.n)) }, null, 2));
  await browser.close();
  process.exit(0);
}
const info = await page.evaluate(async () => {
  await document.fonts.ready;
  const faces = {};
  for (const f of document.fonts) faces[`${f.family} [${f.weight}] ${f.status}`] = 1;
  const res = performance.getEntriesByType("resource")
    .map((r) => ({ n: r.name.split("/").pop().split("?")[0], t: r.transferSize || 0, d: r.decodedBodySize || 0 }))
    .filter((r) => /woff|otf|ttf/i.test(r.n));
  return { faces: Object.keys(faces), ressources: res, nbFaces: document.fonts.size };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
// (mode étendu ci-dessous)

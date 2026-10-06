// ============================================================================
// LOT 1 TYPOGRAPHIE — captures, valeurs calculées et poids des polices.
//
//   node scripts/visual-tests/typo-lot1.mjs <phase> [options]
//
//   <phase>  : avant | après            (préfixe du dossier de sortie)
//   Options :
//     --pages=demo,login                (défaut : demo,login)
//     --tabs=dashboard,reservations     (onglets /demo à capturer)
//     --langs=fr,ar                     (défaut : fr)
//     --themes=light,dark               (défaut : light,dark)
//     --sizes=390,768,1280,1920         (largeurs ; hauteurs fixes)
//     --out=captures/typo-lot1          (dossier racine)
//     --probe-inputs                    (mesure la taille de police des champs
//                                        du formulaire réservation à 390 px)
//     --probe-font-fr                   (injecte « العربية » sur /login en
//                                        français et mesure le téléchargement)
//
// Chromium attendu à /tmp/chromium (extrait par @sparticuz/chromium) :
//   npm i --no-save @sparticuz/chromium && node -e "require('@sparticuz/chromium').default.executablePath()"
// Serveur : npx next dev -p 3000  (page /demo = données stubbées, hors base)
//
// Horloge gelée (page.clock) : l'aperçu /demo recalcule ses dates sur
// Date.now() — le gel garantit des captures AVANT/APRÈS comparables
// pixel à pixel (étiquettes « il y a X h » comprises).
// ============================================================================
import { chromium as pw } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";

const arg = (k, d) => {
  const m = process.argv.find((a) => a.startsWith(`--${k}=`));
  return m ? m.split("=").slice(1).join("=") : d;
};
const flag = (k) => process.argv.includes(`--${k}`);
const phase = process.argv[2] === "après" ? "apres" : process.argv[2] === "avant" ? "avant" : null;
if (!phase) {
  console.error("Usage : node scripts/visual-tests/typo-lot1.mjs <avant|après> [--…]");
  process.exit(1);
}

const BASE = "http://localhost:3000";
const OUT = `${arg("out", "captures/typo-lot1")}/${phase}`;
const PAGES = arg("pages", "demo,login").split(",");
const TABS = arg("tabs", "dashboard,reservations").split(",");
const LANGS = arg("langs", "fr").split(",");
const THEMES = arg("themes", "light,dark").split(",");
const SIZES = arg("sizes", "390,768,1280,1920").split(",").map(Number);
const HEIGHTS = { 390: 844, 768: 1024, 1280: 800, 1920: 1080 };
// Date gelée — identique pour les phases avant/après.
const FROZEN_TIME = "2026-10-05T10:00:00Z";

mkdirSync(OUT, { recursive: true });
const report = { phase, generatedAt: new Date().toISOString(), frozenTime: FROZEN_TIME, shots: [] };

const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  env: { ...process.env, LD_LIBRARY_PATH: "/tmp/nss-libs/lib" },
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--force-device-scale-factor=1"],
  headless: true,
});

async function preparePage({ theme, lang }) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(({ theme, lang }) => {
    localStorage.setItem("theme", theme);
    localStorage.setItem("app-lang", lang);
  }, { theme, lang });
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(FROZEN_TIME) });
  return { ctx, page };
}

async function settle(page, ms) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}

async function collectMetrics(page) {
  return page.evaluate(() => {
    const cs = (el) => (el ? getComputedStyle(el).letterSpacing : null);
    const fonts = performance
      .getEntriesByType("resource")
      .filter((r) => /\.woff2?($|\?)/.test(r.name))
      .map((r) => ({
        file: r.name.split("/").pop().split("?")[0],
        transfer: r.transferSize || 0,
        decoded: r.decodedBodySize || 0,
      }));
    const title = document.querySelector(".h-title");
    const ref = document.querySelector(".h-ref");
    const badge = document.querySelector(".h-badge");
    return {
      htmlLang: document.documentElement.lang,
      dir: document.documentElement.dir,
      themeClass: document.documentElement.className,
      bodyLetterSpacing: cs(document.body),
      titleLetterSpacing: cs(title),
      refLetterSpacing: cs(ref),
      badgeLetterSpacing: cs(badge),
      woff2: fonts,
    };
  });
}

// ---------------------------------------------------------------------------
// 1) Captures /demo — onglet par onglet
// ---------------------------------------------------------------------------
if (PAGES.includes("demo")) {
for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const tab of TABS) {
      const { ctx, page } = await preparePage({ theme, lang });
      const w = SIZES[0];
      await page.setViewportSize({ width: w, height: HEIGHTS[w] ?? 800 });
      await page.goto(`${BASE}/demo`, { waitUntil: "domcontentloaded" });
      await settle(page, 1200);
      const btn = page.locator("header button", { hasText: tabLabel(tab) }).first();
      if (await btn.count()) {
        await btn.click();
        await settle(page, tab === "dashboard" ? 3000 : 1500);
      }
      for (const w of SIZES) {
        await page.setViewportSize({ width: w, height: HEIGHTS[w] ?? 800 });
        await page.waitForTimeout(400);
        const file = `${OUT}/demo-${tab}-${w}-${theme}-${lang}.png`;
        await page.screenshot({ path: file });
        report.shots.push({ file, page: "demo", tab, w, theme, lang });
      }
      const metrics = await collectMetrics(page);
      report[`demo-${tab}-${theme}-${lang}`] = metrics;
      await ctx.close();
    }
  }
}
}

// ---------------------------------------------------------------------------
// 2) Captures /login (page hors base de données)
// ---------------------------------------------------------------------------
if (PAGES.includes("login")) {
  for (const lang of LANGS) {
    for (const theme of THEMES) {
      const { ctx, page } = await preparePage({ theme, lang });
      await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      await settle(page, 1500);
      for (const w of SIZES) {
        await page.setViewportSize({ width: w, height: HEIGHTS[w] ?? 800 });
        await page.waitForTimeout(400);
        const file = `${OUT}/login-${w}-${theme}-${lang}.png`;
        await page.screenshot({ path: file });
        report.shots.push({ file, page: "login", w, theme, lang });
      }
      const metrics = await collectMetrics(page);
      report[`login-${theme}-${lang}`] = metrics;
      await ctx.close();
    }
  }
}

// ---------------------------------------------------------------------------
// 3) Sondes — champs de saisie (390 px) et police arabe en français
// ---------------------------------------------------------------------------
if (flag("probe-inputs")) {
  const { ctx, page } = await preparePage({ theme: "light", lang: "fr" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/demo`, { waitUntil: "domcontentloaded" });
  await settle(page, 1200);
  const btn = page.locator("header button", { hasText: "Réservations" }).first();
  await btn.click();
  await settle(page, 1500);
  await page.locator("button", { hasText: "Nouvelle réservation" }).first().click();
  await settle(page, 1200);
  report.inputProbe = await page.evaluate(() => {
    const input = document.querySelector('[data-slot="input"]');
    return input ? { fontSize: getComputedStyle(input).fontSize, minH: getComputedStyle(input).minHeight } : null;
  });
  await ctx.close();
}

if (flag("probe-font-fr")) {
  const { ctx, page } = await preparePage({ theme: "light", lang: "fr" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await settle(page, 1500);
  const before = await collectMetrics(page);
  // Simule exactement ce que fait la LanguageToggle de l'en-tête réel :
  // un libellé « العربية » rendu en mode français.
  await page.evaluate(() => {
    const s = document.createElement("span");
    s.textContent = "العربية";
    s.style.fontFamily = "var(--font-sans)";
    document.body.appendChild(s);
  });
  await page.waitForTimeout(1500);
  const after = await collectMetrics(page);
  report.fontFrProbe = {
    beforeWoff2: before.woff2,
    afterWoff2: after.woff2,
    deltaBytes: after.woff2.reduce((s, f) => s + f.transfer, 0) - before.woff2.reduce((s, f) => s + f.transfer, 0),
  };
  await ctx.close();
}

await browser.close();
writeFileSync(`${OUT}/rapport.json`, JSON.stringify(report, null, 2));
console.log(`OK — ${report.shots.length} captures dans ${OUT}/ (+ rapport.json)`);

function tabLabel(tab) {
  return { dashboard: "Tableau de bord", vehicles: "Flotte", reservations: "Réservations", clients: "Clients", invoices: "Factures", maintenance: "Maintenance" }[tab] ?? tab;
}

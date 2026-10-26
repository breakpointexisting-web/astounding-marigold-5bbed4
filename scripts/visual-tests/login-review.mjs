// Outil de revue /login — captures + mesures d'audit (impeccable audit grid)
// Usage: node /tmp/login-review.mjs <prefixe-sortie> <dossier>
// Produit des PNG (375/414 portrait, 300/320 zoom simulé, desktop) + audit JSON.
import { chromium as pw } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const [prefix, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });

const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars"],
  headless: true,
});

const VIEWPORTS = [
  { id: "375", w: 375, h: 667, dpr: 2 },
  { id: "414", w: 414, h: 896, dpr: 2 },
  { id: "375-zoom", w: 300, h: 620, dpr: 2 },   // 375 px à zoom d'affichage élevé ≈ 300 CSS px
  { id: "414-zoom", w: 320, h: 700, dpr: 2 },   // 414 px à zoom d'affichage élevé ≈ 320 CSS px
  { id: "desktop-1536", w: 1536, h: 960, dpr: 1 },
];

const THEMES = ["light", "dark"];

// --- Sonde d'audit exécutée dans la page ------------------------------------
async function audit(page) {
  return page.evaluate(() => {
    const lum = (r, g, b) => {
      const f = (v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const parse = (c) => {
      const m = c.match(/[\d.]+/g);
      if (!m) return null;
      return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
    };
    const over = (base, top) => {
      const a = top.a + base.a * (1 - top.a);
      if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: (top.r * top.a + base.r * base.a * (1 - top.a)) / a,
        g: (top.g * top.a + base.g * base.a * (1 - top.a)) / a,
        b: (top.b * top.a + base.b * base.a * (1 - top.a)) / a,
        a,
      };
    };
    const bgOf = (el) => {
      let chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const s = getComputedStyle(cur);
        const bg = parse(s.backgroundColor);
        const bi = parse(s.backgroundImage === "none" ? "rgba(0,0,0,0)" : s.backgroundImage);
        if ((bg && bg.a > 0) || bi) {
          chain.push({ bg, bi: s.backgroundImage, cur });
          if (bg && bg.a >= 1) break;
        }
        cur = cur.parentElement;
      }
      return chain;
    };
    const contrast = (fgS, bgChain) => {
      let fg = parse(fgS);
      if (!fg) return null;
      // fond effectif = composition des couches d'arrière-plan sur blanc
      let acc = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = bgChain.length - 1; i >= 0; i--) {
        const layer = bgChain[i];
        if (layer.bi && layer.bi !== "none") return { ratio: null, note: "image/dégradé" };
        if (!layer.bg) continue;
        acc = over(acc, layer.bg);
      }
      // alpha du texte
      const eff = over(acc, fg);
      const l1 = lum(eff.r, eff.g, eff.b);
      const l2 = lum(acc.r, acc.g, acc.b);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      return { ratio: Math.round(ratio * 100) / 100, bg: acc };
    };

    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    while (walker.nextNode()) {
      const t = walker.currentNode;
      const txt = (t.textContent || "").trim();
      if (!txt) continue;
      const el = t.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      const s = getComputedStyle(el);
      if (s.visibility === "hidden" || s.display === "none") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const chain = bgOf(el);
      const last = chain[chain.length - 1];
      const overImg = chain.some((c) => c.bi && c.bi !== "none");
      const c = overImg ? { ratio: null, note: "sur image/dégradé" } : contrast(s.color, chain);
      texts.push({
        text: txt.slice(0, 42),
        sizePx: Math.round(parseFloat(s.fontSize) * 10) / 10,
        weight: s.fontWeight,
        color: s.color,
        ratio: c ? c.ratio : null,
        note: c ? c.note || "" : "?",
        onImage: overImg,
        cls: (el.className && String(el.className).split(" ")[0]) || el.tagName,
      });
    }

    const targets = [];
    document.querySelectorAll('button, a, input, [role="button"]').forEach((el) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden") return;
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      targets.push({
        id: el.id || el.getAttribute("aria-label") || (el.textContent || "").trim().slice(0, 24) || el.tagName,
        w: Math.round(r.width),
        h: Math.round(r.height),
        cls: String(el.className).split(" ")[0] || el.tagName,
      });
    });

    const doc = document.scrollingElement;
    const overflowX = doc.scrollWidth - doc.clientWidth;
    let worst = null;
    if (overflowX > 0) {
      document.querySelectorAll("*").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.right > doc.clientWidth + 1 && r.width > 0) {
          const cls = String(el.className).split(" ")[0] || el.tagName;
          if (!worst) worst = { cls, right: Math.round(r.right) };
        }
      });
    }
    return { overflowX, worst, texts, targets };
  });
}

const results = {};
for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    const context = await browser.newContext({
      viewport: { width: vp.w, height: vp.h },
      deviceScaleFactor: vp.dpr,
      colorScheme: theme,
      isMobile: vp.w < 800,
      hasTouch: vp.w < 800,
      locale: "fr-FR",
    });
    await context.addInitScript((t) => {
      try { localStorage.setItem("theme", t); } catch {}
    }, theme);
    const page = await context.newPage();
    await page.goto("http://localhost:3000/login", { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(700);
    const name = `${prefix}-${vp.id}-${theme}`;
    await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: vp.id.startsWith("desktop") });
    const a = await audit(page);
    results[name] = { viewport: vp, ...a };
    await context.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(outDir, `${prefix}-audit.json`), JSON.stringify(results, null, 2));
console.log("OK", Object.keys(results).length, "vues capturées");

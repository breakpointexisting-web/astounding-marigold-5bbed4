// Chronologie du dimensionnement : ouvre la fenêtre signatures et loggue
// la largeur du dialog, des tracks et du canvas à chaque étape.
import { chromium as pw } from "playwright-core";

const [w, h, dpr = "1"] = process.argv.slice(2);
const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-device-scale-factor=" + dpr],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Réservations" }).click();
await page.waitForTimeout(600);
await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
await page.waitForTimeout(600);

// Instrumenter AVANT d'ouvrir la fenêtre de signatures
await page.evaluate(() => {
  window.__log = [];
  const snap = (label) => {
    const dlgs = [...document.querySelectorAll("[data-slot='dialog-content']")];
    const dlg = [...dlgs].reverse().find((d) => d.querySelector("canvas")) || dlgs[dlgs.length - 1];
    if (!dlg) return;
    const cs = getComputedStyle(dlg);
    const canvas = dlg.querySelector("canvas");
    const footer = dlg.querySelector("[data-slot='dialog-footer']");
    window.__log.push({
      t: Math.round(performance.now()),
      label,
      dlgW: Math.round(dlg.getBoundingClientRect().width),
      maxWidth: cs.maxWidth,
      width: cs.width,
      canvasCssW: canvas ? Math.round(canvas.offsetWidth) : null,
      canvasAttrW: canvas ? canvas.width : null,
      footerW: footer ? Math.round(footer.getBoundingClientRect().width) : null,
      scrollW: Math.round(dlg.scrollWidth),
    });
  };
  window.__snap = snap;
  const obs = new ResizeObserver(() => snap("resize"));
  window.__obs = obs;
  const mo = new MutationObserver(() => {
    const dlgs = [...document.querySelectorAll("[data-slot='dialog-content']")];
    const dlg = [...dlgs].reverse().find((d) => d.querySelector("canvas"));
    if (dlg && !window.__watching) {
      window.__watching = true;
      obs.observe(dlg);
      obs.observe(dlg.querySelector("canvas"));
      snap("apparition canvas");
    }
  });
  mo.observe(document.body, { childList: true, subtree: true });
  window.__mo = mo;
});

await page.getByRole("button", { name: /Faire signer/ }).first().click();
await page.waitForTimeout(1500);

const log = await page.evaluate(() => window.__log);
console.log(JSON.stringify(log, null, 1));
await browser.close();

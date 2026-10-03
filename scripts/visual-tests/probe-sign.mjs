// Reproduction : ouvre la fenêtre « Signatures du contrat » sur /demo
// et mesure les débordements horizontaux + positions.
// Usage: node probe-sign.mjs <w> <h> <dpr> [png]
import { chromium as pw } from "playwright-core";

const [w, h, dpr = "1", png] = process.argv.slice(2);
const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-device-scale-factor=" + dpr],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle" });
await page.waitForTimeout(500);

// Onglet Réservations
await page.getByRole("button", { name: "Réservations" }).click();
await page.waitForTimeout(800);

// Première réservation (Card cliquable)
await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
await page.waitForTimeout(800);

// Bouton « Faire signer » dans le dialog détail
const signBtn = page.getByRole("button", { name: /Faire signer/ }).first();
await signBtn.click();
await page.waitForTimeout(1000);

const report = await page.evaluate(() => {
  const dlgs = [...document.querySelectorAll("[data-slot='dialog-content']")];
  // La fenêtre de signatures est celle qui contient les canvas
  const dlg = [...dlgs].reverse().find((d) => d.querySelector("canvas")) || dlgs[dlgs.length - 1];
  if (!dlg) return { error: "dialog non trouvé" };
  const r = dlg.getBoundingClientRect();
  const out = {
    viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
    page: { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth },
    dialog: {
      rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height },
      scrollW: dlg.scrollWidth, clientW: dlg.clientWidth,
      scrollH: dlg.scrollHeight, clientH: dlg.clientHeight,
      horizScroll: dlg.scrollWidth > dlg.clientWidth + 1,
      vertScroll: dlg.scrollHeight > dlg.clientHeight + 1,
      overflowX: getComputedStyle(dlg).overflowX,
      overflowY: getComputedStyle(dlg).overflowY,
      maxHeight: getComputedStyle(dlg).maxHeight,
      width: getComputedStyle(dlg).width,
    },
    canvases: [...dlg.querySelectorAll("canvas")].map((c) => ({
      cssW: c.offsetWidth, cssH: c.offsetHeight,
      attrW: c.width, attrH: c.height,
      right: c.getBoundingClientRect().right, dlgRight: r.right,
      depasse: c.getBoundingClientRect().right > r.right + 1,
    })),
    // éléments qui débordent du dialog (marge 1px)
    overflowers: [],
    // visibilité boutons footer
    footerBtns: [...dlg.querySelectorAll("footer button, [data-slot='dialog-footer'] button")].map((b) => {
      const br = b.getBoundingClientRect();
      const st = getComputedStyle(b);
      return { text: (b.textContent || "").trim().slice(0, 30), left: br.left, right: br.right, top: br.top, bottom: br.bottom, visible: br.width > 0 && br.height > 0 && st.visibility !== "hidden" && br.right <= innerWidth && br.left >= 0 && br.bottom <= innerHeight };
    }),
  };
  const walk = (el) => {
    for (const child of el.children) {
      const cr = child.getBoundingClientRect();
      if (cr.width > 0 && (cr.right > r.right + 1 || cr.left < r.left - 1)) {
        out.overflowers.push({
          tag: child.tagName.toLowerCase(),
          slot: child.getAttribute("data-slot") || "",
          cls: (child.getAttribute("class") || "").slice(0, 80),
          text: (child.textContent || "").trim().slice(0, 40),
          right: Math.round(cr.right), dlgRight: Math.round(r.right),
          left: Math.round(cr.left), dlgLeft: Math.round(r.left),
          w: Math.round(cr.width),
        });
      }
      walk(child);
    }
  };
  walk(dlg);
  return out;
});

console.log(JSON.stringify(report, null, 1));
if (png) await page.screenshot({ path: png });
await browser.close();

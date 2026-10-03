// Sondes multi-fenêtres : ouvre chaque fenêtre importante de /demo et mesure
// débordements horizontaux, visibilité en-tête/pied, scroll interne.
// Usage: node probe-dialogs.mjs <w> <h> <dpr> [scenario ...]
// Scénarios : sign | new-resa | resa-detail | inspection | invoice | new-vehicle | new-client | tasrih-alert
import { chromium as pw } from "playwright-core";

const [w, h, dpr = "1", ...scenarios] = process.argv.slice(2);
const ALL = ["sign", "new-resa", "resa-detail", "inspection", "invoice", "new-vehicle", "new-client"];
const list = scenarios.length ? scenarios : ALL;

const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-device-scale-factor=" + dpr],
  headless: true,
});

const open = {
  "resa-detail": async (page) => {
    await page.getByRole("button", { name: "Réservations" }).last().click();
    await page.waitForTimeout(600);
    await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
    await page.waitForTimeout(600);
    return "Détail réservation";
  },
  sign: async (page) => {
    await open["resa-detail"](page);
    await page.getByRole("button", { name: /Faire signer/ }).first().click();
    await page.waitForTimeout(900);
    return "Signatures du contrat";
  },
  "new-resa": async (page) => {
    await page.getByRole("button", { name: "Réservations" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Nouvelle réservation/ }).first().click();
    await page.waitForTimeout(700);
    return "Nouvelle réservation";
  },
  inspection: async (page) => {
    await open["resa-detail"](page);
    await page.getByRole("button", { name: /Faire l'état des lieux de départ/ }).first().click();
    await page.waitForTimeout(900);
    return "État des lieux (inspection)";
  },
  invoice: async (page) => {
    await page.getByRole("button", { name: "Factures" }).last().click();
    await page.waitForTimeout(600);
    await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
    await page.waitForTimeout(700);
    return "Détail facture";
  },
  "new-vehicle": async (page) => {
    await page.getByRole("button", { name: "Flotte" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Ajouter un véhicule/ }).first().click();
    await page.waitForTimeout(700);
    return "Nouveau véhicule";
  },
  "new-client": async (page) => {
    await page.getByRole("button", { name: "Clients" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Nouveau client|Ajouter un client/ }).first().click();
    await page.waitForTimeout(700);
    return "Nouveau client";
  },
};

const measure = () => {
  const dlgs = [...document.querySelectorAll("[data-slot='dialog-content'], [data-slot='alert-dialog-content']")];
  const dlg = dlgs[dlgs.length - 1];
  if (!dlg) return { error: "aucun dialog ouvert" };
  const r = dlg.getBoundingClientRect();
  const out = {
    dlgW: Math.round(r.width), dlgH: Math.round(r.height),
    left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
    computedMaxW: getComputedStyle(dlg).maxWidth,
    clientW: dlg.clientWidth, scrollW: dlg.scrollWidth,
    clientH: dlg.clientHeight, scrollH: dlg.scrollHeight,
    horizScroll: dlg.scrollWidth > dlg.clientWidth + 1,
    pageHorizScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    canvas: (() => {
      const c = dlg.querySelector("canvas");
      if (!c) return null;
      const cr = c.getBoundingClientRect();
      return { cssW: Math.round(cr.width), attrW: c.width, depasseDlg: cr.right > r.right + 1, depasseViewport: cr.right > innerWidth + 1 };
    })(),
    overflowCount: 0,
    overflowers: [],
    headerVisible: null, footerVisible: null, footerBottom: null,
    footerBtnsOutside: 0,
  };
  // En-tête : dialog-header ou premier titre
  const header = dlg.querySelector("[data-slot='dialog-header']");
  if (header) {
    const hr = header.getBoundingClientRect();
    out.headerVisible = hr.top >= 0 && hr.bottom <= innerHeight && hr.width > 0;
  }
  const footer = dlg.querySelector("[data-slot='dialog-footer']");
  if (footer) {
    const fr = footer.getBoundingClientRect();
    out.footerVisible = fr.top >= 0 && fr.bottom <= innerHeight && fr.width > 0;
    out.footerBottom = Math.round(fr.bottom);
    out.footerBtnsOutside = [...footer.querySelectorAll("button")].filter((b) => {
      const br = b.getBoundingClientRect();
      return br.width > 0 && (br.right > r.right + 1 || br.bottom > innerHeight + 1);
    }).length;
  }
  const walk = (el) => {
    for (const child of el.children) {
      const cr = child.getBoundingClientRect();
      if (cr.width > 0 && (cr.right > r.right + 1 || cr.left < r.left - 1)) {
        if (out.overflowers.length < 6) {
          out.overflowers.push({
            tag: child.tagName.toLowerCase(), slot: child.getAttribute("data-slot") || "",
            text: (child.textContent || "").trim().slice(0, 30),
            right: Math.round(cr.right), dlgRight: Math.round(r.right), w: Math.round(cr.width),
          });
        }
        out.overflowCount++;
      }
      walk(child);
    }
  };
  walk(dlg);
  // éléments clippés à droite (texte coupé) : scrollWidth > clientWidth sur enfants
  return out;
};

const results = {};
for (const sc of list) {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
  await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  try {
    const label = await open[sc](page);
    results[sc] = { label, ...(await page.evaluate(measure)) };
  } catch (e) {
    results[sc] = { error: String(e).slice(0, 200) };
  }
  await page.close();
}
console.log(JSON.stringify(results, null, 1));
await browser.close();

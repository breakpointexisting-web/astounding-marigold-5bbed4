// Captures d'écran des fenêtres importantes.
// Usage: node capture-dialogs.mjs <prefixe-sortie> <w> <h> <dpr> [scenario ...]
import { chromium as pw } from "playwright-core";
import fs from "node:fs";

const [prefix, w, h, dpr = "1", ...scenarios] = process.argv.slice(2);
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
  },
  sign: async (page) => {
    await open["resa-detail"](page);
    await page.getByRole("button", { name: /Faire signer/ }).first().click();
    await page.waitForTimeout(900);
  },
  "new-resa": async (page) => {
    await page.getByRole("button", { name: "Réservations" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Nouvelle réservation/ }).first().click();
    await page.waitForTimeout(700);
  },
  inspection: async (page) => {
    await open["resa-detail"](page);
    await page.getByRole("button", { name: /Faire l'état des lieux de départ/ }).first().click();
    await page.waitForTimeout(900);
  },
  invoice: async (page) => {
    await page.getByRole("button", { name: "Factures" }).last().click();
    await page.waitForTimeout(600);
    await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
    await page.waitForTimeout(700);
  },
  "new-vehicle": async (page) => {
    await page.getByRole("button", { name: "Flotte" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Ajouter un véhicule/ }).first().click();
    await page.waitForTimeout(700);
  },
  "new-client": async (page) => {
    await page.getByRole("button", { name: "Clients" }).last().click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: /Nouveau client|Ajouter un client/ }).first().click();
    await page.waitForTimeout(700);
  },
};

for (const sc of list) {
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
  await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  try {
    await open[sc](page);
    await page.waitForTimeout(400);
  } catch (e) {
    console.error("ERREUR", sc, String(e).slice(0, 120));
  }
  const file = `${prefix}-${sc}-${w}x${h}.png`;
  await page.screenshot({ path: file });
  console.log("OK", file);
  await page.close();
}
await browser.close();

// Détermine ce qui force la largeur de la piste de grille du dialog signatures.
import { chromium as pw } from "playwright-core";

const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-device-scale-factor=1.25"],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1536, height: 900 }, deviceScaleFactor: 1.25 });
await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle" });
await page.waitForTimeout(400);
await page.getByRole("button", { name: "Réservations" }).last().click();
await page.waitForTimeout(600);
await page.locator("div.space-y-3 > div:first-child [data-slot='card']").first().click();
await page.waitForTimeout(600);
await page.getByRole("button", { name: /Faire signer/ }).first().click();
await page.waitForTimeout(1200);

const info = await page.evaluate(() => {
  const dlgs = [...document.querySelectorAll("[data-slot='dialog-content']")];
  const dlg = [...dlgs].reverse().find((d) => d.querySelector("canvas"));
  const cs = getComputedStyle(dlg);
  const kids = [...dlg.children].filter((c) => !c.matches("[data-slot='dialog-close'], [aria-hidden='true']"));
  return {
    classList: dlg.className,
    gridTemplateColumns: cs.gridTemplateColumns,
    width: cs.width, maxWidth: cs.maxWidth, padding: cs.padding,
    dlgClientW: dlg.clientWidth,
    children: kids.map((k) => ({
      slot: k.getAttribute("data-slot") || k.tagName.toLowerCase(),
      offsetW: Math.round(k.getBoundingClientRect().width),
      scrollW: k.scrollWidth,
      text: (k.textContent || "").trim().slice(0, 25),
    })),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
// (fin)

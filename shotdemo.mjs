import { chromium as pw } from "playwright-core";
const out = process.argv[2] || "captures/refonte-v2/avant";
const w = +(process.argv[3] || 1440), h = +(process.argv[4] || 900);
const tabs = ["Tableau de bord","Flotte","Réservations","Clients","Factures","Maintenance","Sinistres","Déclarations préalables"];
const browser = await pw.launch({ executablePath: "/tmp/chromium", args: ["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"], headless: true });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
await page.goto("http://localhost:3000/demo", { waitUntil: "networkidle", timeout: 120000 });
await page.waitForTimeout(1200);
for (const t of tabs) {
  try {
    await page.getByRole("button", { name: t, exact: true }).first().click();
    await page.waitForTimeout(1400);
    const f = `${out}/${t.replace(/[^a-z0-9]+/gi,"-").toLowerCase()}-${w}.png`;
    await page.screenshot({ path: f });
    console.log("OK", f);
  } catch (e) { console.log("FAIL", t, e.message.split("\n")[0]); }
}
await browser.close();

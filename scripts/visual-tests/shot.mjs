// Capture d'écran : node shot.mjs <url> <fichier> <w> <h> [dpr] [selector?actions?]
import { chromium as pw } from "playwright-core";

const [url, file, w, h, dpr = "1"] = process.argv.slice(2);
const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
         "--force-device-scale-factor=" + dpr, "--hide-scrollbars=no"],
  headless: true,
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.screenshot({ path: file });
await browser.close();
console.log("OK", file);

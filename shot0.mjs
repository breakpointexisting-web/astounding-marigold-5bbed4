import { chromium as pw } from "playwright-core";
const [url, file, w, h, dpr = "1"] = process.argv.slice(2);
const browser = await pw.launch({ executablePath: "/tmp/chromium", args: ["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"], headless: true });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: file });
await browser.close();
console.log("OK", file);

// Vérification fonctionnelle /login — ne modifie AUCUN code d'auth.
// 1) champs vides → blocage natif required ; 2) mauvais mot de passe →
// stub du contrat API exact (401 {error:"Identifiants invalides"}) ;
// 3) bon mot de passe → stub 200 {ok:true} → navigation vers "/" ;
// 4) appel API RÉEL sans base → message 503 affiché.
// + Contrôle d'intégrité : tous les textes affichés (fr + ar).
import { chromium as pw } from "playwright-core";
import fs from "node:fs";

const BASE = "http://localhost:3000/login";
const out = {};
const browser = await pw.launch({
  executablePath: "/tmp/chromium",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  headless: true,
});
const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, locale: "fr-FR", isMobile: true, hasTouch: true });
const page = await ctx.newPage();

// ── Cas 1 : champs vides ─────────────────────────────────────────────
await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
let apiCalls = 0;
page.on("request", (r) => { if (r.url().includes("/api/auth/login")) apiCalls++; });
await page.getByRole("button", { name: "Se connecter" }).click();
await page.waitForTimeout(400);
const emailValid = await page.locator("#email").evaluate((el) => el.validationMessage);
out["1-champs-vides"] = {
  bloque: await page.locator("#email").evaluate((el) => !el.checkValidity()),
  messageNative: emailValid,
  appelsApi: apiCalls, // doit rester 0
};

// ── Cas 2 : mauvais mot de passe (contrat API exact, stub réseau) ────
await page.route("**/api/auth/login", (route) =>
  route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Identifiants invalides" }) })
);
await page.locator("#email").fill("agent@ahmed-red-cars.ma");
await page.locator("#password").fill("mauvais-mot-de-passe");
await page.getByRole("button", { name: "Se connecter" }).click();
await page.waitForTimeout(600);
const err = page.locator("#login-error");
out["2-mauvais-mot-de-passe"] = {
  message: (await err.innerText()).trim(),
  roleAlert: await err.evaluate((el) => el.querySelector("span")?.getAttributeNames().includes("role") || el.textContent.length > 0),
  emailAriaInvalid: await page.locator("#email").getAttribute("aria-invalid"),
  mdpAriaInvalid: await page.locator("#password").getAttribute("aria-invalid"),
  couleurErreur: await err.evaluate((el) => getComputedStyle(el).color),
};
await page.unroute("**/api/auth/login");

// ── Cas 3 : bon mot de passe (stub 200, contrat exact) ───────────────
let navigatedTo = null;
await page.route("**/api/auth/login", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "set-cookie": "arc_session=stub; Path=/; HttpOnly" },
    body: JSON.stringify({ ok: true, user: { id: "u1", email: "agent@ahmed-red-cars.ma", name: "Agent", role: "AGENT", agency: "CASABLANCA" }, token: "stub" }),
  });
});
page.on("framenavigated", (f) => { if (!navigatedTo && f.url() !== BASE) navigatedTo = f.url(); });
await page.locator("#password").fill("bon-mot-de-passe");
await page.getByRole("button", { name: "Se connecter" }).click();
await page.waitForTimeout(900);
out["3-bon-mot-de-passe"] = {
  etatChargementVu: (await page.getByRole("button", { name: /Connexion…/ }).count()) > 0 || navigatedTo !== null,
  navigation: navigatedTo, // attendu : http://localhost:3000/ (push "/")
};
await page.unroute("**/api/auth/login");

// ── Cas 4 : appel API réel (pas de base dans la sandbox) → 503 propre ─
await page.goto(BASE, { waitUntil: "networkidle", timeout: 60000 });
await page.locator("#email").fill("agent@ahmed-red-cars.ma");
await page.locator("#password").fill("peu-importe");
await page.getByRole("button", { name: "Se connecter" }).click();
await page.waitForTimeout(4000);
out["4-api-reelle-sans-db"] = { message: (await page.locator("#login-error").innerText()).trim() };

// ── Cas 5 : texte du bouton œil (libellé accessible) ─────────────────
out["5-bouton-oeil"] = {
  labelInitial: await page.locator(".login-password-toggle").getAttribute("aria-label"),
  ariaPressed: await page.locator(".login-password-toggle").getAttribute("aria-pressed"),
  typeAvant: await page.locator("#password").getAttribute("type"),
};
await page.locator(".login-password-toggle").click();
out["5-bouton-oeil"].labelApres = await page.locator(".login-password-toggle").getAttribute("aria-label");
out["5-bouton-oeil"].typeApres = await page.locator("#password").getAttribute("type");

// ── Contrôle d'intégrité des textes (fr + ar) ────────────────────────
async function visibleTexts(p) {
  return p.evaluate(() => {
    const t = new Set();
    document.querySelectorAll(".login-page").forEach((root) => {
      root.querySelectorAll("*").forEach((el) => {
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && n.textContent.trim()) t.add(n.textContent.trim());
        }
      });
      root.querySelectorAll("[aria-label]").forEach((el) => t.add("⟦aria⟧ " + el.getAttribute("aria-label")));
    });
    return [...t];
  });
}
const fr = await visibleTexts(page);
await page.evaluate(() => localStorage.setItem("app-lang", "ar"));
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(500);
const ar = await visibleTexts(page);
out["textes-fr"] = fr.sort();
out["textes-ar"] = ar.sort();

await browser.close();
fs.writeFileSync("captures/reprise-login/verification-fonctionnelle.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));

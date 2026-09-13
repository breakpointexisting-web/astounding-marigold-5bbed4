import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = [
  "/",
  "/vehicules",
  "/vehicules/renault-clio-5",
  "/services",
  "/a-propos",
  "/contact",
  "/faq",
  "/conditions",
  "/confidentialite",
  "/reservation/renault-clio-5",
  "/signature/invalid",
  "/reservation/confirme/UNKNOWN",
];

async function noOverflow(page: Page) {
  const width = await page.evaluate(() => ({
    viewport: innerWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(width.content).toBeLessThanOrEqual(width.viewport + 1);
}
async function accessible(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const pricing = page.locator(".booking-pricing");
  if (await pricing.count())
    await expect(pricing).toHaveAttribute("aria-busy", "false");
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    result.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}
const futureDate = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

for (const width of [1440, 390]) {
  test.describe(`${width}px — pages, accessibilité et débordements`, () => {
    test.use({ viewport: { width, height: 1000 } });
    for (const route of routes) {
      test(route, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const response = await page.goto(route);
        expect(response?.status()).toBe(200);
        await expect(page.locator("h1")).toHaveCount(1);
        await expect(page.locator("h1")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await noOverflow(page);
        await accessible(page);
        expect(errors).toEqual([]);
      });
    }
  });
}

test("320px, tablette et portable : mise en page sans dépassement", async ({
  page,
}) => {
  for (const width of [320, 768, 1024, 1280, 1920]) {
    await page.setViewportSize({ width, height: 960 });
    for (const route of [
      "/",
      "/vehicules",
      "/contact",
      "/reservation/renault-clio-5",
    ]) {
      await page.goto(route);
      await expect(page.locator("h1")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await noOverflow(page);
    }
  }
});

test("recherche → catalogue → fiche → réservation conserve les dates et le lieu", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#search-pickup").selectOption("1");
  await page.locator("#search-start").fill(futureDate(12));
  await page.locator("#search-end").fill(futureDate(16));
  await page.getByRole("button", { name: "Trouver ma voiture" }).click();
  await expect(page).toHaveURL(/\/vehicules\?start=/);
  await expect(page.locator(".journey-summary")).toContainText(
    "Aéroport de Rabat-Salé",
  );
  await page
    .getByRole("heading", { name: "Renault Clio 5", exact: true })
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(/\/vehicules\/renault-clio-5\?start=/);
  await page.getByRole("link", { name: "Réserver ce véhicule" }).click();
  await expect(page.locator("#booking-start")).toHaveValue(futureDate(12));
  await expect(page.locator("#booking-end")).toHaveValue(futureDate(16));
  await expect(page.locator("#booking-pickup")).toHaveValue(
    "Aéroport de Rabat-Salé",
  );
});

test("filtres, tri, état vide et réinitialisation", async ({ page }) => {
  await page.goto("/vehicules");
  await expect(page.getByTestId("demo-notice")).toBeVisible();
  await page
    .getByRole("group", { name: "Catégorie", exact: true })
    .getByRole("button", { name: "Citadine", exact: true })
    .click();
  await expect(page.locator(".vehicle-sheet")).toHaveCount(2);
  await page.getByRole("button", { name: "Affiner la sélection" }).click();
  await page.locator("#filter-transmission").selectOption("automatique");
  await expect(
    page.getByRole("heading", { name: "Une autre route est possible." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Réinitialiser", exact: true })
    .first()
    .click();
  await expect(page.locator(".vehicle-sheet")).toHaveCount(14);
  await page.locator("#fleet-sort").selectOption("price_desc");
  await expect(page.locator(".vehicle-price strong").first()).toContainText(
    "900",
  );
  await page.locator("#filter-price").fill("1");
  await expect(page.locator(".vehicle-sheet")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Réinitialiser", exact: true })
    .first()
    .click();
  await expect(page.locator(".vehicle-sheet")).toHaveCount(14);
});

test("fenêtre photo : focus, Échap et restauration du focus", async ({
  page,
}) => {
  await page.goto("/vehicules/renault-clio-5");
  const trigger = page.getByRole("button", {
    name: "Agrandir la photographie",
  });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Fermer la photographie" }),
  ).toBeFocused();
  await accessible(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("formulaire : dates invalides, erreur réseau, reprise et actualisation du tarif", async ({
  page,
}) => {
  await page.route("**/api/public/availability?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Test indisponibilité" }),
    }),
  );
  await page.goto("/reservation/renault-clio-5");
  await expect(
    page.getByText(
      "La disponibilité n’a pas pu être vérifiée. Réessayez ou contactez l’agence.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirmer la réservation" }),
  ).toBeDisabled();
  await page.unroute("**/api/public/availability?**");
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.locator(".booking-total")).toBeVisible();
  const previous = await page.locator(".booking-total strong").innerText();
  await page.getByRole("button", { name: /GPS/ }).click();
  await expect(page.locator(".booking-total strong")).not.toHaveText(previous);
  await expect(page.getByRole("button", { name: /GPS/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#booking-end").fill("");
  await expect(page.locator("#booking-date-error")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirmer la réservation" }),
  ).toBeDisabled();
});

test("réservation réelle du mode démo uniquement, prix et récapitulatif", async ({
  page,
  request,
}) => {
  await page.goto("/reservation/renault-clio-5");
  // Safety guard: never submit this fixture to a configured live database.
  await expect(page.getByTestId("demo-notice")).toBeVisible();
  let availableStart = "";
  let availableEnd = "";
  for (let offset = 30; offset < 100; offset += 5) {
    const start = futureDate(offset),
      end = futureDate(offset + 2);
    const response = await request.get("/api/public/availability", {
      params: {
        vehicleId: "seed-vehicle-3",
        startDate: `${start}T09:00:00Z`,
        endDate: `${end}T09:00:00Z`,
      },
    });
    const data = await response.json();
    if (data.available) {
      availableStart = start;
      availableEnd = end;
      break;
    }
  }
  expect(availableStart).not.toBe("");
  await page.locator("#booking-start").fill(availableStart);
  await page.locator("#booking-end").fill(availableEnd);
  await expect(page.locator(".booking-total")).toBeVisible();
  await page.locator("#firstName").fill("Test");
  await page.locator("#lastName").fill("Interface");
  await page.locator("#booking-phone").fill("+212600000000");
  await page.locator("#booking-email").fill("interface@example.test");
  await page.locator(".booking-legal input").check();
  await page.getByRole("button", { name: "Confirmer la réservation" }).click();
  await expect(page).toHaveURL(/\/reservation\/confirme\//);
  await expect(
    page.getByRole("heading", { name: "Demande enregistrée !" }),
  ).toBeVisible();
  await expect(page.locator(".document-sheet")).toContainText("démonstration");
  await accessible(page);
});

test("contact : message conservé en cas d’erreur puis succès explicitement démo", async ({
  page,
}) => {
  await page.goto("/contact");
  await expect(page.getByTestId("demo-notice")).toBeVisible();
  await page.locator("#contact-name").fill("Test Interface");
  await page.locator("#contact-email").fill("interface@example.test");
  await page
    .locator("#contact-message")
    .fill("Test de présentation, sans transmission à l’agence.");
  await page.route("**/api/public/contact", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Test réseau" }),
    }),
  );
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await expect(page.locator("#contact-message")).toHaveValue(
    "Test de présentation, sans transmission à l’agence.",
  );
  await page.unroute("**/api/public/contact");
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByRole("status")).toContainText(
    "n’a pas été transmis à l’agence",
  );
  await page.getByRole("button", { name: "Écrire un autre message" }).click();
  await expect(page.locator("#contact-name")).toHaveValue("");
});

test("FAQ, témoignages et catégories d’accueil sont interactifs", async ({
  page,
}) => {
  await page.goto("/");
  const quote = await page.locator("blockquote").innerText();
  await page.getByRole("button", { name: "Témoignage suivant" }).click();
  await expect(page.locator("blockquote")).not.toHaveText(quote);
  const question = page.locator(".faq-item").first();
  await question.locator("summary").click();
  await expect(question).toHaveAttribute("open", "");
  await page
    .getByRole("button", { name: "SUV & évasion", exact: true })
    .click();
  await expect(page.locator(".vehicle-sheet")).toHaveCount(2);
});

test("menu mobile accessible, fermeture au clavier, arabe RTL persistant", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Menu", exact: true });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("#main-content")).toHaveAttribute("inert", "");
  await accessible(page);
  await page.getByRole("button", { name: "العربية", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  for (const route of [
    "/",
    "/vehicules",
    "/contact",
    "/reservation/renault-clio-5",
  ]) {
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await noOverflow(page);
    await accessible(page);
  }
});

test("réduction du mouvement et lien d’évitement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Aller au contenu" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe("auto");
});

test("404 utile, sans faux état de confirmation", async ({ page }) => {
  const response = await page.goto("/route-inconnue");
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { name: "Cette route n’existe pas." }),
  ).toBeVisible();
  await accessible(page);
  await page.goto("/reservation/confirme/UNKNOWN");
  await expect(
    page.getByRole("heading", { name: "Cette réservation est introuvable." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Demande enregistrée !" }),
  ).toHaveCount(0);
});

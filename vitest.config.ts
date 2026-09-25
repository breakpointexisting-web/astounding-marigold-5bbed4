import { defineConfig } from "vitest/config";

// Tests du socle de gestion (unitaires, node).
// NB : site-public/tests/*.spec.ts sont des specs Playwright du site public
// (runner dédié) — volontairement exclus de vitest.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});

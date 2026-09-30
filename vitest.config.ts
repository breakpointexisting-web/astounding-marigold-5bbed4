import { defineConfig } from "vitest/config";
import path from "node:path";

// Tests du socle de gestion (unitaires, node).
// NB : site-public/tests/*.spec.ts sont des specs Playwright du site public
// (runner dédié) — volontairement exclus de vitest.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
  resolve: {
    // Même alias que tsconfig.json : les modules de src/ s'importent en "@/…".
    alias: { "@": path.resolve(__dirname, "src") },
  },
});

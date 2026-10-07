import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAINTENANCE_STATUS,
  RESERVATION_STATUS,
  VEHICLE_STATUS,
} from "@/lib/constants";
import { urgencyClass } from "@/lib/format";

const globalStyles = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

/** Tous les composants de l'application (hors modules de test). */
function appSources(): { file: string; content: string }[] {
  const root = resolve(process.cwd(), "src");
  return readdirSync(root, { recursive: true })
    .map((entry) => String(entry))
    .filter((entry) => /\.(tsx|ts|css)$/.test(entry))
    .map((entry) => ({
      file: `src/${entry}`,
      content: readFileSync(resolve(root, entry), "utf8"),
    }));
}

describe("système de couleurs sémantique", () => {
  it("fixe les surfaces CHAUDES demandées dans la source de vérité", () => {
    // Thème clair : canevas blanc cassé CHAUD #F9F8F6 — un blanc cassé
    // stone, jamais un gris bleuté type #f8f9fa/#f1f5f9. L'échelle de
    // neutres entière est alignée sur les pierres (stone) de Tailwind :
    // contours stone-200 #e7e5e4, grilles internes stone-100 #f5f5f4.
    expect(globalStyles).toContain("--paper: #F9F8F6");
    expect(globalStyles).toContain("--neutral-100: #F9F8F6");
    expect(globalStyles).toContain("--neutral-200: #f5f5f4");
    expect(globalStyles).toContain("--neutral-300: #e7e5e4");
    expect(globalStyles).toContain("--neutral-500: #a8a29e");
    expect(globalStyles).toContain("--neutral-600: #78716c");
    expect(globalStyles).toContain("--neutral-800: #44403c");
    expect(globalStyles).toContain("--neutral-900: #1c1917");
    // Surfaces blanches + filet pierre + ombre de contact très basse.
    expect(globalStyles).toContain("--paper-raised: #ffffff");
    expect(globalStyles).toContain("--surface-card: #ffffff");
    expect(globalStyles).toContain("--border: #e7e5e4");
    expect(globalStyles).toContain("0 1px 2px 0 rgba(16, 24, 40, 0.04)");
    // Typographie : titres stone-900, sous-titres stone-500 (AA), libellés
    // de colonnes stone-400, texte désactivé stone-400.
    expect(globalStyles).toContain("--text-title:    var(--neutral-900)");
    expect(globalStyles).toContain("--text-subtitle: var(--neutral-600)");
    expect(globalStyles).toContain("--text-disabled: var(--neutral-500)");
    // Accents imposés : rouge de marque principal, jaune #F5B301 secondaire.
    expect(globalStyles).toContain("--brand: #b5122b");
    expect(globalStyles).toContain("--accent-amber: #f5b301");
    expect(globalStyles).toContain("--accent-secondary: var(--accent-amber)");
    // Aucun neutre froid ne subsiste dans la source de vérité.
    expect(globalStyles).not.toMatch(
      /#f1f5f9|#f8f9fa|#e4e4e7|#f5f5f7|#eff1f6|#ececee|#d7d7db|#8794a8|#5f6f88|#42536b|#273951|#061b31/i,
    );
  });

  it("n'expose aucun gris froid (slate/gray) dans les composants", () => {
    // Le thème chaud interdit les utilitaires de la palette froide :
    // les neutres passent par stone-* ou par les tokens de surface.
    // (`translate-*` contient la suite de caractères « slate- » : le motif
    //  n'ancre donc que sur un préfixe d'utilitaire Tailwind.)
    const coldUtility = /(?<![\w-])(bg|text|border|ring|divide|from|via|to|fill|stroke|placeholder|shadow|decoration|outline)-(slate|gray|zinc)-\d{2,3}/;
    const offenders = appSources()
      .filter(({ content }) => coldUtility.test(content))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("conserve les quatre états de la flotte immédiatement lisibles", () => {
    expect(VEHICLE_STATUS.available.color).toBe("tone-success");
    expect(VEHICLE_STATUS.rented.color).toBe("tone-info");
    expect(VEHICLE_STATUS.maintenance.color).toBe("tone-warning");
    expect(VEHICLE_STATUS.out_of_service.color).toBe("tone-danger");
  });

  it("applique la même sémantique aux réservations et aux maintenances", () => {
    expect(RESERVATION_STATUS.confirmed.color).toBe("tone-success");
    expect(RESERVATION_STATUS.pending.color).toBe("tone-warning");
    expect(RESERVATION_STATUS.active.color).toBe("tone-info");
    expect(RESERVATION_STATUS.cancelled.color).toBe("tone-neutral");

    expect(MAINTENANCE_STATUS.scheduled.color).toBe("tone-info");
    expect(MAINTENANCE_STATUS.in_progress.color).toBe("tone-warning");
    expect(MAINTENANCE_STATUS.completed.color).toBe("tone-success");
  });

  it("distingue sans ambiguïté retard, urgence, échéance à venir et planifiée", () => {
    expect(urgencyClass(-1)).toBe("tone-danger");
    expect(urgencyClass(0)).toBe("tone-warning");
    expect(urgencyClass(7)).toBe("tone-warning");
    expect(urgencyClass(8)).toBe("tone-info");
    expect(urgencyClass(30)).toBe("tone-info");
    expect(urgencyClass(31)).toBe("tone-neutral");
    expect(urgencyClass(null)).toBe("tone-neutral");
  });
});

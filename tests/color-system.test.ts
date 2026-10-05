import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAINTENANCE_STATUS,
  RESERVATION_STATUS,
  VEHICLE_STATUS,
} from "@/lib/constants";
import { urgencyClass } from "@/lib/format";

const globalStyles = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

describe("système de couleurs sémantique", () => {
  it("fixe les surfaces premium demandées dans la source de vérité", () => {
    // Thème clair : canvas QUASI-BLANC neutre (#f5f5f7, référence Apple) —
    // les cartes blanches se détachent par filet + ombre, jamais par un
    // fond assombri ; textes ardoise-navy Stripe, accents rouge + ambre.
    expect(globalStyles).toContain("--paper: #f5f5f7");
    expect(globalStyles).toContain("--paper-raised: #ffffff");
    expect(globalStyles).toContain("--paper-deep: #ffffff");
    expect(globalStyles).toContain("--border: #e4e4e7");
    expect(globalStyles).toContain("--neutral-900: #061b31");
    expect(globalStyles).toContain("--neutral-800: #273951");
    expect(globalStyles).toContain("--neutral-600: #5f6f88");
    // Accents imposés : rouge de marque principal, jaune #F5B301 secondaire.
    expect(globalStyles).toContain("--brand: #b5122b");
    expect(globalStyles).toContain("--accent-amber: #f5b301");
    expect(globalStyles).toContain("--accent-secondary: var(--accent-amber)");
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

import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const styles = read("src/app/module-mobile-comfort.css");
const layout = read("src/app/layout.tsx");

function declarationBlock(marker: string): string {
  const markerIndex = styles.indexOf(marker);
  expect(markerIndex, `sélecteur absent : ${marker}`).toBeGreaterThanOrEqual(0);
  const opening = styles.indexOf("{", markerIndex);
  let depth = 0;
  for (let index = opening; index < styles.length; index += 1) {
    if (styles[index] === "{") depth += 1;
    if (styles[index] === "}") {
      depth -= 1;
      if (depth === 0) return styles.slice(opening + 1, index);
    }
  }
  throw new Error(`Bloc CSS non terminé : ${marker}`);
}

function appSources(): string[] {
  const root = resolve(process.cwd(), "src/components");
  return readdirSync(root, { recursive: true })
    .map(String)
    .filter((entry) => entry.endsWith(".tsx"))
    .map((entry) => readFileSync(resolve(root, entry), "utf8"));
}

describe("confort mobile des registres opérationnels", () => {
  it("reste sous lg, hors Calendrier et après les palettes partagées", () => {
    expect(styles).toContain("@media (max-width: 1023.98px)");
    expect(styles).not.toContain('[data-module="calendar"]');

    const signatures = layout.indexOf('import "./signature-atelier.css"');
    const comfort = layout.indexOf('import "./module-mobile-comfort.css"');
    const calendar = layout.indexOf('import "./calendar-planning.css"');
    expect(comfort).toBeGreaterThan(signatures);
    expect(calendar).toBeGreaterThan(comfort);
  });

  it("couvre les huit modules opérationnels sans modifier le tableau de bord", () => {
    for (const moduleName of ["vehicles", "reservations", "clients", "maintenance", "invoices", "infractions", "sinistres", "tasrih"]) {
      expect(styles).toContain(`[data-module="${moduleName}"]`);
    }
    expect(styles).not.toContain('[data-module="dashboard"]');
  });

  it("transforme les bandeaux d'indicateurs en cartes lisibles sur deux colonnes", () => {
    const summary = declarationBlock(":is(.workspace-stats, .workspace-metric-strip)");
    const metrics = declarationBlock(":is(.workspace-stats, .workspace-metric-strip) > *");
    expect(summary).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(metrics).toContain("min-block-size: 76px;");
    expect(metrics).toContain("padding: 12px 16px;");
    expect(styles).toContain("> :last-child:nth-child(odd) { grid-column: 1 / -1; }");
  });

  it("augmente modérément les cartes sans changer leurs actions", () => {
    expect(declarationBlock(".fleet-vehicle-row")).toContain("min-block-size: 112px;");
    expect(declarationBlock(".fleet-vehicle-photo")).toContain("inline-size: 32%;");
    expect(declarationBlock(".rental-ticket-content")).toContain("gap: 8px;");
    expect(declarationBlock(".client-mobile-list > button")).toContain("min-block-size: 80px;");
    expect(declarationBlock('[data-module="invoices"] .register-result [data-slot="card-content"]')).toContain("padding: 16px;");
    expect(declarationBlock(".register-maintenance-result h3")).toContain("white-space: normal;");
    expect(declarationBlock(".infraction-result-description")).toContain("-webkit-line-clamp: 2;");
  });

  it("utilise des sélecteurs présents dans les vues et des propriétés logiques RTL", () => {
    const sources = appSources().join("\n");
    for (const selector of [
      "fleet-vehicle-photo",
      "rental-ticket-content",
      "client-mobile-list",
      "register-maintenance-result",
      "data-sinistre-card",
      "infraction-result-description",
      "tasrih-vehicle-card",
      "module-record-card",
    ]) {
      expect(sources).toContain(selector);
    }
    expect(styles).not.toMatch(/(?:^|[;{])\s*(?:left|right)\s*:/m);
    expect(styles).not.toContain("letter-spacing");
  });
});

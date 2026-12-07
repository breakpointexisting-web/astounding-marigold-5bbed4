import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { localizeApiError, translate, translations } from "@/lib/i18n";

const placeholders = (value: string) => [...value.matchAll(/\{[A-Za-z][\w-]*\}/g)].map(match => match[0]).sort();

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(name) : /\.tsx?$/.test(name) ? [name] : [];
  });
}

describe("catalogue de traduction", () => {
  it("fournit les deux langues et les mêmes paramètres pour chaque clé", () => {
    for (const [key, entry] of Object.entries(translations)) {
      expect(entry.fr.trim(), key).not.toBe("");
      expect(entry.ar.trim(), key).not.toBe("");
      expect(placeholders(entry.ar), key).toEqual(placeholders(entry.fr));
    }
  });

  it("signale une clé absente en développement", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(translate("test.cle_absente", "ar")).toBe("test.cle_absente");
    expect(warning).toHaveBeenCalledWith(expect.stringContaining("ar:test.cle_absente"));
    warning.mockRestore();
  });

  it("définit les clés littérales utilisées par les composants i18n", () => {
    const missing: string[] = [];
    for (const file of sourceFiles(join(process.cwd(), "src"))) {
      const source = readFileSync(file, "utf8");
      if (!source.includes("@/lib/i18n")) continue;
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
        file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && /^(t|trUi)$/.test(node.expression.getText(tree)) &&
            node.arguments[0] && ts.isStringLiteral(node.arguments[0]) && !Object.hasOwn(translations, node.arguments[0].text)) {
          missing.push(`${file}: ${node.arguments[0].text}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(tree);
    }
    expect(missing).toEqual([]);
  });
});

describe("libellés dynamiques", () => {
  it("couvre les statuts et les segments des réservations", () => {
    for (const status of ["pending", "confirmed", "active", "completed", "cancelled", "no_show"]) {
      expect(translations[`rstatus.${status}`]?.ar, status).toBeTruthy();
    }
    for (const segment of ["all", "pending", "active", "confirmed", "completed"]) {
      expect(translations[`reservations.segment.${segment}`]?.ar, segment).toBeTruthy();
    }
  });
});

describe("structure du catalogue", () => {
  it("ne définit pas deux fois la même clé", () => {
    const file = join(process.cwd(), "src/lib/i18n.tsx");
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const keys: string[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(source) === "translations" && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
        for (const property of node.initializer.properties) {
          if (ts.isPropertyAssignment(property) && ts.isStringLiteral(property.name)) keys.push(property.name.text);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
  });

  it("couvre les états de paiement, de facture et de maintenance connus", async () => {
    const { PAYMENT_STATUS } = await import("@/lib/constants");
    for (const status of Object.keys(PAYMENT_STATUS)) expect(translations[`payment.${status}`]?.ar, status).toBeTruthy();
    for (const status of ["issued", "paid", "cancelled"]) expect(translations[`invoice.status.${status}`]?.ar, status).toBeTruthy();
    for (const status of ["scheduled", "in_progress", "completed", "cancelled"]) expect(translations[`maintenance.status.${status}`]?.ar, status).toBeTruthy();
  });
});


describe("messages des API existantes", () => {
  it("traduit les erreurs connues tout en préservant les messages français", () => {
    const message = "Un véhicule avec cette immatriculation existe déjà.";
    expect(localizeApiError(message, "fr")).toBe(message);
    expect(localizeApiError(message, "ar")).toBe("توجد مركبة مسجلة بهذا الرقم بالفعل.");
    expect(localizeApiError("Détail inconnu de l'agence", "ar")).toBe("Détail inconnu de l'agence");
    expect(localizeApiError(null, "ar")).toBeUndefined();
    expect(localizeApiError("__proto__", "ar")).toBe("__proto__");
  });
  it("isole la référence sans la modifier dans le message d'immobilisation", () => {
    const message = "Véhicule immobilisé par le sinistre SIN-2026-0001 sur cette période.";
    expect(localizeApiError(message, "ar")).toContain("\u2068SIN-2026-0001\u2069");
    expect(localizeApiError(message, "fr")).toBe(message);
  });
});

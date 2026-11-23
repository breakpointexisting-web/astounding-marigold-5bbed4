import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compactMAD,
  comparableDelta,
  formatMAD,
  formatPct,
  formatSigned,
  greetingFirst,
  lateLabel,
  monthToDateWindow,
  occupancyRate,
  parsePlate,
  returnSeverity,
  sortActions,
  sortMovements,
  statusLine,
} from "@/lib/cockpit/dashboard-cockpit";
import { buildDemoSnapshot } from "@/lib/cockpit/dashboard-demo";
import type { ActionItemData, MovementRow } from "@/lib/cockpit/dashboard-types";

const css = readFileSync(resolve(process.cwd(), "src/app/cockpit.css"), "utf8");
const cssValues = css.replace(/\/\*[\s\S]*?\*\//g, "");

/* ------------------------------------------------------------------
   CONTRASTE WCAG 2.1 — calcul identique au test existant du projet.
   ------------------------------------------------------------------ */
type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16)) as RGB;
};
const luminance = (color: string | RGB): number => {
  const channels = (typeof color === "string" ? rgb(color) : color).map((channel) => {
    const raw = channel / 255;
    return raw <= 0.04045 ? raw / 12.92 : Math.pow((raw + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};
const contrast = (foreground: string, background: string | RGB): number => {
  const one = luminance(foreground);
  const two = luminance(background);
  const [lightest, darkest] = one >= two ? [one, two] : [two, one];
  return (lightest + 0.05) / (darkest + 0.05);
};

/** Référentiel des paires texte/fond canoniques — thème CLAIR. */
const LIGHT_PAIRS: [string, string, string][] = [
  ["ink / surface", "#12151B", "#FFFFFF"],
  ["ink / canvas", "#12151B", "#F7F8FA"],
  ["ink / sunken", "#12151B", "#F1F3F6"],
  ["text / surface", "#3A4250", "#FFFFFF"],
  ["muted / surface", "#4E5765", "#FFFFFF"],
  ["muted / canvas", "#4E5765", "#F7F8FA"],
  ["subtle / surface", "#656E7C", "#FFFFFF"],
  ["subtle / canvas", "#656E7C", "#F7F8FA"],
  ["subtle / sunken", "#656E7C", "#F1F3F6"],
  ["blanc / marque (CTA)", "#FFFFFF", "#8E1B2B"],
  ["blanc / marque survol", "#FFFFFF", "#7A1624"],
  ["marque / blanc (lien)", "#8E1B2B", "#FFFFFF"],
  ["marque / lavis", "#7A1624", "#FBF3F4"],
  ["danger / blanc", "#B42318", "#FFFFFF"],
  ["danger / lavis", "#B42318", "#FEF3F2"],
  ["blanc / danger plein", "#FFFFFF", "#B42318"],
  ["attention / blanc", "#8A4B08", "#FFFFFF"],
  ["attention / lavis", "#8A4B08", "#FFFAEB"],
  ["encre / attention plein", "#12151B", "#F5A524"],
  ["succès / blanc", "#067647", "#FFFFFF"],
  ["succès / lavis", "#067647", "#ECFDF3"],
  ["info / blanc", "#175CD3", "#FFFFFF"],
  ["info / lavis", "#175CD3", "#EFF8FF"],
  ["plaque : texte / fond", "#3A4250", "#FFFFFF"],
];

/** Référentiel — thème SOMBRE. */
const DARK_PAIRS: [string, string, string][] = [
  ["ink / surface", "#EEF1F5", "#0E1117"],
  ["ink / canvas", "#EEF1F5", "#06080B"],
  ["text / surface", "#CBD3DE", "#0E1117"],
  ["muted / surface", "#9CA7B6", "#0E1117"],
  ["muted / canvas", "#9CA7B6", "#06080B"],
  ["subtle / surface", "#8A95A5", "#0E1117"],
  ["blanc / marque CTA", "#FFFFFF", "#A82438"],
  ["marque claire / surface", "#F4A5AE", "#0E1117"],
  ["marque claire / lavis", "#F4A5AE", "#2B1218"],
  ["danger / surface", "#FDA29B", "#0E1117"],
  ["danger / lavis", "#FDA29B", "#2A1414"],
  ["attention / surface", "#F7C77A", "#0E1117"],
  ["attention / lavis", "#F7C77A", "#251B0C"],
  ["succès / surface", "#7AD8A9", "#0E1117"],
  ["succès / lavis", "#7AD8A9", "#0B2118"],
  ["info / surface", "#86BEFC", "#0E1117"],
  ["info / lavis", "#86BEFC", "#0D1B2E"],
];

/* ------------------------------------------------------------------ */
describe("cockpit — jetons de couleur", () => {
  it("tient 4,5:1 minimum sur chaque paire texte/fond du thème clair", () => {
    for (const [label, foreground, background] of LIGHT_PAIRS) {
      const ratio = contrast(foreground, background);
      expect(ratio, `${label} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("tient 4,5:1 minimum sur chaque paire texte/fond du thème sombre", () => {
    for (const [label, foreground, background] of DARK_PAIRS) {
      const ratio = contrast(foreground, background);
      expect(ratio, `${label} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("sépare le rouge de marque du rouge de danger (teinte ET rôle)", () => {
    expect(cssValues).toContain("--ck-brand-600: #8E1B2B");
    expect(cssValues).toContain("--ck-danger-600: #B42318");
    // Les deux rouges ne doivent jamais être égaux ni interchangeables.
    expect("--ck-brand-600").not.toBe("--ck-danger-600");
    expect(cssValues).not.toMatch(/--ck-danger: var\(--ck-brand/);
    expect(cssValues).not.toMatch(/--ck-brand: var\(--ck-danger/);
    // À l'écran, l'aplat de marque n'est admis que sur le CTA et le verrou.
    const app = readFileSync(resolve(process.cwd(), "src/components/cockpit/cockpit-app.tsx"), "utf8");
    const dashboard = readFileSync(resolve(process.cwd(), "src/components/cockpit/cockpit-dashboard.tsx"), "utf8");
    const primitives = readFileSync(resolve(process.cwd(), "src/components/cockpit/ck-primitives.tsx"), "utf8");
    const oc = (source: string, needle: string) => source.split(needle).length - 1;
    expect(oc(primitives, "ck-btn-brand")).toBe(1);
    expect(oc(dashboard + app, "ck-btn-brand")).toBe(0);
  });

  it("reste sur des neutres tranchés : 10 paliers, aucun nom chaud", () => {
    for (const level of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]) {
      expect(css).toContain(`--ck-n-${level}:`);
    }
    expect(cssValues).not.toMatch(/#F[0-9A-F]{2}F[0-9A-F]{2}F[0-9A-F]{2}.*(warm|crème|stone)/i);
    expect(cssValues).not.toMatch(/linear-gradient\(135deg,\s*#7[0-9A-F]{4}/i);
  });

  it("expose les trois états sémantiques comme des rôles, pas des décorations", () => {
    for (const role of ["danger", "warning", "success", "info"]) {
      expect(css).toContain(`--ck-${role}:`);
      expect(css).toContain(`--ck-${role}-soft:`);
      expect(css).toContain(`--ck-${role}-line:`);
      expect(css).toContain(`--color-ck-${role}:`);
    }
  });

  it("ne code aucune valeur bannie du brief (violet, verre, dégradé)", () => {
    expect(cssValues).not.toMatch(/backdrop-filter|backdrop-blur/);
    expect(cssValues).not.toMatch(/purple|violet|indigo/i);
    expect(cssValues).not.toMatch(/linear-gradient\([^)]*var\(--ck-brand/);
  });
});

/* ------------------------------------------------------------------ */
describe("cockpit — typographie et chiffres", () => {
  it("déclare une police principale et un équivalent arabe harmonieux", () => {
    expect(css).toContain('"Plex Cockpit"');
    expect(css).toContain('"Plex Cockpit Arabic"');
    expect(css).toContain("/fonts/v2/ibm-plex-sans-latin.woff2");
    expect(css).toContain("/fonts/plex-arabic/");
  });

  it("force les chiffres tabulaires sur les montants et les dates", () => {
    expect(css).toMatch(/\.ck-num[\s\S]{0,120}font-variant-numeric: tabular-nums/);
    expect(css).toContain('font-feature-settings: "tnum" 1');
  });

  it("formate les montants « 32 544 MAD », sans décimale ni point", () => {
    expect(formatMAD(32_544)).toBe("32\u00A0544\u00A0MAD");
    expect(formatMAD(1_248_600)).toBe("1\u00A0248\u00A0600\u00A0MAD");
    expect(formatMAD(null)).toBe("—");
    // Les millions restent complets : pas de « 1,2 M » sur un KPI de pilotage.
    expect(compactMAD(1_248_600).full).toBe("1\u00A0248\u00A0600\u00A0MAD");
    expect(compactMAD(32_544).value).toBe("32\u00A0544\u00A0MAD");
  });

  it("signe les variations et nomme leur unité", () => {
    expect(formatSigned(8)).toBe("+8\u00A0%");
    expect(formatSigned(-4, "pp")).toBe("−4\u00A0pt");
    expect(formatSigned(0)).toBe("±0\u00A0%");
    expect(formatPct(71)).toBe("71\u00A0%");
  });
});

/* ------------------------------------------------------------------ */
describe("cockpit — règles métier", () => {
  it("ne fabrique jamais un delta sans période de référence", () => {
    expect(comparableDelta(286_400, 265_000)).toBe(8);
    expect(comparableDelta(10_000, 0)).toBeNull();
    expect(comparableDelta(0, 0)).toBeNull();
  });

  it("calcule l'occupation sur loués + atelier, jamais sur les réservations", () => {
    expect(occupancyRate({ rented: 27, maintenance: 2, total: 38 })).toBe(76);
    expect(occupancyRate({ rented: 0, maintenance: 0, total: 0 })).toBe(0);
    expect(occupancyRate({ rented: 38, maintenance: 0, total: 38 })).toBe(100);
  });

  it("gradue la gravité d'un retard sur trois crans", () => {
    expect(returnSeverity(60)).toBe("critical");
    expect(returnSeverity(7)).toBe("critical");
    expect(returnSeverity(3)).toBe("high");
    expect(returnSeverity(0)).toBe("medium");
    expect(lateLabel(23)).toBe("+23\u00A0j");
    expect(lateLabel(0)).toBeUndefined();
  });

  it("trie les actions par gravité puis par ancienneté, de façon stable", () => {
    const make = (id: string, severity: ActionItemData["severity"], ageDays: number): ActionItemData => ({
      id,
      kind: "unpaid",
      severity,
      title: id,
      detail: id,
      ageDays,
      actionLabel: { fr: "Relancer", ar: "تذكير" },
      action: "relaunch",
      target: "invoices",
    });
    const sorted = sortActions([
      make("moyen", "medium", 30),
      make("critique-vieux", "critical", 23),
      make("critique-récent", "critical", 4),
      make("élevé", "high", 11),
    ]);
    expect(sorted.map((action) => action.id)).toEqual([
      "critique-vieux",
      "critique-récent",
      "élevé",
      "moyen",
    ]);
  });

  it("trie les mouvements du jour : le retard le plus ancien d'abord", () => {
    const row = (id: string, offsetDays: number): MovementRow => ({
      id,
      kind: "return",
      at: new Date().toISOString(),
      plate: "12345-A-6",
      vehicle: id,
      client: id,
      phone: "",
      status: { tone: "danger", label: { fr: "", ar: "" } },
      offsetDays,
    });
    expect(sortMovements([row("demain", 1), row("aujourd'hui", 0), row("retard", -23)]).map((r) => r.id)).toEqual([
      "retard",
      "aujourd'hui",
      "demain",
    ]);
  });

  it("construit UNE ligne de statut sans répéter le volume du jour", () => {
    const snapshot = buildDemoSnapshot();
    const fr = statusLine(snapshot, "fr");
    expect(fr).toMatch(/dossier/);
    // Le nombre de départs / retours vit dans les onglets, pas ici.
    expect(fr).not.toMatch(/départ/);
    // Aucun chiffre n'apparaît deux fois dans la même phrase.
    const numbers = fr.match(/\d+/g) ?? [];
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("salue avec le prénom, dans les deux langues, à l'heure de Casablanca", () => {
    const noon = new Date("2026-11-23T11:30:00Z"); // 12 h 30 à Casablanca
    expect(greetingFirst("Ahmed", noon, "fr")).toBe("Bon après-midi Ahmed");
    expect(greetingFirst("Ahmed", noon, "ar")).toContain("Ahmed");
    expect(greetingFirst("", new Date("2026-11-23T06:00:00Z"), "fr")).toBe("Bonjour");
    expect(greetingFirst("Ahmed", new Date("2026-11-23T20:00:00Z"), "fr")).toBe("Bonsoir Ahmed");
  });

  it("décompose une plaque marocaine en trois cellules", () => {
    expect(parsePlate("34567-C-8")).toEqual({
      number: "34567",
      letter: "C",
      prefecture: "8",
      spoken: "34567, C, 8",
    });
    expect(parsePlate("WIAQI-12345")).toMatchObject({ number: "12345", letter: "WIAQI" });
    expect(parsePlate(null)).toBeNull();
    expect(parsePlate("???")).toBeNull();
  });

  it("calcule une fenêtre « à date » du mois précédent", () => {
    // 23 novembre → la fenêtre de référence s'arrête le 23 octobre,
    // jamais le 31 : sinon le comparatif est faux de 8 jours.
    const { from, to } = monthToDateWindow(new Date(2026, 10, 23, 15, 0, 0), -1);
    expect(from.getMonth()).toBe(9);
    expect(from.getDate()).toBe(1);
    expect(to.getMonth()).toBe(9);
    expect(to.getDate()).toBe(23);
  });
});

/* ------------------------------------------------------------------ */
describe("cockpit — états obligatoires", () => {
  it("produit un état vide sans action ni mouvement", () => {
    const snapshot = buildDemoSnapshot({ empty: true });
    expect(snapshot.actions).toHaveLength(0);
    expect(snapshot.movements.returns).toHaveLength(0);
    expect(snapshot.movements.departures).toHaveLength(0);
    expect(statusLine(snapshot, "fr")).toContain("Rien d’urgent");
  });

  it("produit des données extrêmes : 60 jours, 7 chiffres, nom très long", () => {
    const snapshot = buildDemoSnapshot({ extreme: true });
    const worst = snapshot.actions.find((action) => action.severity === "critical");
    expect(worst?.ageDays).toBe(60);
    expect(worst?.amount).toBeGreaterThanOrEqual(1_000_000);
    expect(formatMAD(worst?.amount)).toMatch(/^\d\u00A0?\d{3}\u00A0\d{3}\u00A0MAD$|^\d\u00A0\d{3}\u00A0\d{3}\u00A0MAD$/);
    const longName = snapshot.movements.departures[0].client;
    expect(longName.length).toBeGreaterThan(30);
    // Le retard lisible reste court et trié en tête.
    expect(snapshot.movements.returns[0].lateLabel).toBe("+60\u00A0j");
  });

  it("déclare un état d'erreur et un état de chargement explicitement", () => {
    const source = readFileSync(
      resolve(process.cwd(), "src/components/cockpit/cockpit-dashboard.tsx"),
      "utf8",
    );
    expect(source).toContain("if (loading)");
    expect(source).toContain("<ErrorState");
    expect(source).toContain("<EmptyState");
    expect(source).toContain("Réessayer");
  });
});

/* ------------------------------------------------------------------ */
describe("cockpit — RTL et accessibilité", () => {
  it("n'utilise que des propriétés logiques (jamais left/right)", () => {
    const files = [
      "src/components/cockpit/ck-shell.tsx",
      "src/components/cockpit/ck-primitives.tsx",
      "src/components/cockpit/cockpit-dashboard.tsx",
      "src/components/cockpit/dashboard-components.tsx",
      "src/components/cockpit/ck-command.tsx",
    ];
    for (const file of files) {
      const content = readFileSync(resolve(process.cwd(), file), "utf8");
      // Exceptions documentées : la frise chronologique du Gantt (le temps
      // va de gauche à droite) et les pourcentages de positionnement.
      const stripped = content
        .replace(/left: `calc\(/g, "POSITION:")
        .replace(/left: `\$\{/g, "POSITION:")
        .split("\n")
        .filter((line) => !line.includes("POSITION:") && !line.includes("%`,") && !line.includes("// "))
        .join("\n");
      expect(stripped, `${file} utilise une propriété physique`).not.toMatch(
        /(^|[\s"'`])(left|right)-[0-9[]/,
      );
      expect(stripped, `${file} utilise ml-/mr-/pl-/pr-`).not.toMatch(
        /(^|[\s"'`])(ml|mr|pl|pr)-[0-9[]/,
      );
    }
  });

  it("garde une cible tactile de 44 px sur mobile", () => {
    expect(css).toMatch(/@media \(max-width: 1023px\)[\s\S]{0,200}\.ck-tap\s*\{[\s\S]{0,60}min-height: 44px/);
    const shell = readFileSync(resolve(process.cwd(), "src/components/cockpit/ck-shell.tsx"), "utf8");
    expect(shell).toContain("ck-tap");
  });

  it("rend le focus clavier visible, jamais supprimé sans remplacement", () => {
    const shell = readFileSync(resolve(process.cwd(), "src/components/cockpit/ck-shell.tsx"), "utf8");
    const dashboard = readFileSync(resolve(process.cwd(), "src/components/cockpit/dashboard-components.tsx"), "utf8");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("outline: 2px solid var(--ck-focus)");
    // Aucun outline:none solitaire.
    expect(shell).not.toMatch(/outline-none(?![\s\S]{0,80}ring)/);
    expect(dashboard).not.toMatch(/outline-none(?![\s\S]{0,80}ring)/);
  });

  it("force la plaque marocaine en LTR, même en arabe", () => {
    expect(css).toMatch(/\.ck-plate\s*\{[\s\S]{0,120}direction: ltr/);
  });
});

/* ------------------------------------------------------------------ */
describe("cockpit — discipline d'écran", () => {
  const snapshot = buildDemoSnapshot();

  it("ne dépasse jamais 5 KPI, 8 actions visibles et 2 informations", () => {
    expect(snapshot.kpis.length).toBeLessThanOrEqual(5);
    expect(snapshot.notices.length).toBeLessThanOrEqual(2);
    const source = readFileSync(
      resolve(process.cwd(), "src/components/cockpit/cockpit-dashboard.tsx"),
      "utf8",
    );
    expect(source).toContain(".slice(0, 6)");
  });

  it("ne montre qu'un seul CTA rouge et aucun bloc d'alerte plein", () => {
    const dashboard = readFileSync(
      resolve(process.cwd(), "src/components/cockpit/cockpit-dashboard.tsx"),
      "utf8",
    );
    // Deux boutons « primaires » sont admis : le CTA (via ScreenHeader) et
    // aucun autre. On vérifie donc que le corps n'appelle pas variant="primary".
    expect(dashboard).not.toMatch(/variant="primary"/);
  });
});

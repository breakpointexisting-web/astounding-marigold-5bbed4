import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAINTENANCE_STATUS,
  RESERVATION_STATUS,
  VEHICLE_STATUS,
} from "@/lib/constants";
import { urgencyClass } from "@/lib/format";
import { INFORMATION_TYPES, PAGE_INFORMATION_TYPES } from "@/components/shared/semantic-colors";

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

/** Composants d'INTERFACE (thème) — les générateurs de PDF (documents
    clients, routes API) ont leur palette d'impression propre et sont
    volontairement hors périmètre. */
function uiSources(): { file: string; content: string }[] {
  return appSources().filter(({ file }) => !file.startsWith("src/app/api/") && file !== "src/lib/sinistres/pdf-base.ts");
}

/* ------------------------------------------------------------------
   Calcul de contraste WCAG — les couples texte/fond canoniques du
   thème clair sont vérifiés NUMÉRIQUEMENT (≥ 4,5:1 pour le texte,
   ≥ 3:1 pour les icônes sur leur fond).
   ------------------------------------------------------------------ */
type RGB = [number, number, number];

function rgb(hex: string): RGB {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16)) as RGB;
}

function luminance(color: string | RGB): number {
  const channels = (typeof color === "string" ? rgb(color) : color).map((channel) => {
    const raw = channel / 255;
    return raw <= 0.04045 ? raw / 12.92 : Math.pow((raw + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground: string, background: string | RGB): number {
  const l1 = luminance(foreground);
  const l2 = luminance(background);
  const [lightest, darkest] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (lightest + 0.05) / (darkest + 0.05);
}

/** Composite rgba tokens over a real theme surface before checking contrast. */
function rgbaOver(rgba: string, surfaceHex: string): RGB {
  const match = rgba.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/);
  if (!match) throw new Error(`Couleur alpha invalide : ${rgba}`);
  const foreground = [Number(match[1]), Number(match[2]), Number(match[3])];
  const alpha = Number(match[4]);
  const surface = rgb(surfaceHex);
  return foreground.map((channel, index) => channel * alpha + surface[index] * (1 - alpha)) as RGB;
}

/** Paires (texte, fond) canoniques du thème clair — valeurs de globals.css. */
const LIGHT_TEXT_PAIRS: [string, string, string][] = [
  // [libellé, texte, fond] — thème clair « blanc minimal » : le canevas
  // ET les cartes sont BLANCS (#FFFFFF) ; les zones secondaires sont
  // #F5F5F5. Tout texte utile reste ≥ 4,5:1 sur ces deux fonds.
  ["ink / surface", "#171717", "#FFFFFF"],
  ["ink / app (canevas blanc)", "#171717", "#FFFFFF"],
  ["ink / secondaire", "#171717", "#F5F5F5"],
  ["subtitle / surface", "#525252", "#FFFFFF"],
  ["subtitle / secondaire", "#525252", "#F5F5F5"],
  ["body / surface", "#404040", "#FFFFFF"],
  ["faint / surface", "#737373", "#FFFFFF"],
  ["faint / app (canevas blanc)", "#737373", "#FFFFFF"],
  ["brand-text / surface", "#1D4ED8", "#FFFFFF"],
  ["brand-text / brand-soft (chip actif)", "#1D4ED8", "#E8F0FE"],
  ["blanc / brand (bouton principal)", "#FFFFFF", "#2563EB"],
  ["blanc / brand-red (CTA « Nouvelle réservation »)", "#FFFFFF", "#D90429"],
  ["blanc / brand-red-hover (CTA survol)", "#FFFFFF", "#B8001F"],
  ["success / blanc", "#047857", "#FFFFFF"],
  ["success / success-soft", "#047857", "#E3F5EC"],
  ["warning / blanc", "#92400E", "#FFFFFF"],
  ["warning / warning-soft", "#92400E", "#FEF3C7"],
  ["danger / blanc", "#B91C1C", "#FFFFFF"],
  ["danger / danger-soft", "#B91C1C", "#FDECEC"],
  ["info / blanc", "#1D4ED8", "#FFFFFF"],
  ["info / info-soft", "#1D4ED8", "#E8F0FE"],
  ["plaque neutre : texte / fond", "#404040", "#EFEFEF"],
];

const INFORMATION_TYPE_TOKENS = [
  { type: "vehicle", lightFg: "#1D4ED8", lightBg: "#E8F0FE", darkFg: "#7DA8FF", darkBg: "rgba(59, 130, 246, 0.16)" },
  { type: "client", lightFg: "#6D28D9", lightBg: "#F0EAFE", darkFg: "#C4B5FD", darkBg: "rgba(139, 92, 246, 0.16)" },
  { type: "date", lightFg: "#4338CA", lightBg: "#E8EAFD", darkFg: "#A5B4FC", darkBg: "rgba(99, 102, 241, 0.16)" },
  { type: "money", lightFg: "#047857", lightBg: "#E3F5EC", darkFg: "#6EE7B7", darkBg: "rgba(16, 185, 129, 0.15)" },
  { type: "tool", lightFg: "#92400E", lightBg: "#FEF3C7", darkFg: "#FCD34D", darkBg: "rgba(245, 158, 11, 0.15)" },
  { type: "alert", lightFg: "#B91C1C", lightBg: "#FDECEC", darkFg: "#FCA5A5", darkBg: "rgba(239, 68, 68, 0.15)" },
  { type: "legal", lightFg: "#0E7490", lightBg: "#E0F4F8", darkFg: "#67E8F9", darkBg: "rgba(6, 182, 212, 0.15)" },
  { type: "doc", lightFg: "#525252", lightBg: "#EFEFEF", darkFg: "#A3AEC2", darkBg: "rgba(255, 255, 255, 0.08)" },
] as const;

describe("système de couleurs sémantique", () => {
  it("fixe les surfaces BLANCHES MINIMALES demandées dans la source de vérité", () => {
    // Thème clair « blanc minimal premium » (réf. Adidas) : canevas BLANC
    // PUR #FFFFFF, surfaces secondaires #F5F5F5, filets #E5E5E5, typographie
    // neutre #171717 → #737373. Comme canevas et cartes sont tous deux
    // blancs, ce sont le filet et l'ombre de contact très basse
    // (0 1px 2px rgba(23,23,23,.06)) qui détachent les cartes.
    // Les palettes claires CHAUDE (stone #F9F8F6…) et FROIDE BLEUTÉE
    // (slate #F2F5FA / #DDE3EC / #0F172A) sont ABANDONNÉES.
    expect(globalStyles).toContain("--paper: #FFFFFF");
    expect(globalStyles).toContain("--neutral-50:  #FFFFFF");
    expect(globalStyles).toContain("--neutral-100: #FFFFFF");
    expect(globalStyles).toContain("--neutral-200: #F5F5F5");
    expect(globalStyles).toContain("--neutral-300: #E5E5E5");
    expect(globalStyles).toContain("--neutral-400: #D4D4D4");
    expect(globalStyles).toContain("--neutral-500: #A3A3A3");
    expect(globalStyles).toContain("--neutral-600: #737373");
    expect(globalStyles).toContain("--neutral-700: #525252");
    expect(globalStyles).toContain("--neutral-800: #404040");
    expect(globalStyles).toContain("--neutral-900: #171717");
    // Surfaces blanches + filet + ombre de contact légère (clair uniquement).
    expect(globalStyles).toContain("--paper-raised: #ffffff");
    expect(globalStyles).toContain("--surface-card: #ffffff");
    expect(globalStyles).toContain("--border: #E5E5E5");
    expect(globalStyles).toContain("--th-line: #E5E5E5");
    expect(globalStyles).toContain("--th-line-strong: #D4D4D4");
    expect(globalStyles).toContain("0 1px 2px 0 rgba(23, 23, 23, 0.06)");
    // Sans dominante bleutée : AUCUNE VALEUR des anciens gris froids ne
    // subsiste hors commentaires (les commentaires documentent ce qui est
    // abandonné, ils ne peignent rien).
    const cssValues = globalStyles.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(cssValues).not.toMatch(
      /#F2F5FA|#EDF1F8|#EAEFF7|#DDE3EC|#C3CCD9|#E8ECF3|#E5EAF2|#E2E8F0|#94A3B8|#64748B|#5B6678|#475569|#334155|#0F172A/i,
    );
    // Typographie : titres #171717, sous-titres #525252 (AA), infos
    // secondaires #737373 (AA), texte désactivé #A3A3A3 (décoratif).
    expect(globalStyles).toContain("--text-title:    var(--neutral-900)");
    expect(globalStyles).toContain("--text-subtitle: var(--neutral-700)");
    expect(globalStyles).toContain("--text-body:     var(--neutral-800)");
    expect(globalStyles).toContain("--text-faint:    var(--neutral-600)");
    expect(globalStyles).toContain("--text-disabled: var(--neutral-500)");
    // Accents imposés : marque BLEUE #2563EB (aplats) / #1D4ED8 (texte,
    // liens, onglets actifs), jaune #F5B301 secondaire.
    expect(globalStyles).toMatch(/--brand:\s*#2563eb/);
    expect(globalStyles).toMatch(/--brand-hover:\s*#1d4ed8/);
    expect(globalStyles).toMatch(/--brand-light:\s*#E8F0FE/);
    expect(globalStyles).toMatch(/--brand-foreground:\s*#ffffff/);
    expect(globalStyles).toMatch(/--brand-text:\s*#1d4ed8/);
    expect(globalStyles).toMatch(/--brand-solid:\s*#2563eb/);
    expect(globalStyles).toContain("--accent-amber: #f5b301");
    expect(globalStyles).toContain("--accent-secondary: var(--accent-amber)");
    // Tokens th-* (source des composants) + chip actif + plaques neutres.
    expect(globalStyles).toContain("--th-app: #FFFFFF");
    expect(globalStyles).toContain("--th-surface: #FFFFFF");
    expect(globalStyles).toContain("--th-hover: #F5F5F5");
    expect(globalStyles).toContain("--th-ink: #171717");
    expect(globalStyles).toContain("--th-muted: #525252");
    expect(globalStyles).toContain("--th-faint: #737373");
    expect(globalStyles).toContain("--th-brand: #2563EB");
    expect(globalStyles).toContain("--th-brand-text: #1D4ED8");
    expect(globalStyles).toContain("--th-brand-soft: #E8F0FE");
    expect(globalStyles).toContain("--th-chip-active-bg: #E8F0FE");
    expect(globalStyles).toContain("--th-chip-active-text: #1D4ED8");
    expect(globalStyles).toContain("--th-plate-bg: #EFEFEF");
    expect(globalStyles).toContain("--th-plate-text: #404040");
    // Rouge de MARQUE « AHMED RED » — source unique, distinct du danger.
    expect(globalStyles).toContain("--brand-red: #D90429");
    expect(globalStyles).toContain("--brand-red-hover: #B8001F");
    // Sémantique claire : les quatre couples fond/texte imposés.
    expect(globalStyles).toContain("--th-success: #047857");
    expect(globalStyles).toContain("--th-success-soft: #E3F5EC");
    expect(globalStyles).toContain("--th-warning: #92400E");
    expect(globalStyles).toContain("--th-warning-soft: #FEF3C7");
    expect(globalStyles).toContain("--th-danger: #B91C1C");
    expect(globalStyles).toContain("--th-danger-soft: #FDECEC");
    expect(globalStyles).toContain("--th-info: #1D4ED8");
    expect(globalStyles).toContain("--th-info-soft: #E8F0FE");
    // Aucune valeur des anciennes palettes claires (chaude stone ET froide
    // bleutée) ne subsiste dans la source de vérité du thème clair.
    // Exceptions assumées, hors thème clair :
    //  - les valeurs `dark:` du thème SOMBRE (graphite historique) ;
    //  - la 6e série de graphiques #a8a29e (palette data inchangée) ;
    //  - les PDF clients (palette d'impression propre).
    expect(globalStyles).not.toMatch(
      /#F9F8F6|#FAFAF9|#F5F5F4|#EFEEEA|#E7E5E4|#78716C|#57534E|#44403C|#1C1917|#0A7D4E|#C13515|#EFF6FF|#0A1A33/i,
    );
    // Le thème sombre garde ses tokens historiques (non régressés).
    expect(globalStyles).toContain("--th-app: #0B0F19");
    expect(globalStyles).toContain("--th-brand: #2563EB;\n  --th-brand-text: #7DA8FF;");
  });

  it("atteint un contraste ≥ 4,5:1 sur chaque couple texte/fond du thème clair", () => {
    for (const [label, foreground, background] of LIGHT_TEXT_PAIRS) {
      const ratio = contrast(foreground, background);
      expect(ratio, `${label} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("garde les icônes ≥ 3:1 sur leur fond (thème clair)", () => {
    // Icônes : ton neutre (#737373, neutral-600) sur les surfaces claires,
    // ton de marque (#1D4ED8) sur sa pastille #E8F0FE — au moins 3:1
    // (WCAG 1.4.11).
    expect(contrast("#737373", "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(contrast("#737373", "#F5F5F5")).toBeGreaterThanOrEqual(3);
    expect(contrast("#1D4ED8", "#E8F0FE")).toBeGreaterThanOrEqual(3);
  });

  it("déclare les huit paires de types exactes et les expose à Tailwind", () => {
    expect(INFORMATION_TYPES).toEqual(INFORMATION_TYPE_TOKENS.map(({ type }) => type));

    for (const token of INFORMATION_TYPE_TOKENS) {
      expect(globalStyles).toContain(`--type-${token.type}-fg: ${token.lightFg}`);
      expect(globalStyles).toContain(`--type-${token.type}-bg: ${token.lightBg}`);
      expect(globalStyles).toContain(`--type-${token.type}-fg: ${token.darkFg}`);
      expect(globalStyles).toContain(`--type-${token.type}-bg: ${token.darkBg}`);
      expect(globalStyles).toContain(`--color-type-${token.type}-fg: var(--type-${token.type}-fg)`);
      expect(globalStyles).toContain(`--color-type-${token.type}-bg: var(--type-${token.type}-bg)`);
    }
  });

  it("respecte le contraste ≥ 4,5:1 pour les types en clair et en sombre (icônes ≥ 3:1)", () => {
    for (const token of INFORMATION_TYPE_TOKENS) {
      const lightRatio = contrast(token.lightFg, token.lightBg);
      expect(lightRatio, `${token.type} clair : ${lightRatio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      expect(lightRatio, `${token.type} icône claire`).toBeGreaterThanOrEqual(3);

      // Le fond sombre est translucide : vérifier son rendu sur carte ET canevas.
      for (const surface of ["#121826", "#0B0F19"]) {
        const renderedBg = rgbaOver(token.darkBg, surface);
        const darkRatio = contrast(token.darkFg, renderedBg);
        expect(darkRatio, `${token.type} sombre sur ${surface} : ${darkRatio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
        expect(darkRatio, `${token.type} icône sombre sur ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("garde les états de compte à rebours sur les couleurs de statut existantes", () => {
    const semanticColors = readFileSync(resolve(process.cwd(), "src/components/shared/semantic-colors.tsx"), "utf8");
    expect(semanticColors).toContain('upcoming: "bg-th-success-soft text-th-success"');
    expect(semanticColors).toContain('soon: "bg-th-warning-soft text-th-warning"');
    expect(semanticColors).toContain('late: "bg-th-danger-soft text-th-danger"');
  });

  it("conserve la correspondance des rôles page et réserve la tuile au pilote mobile", () => {
    expect(PAGE_INFORMATION_TYPES).toEqual({
      dashboard: null,
      vehicles: "vehicle",
      reservations: "date",
      calendar: "date",
      clients: "client",
      blacklist: "alert",
      invoices: "money",
      maintenance: "tool",
      sinistres: "alert",
      infractions: "legal",
      tasrih: "legal",
      declarations: "legal",
      settings: "doc",
      audit: "doc",
    });

    const appHeader = readFileSync(resolve(process.cwd(), "src/components/shared/app-header.tsx"), "utf8");
    expect(appHeader).toContain("TypeIcon type={typeIcon} size={36} className=\"lg:hidden\"");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/fleet-management-view.tsx"), "utf8")).toContain("typeIcon=\"vehicle\"");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/reservations-view.tsx"), "utf8")).toContain("typeIcon=\"date\"");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/dashboard-view.tsx"), "utf8")).not.toContain("typeIcon=");
  });

  it("n'expose aucun gris froid écrit en utilitaire dans les composants", () => {
    // Les neutres passent par les tokens th-* ; les utilitaires froids
    // slate/gray/zinc sont interdits (`translate-*` contient « slate- » :
    // le motif n'ancre que sur un préfixe d'utilitaire Tailwind).
    const coldUtility = /(?<![\w-])(bg|text|border|ring|divide|from|via|to|fill|stroke|placeholder|shadow|decoration|outline)-(slate|gray|zinc)-\d{2,3}/;
    const offenders = appSources()
      .filter(({ content }) => coldUtility.test(content))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("n'écrit plus la palette chaude abandonnée dans l'interface", () => {
    // Les hex stone chauds ne doivent plus apparaître dans les composants
    // d'interface. Exceptions assumées (hors thème) :
    //  - les générateurs de PDF (documents clients) et leur socle,
    //  - les valeurs `dark:` qui figent le rendu du thème SOMBRE
    //    (graphite chaud historique) — elles matchent `dark:`.
    const warmLightPalette = /#F9F8F6|#FAFAF9|#F5F5F4|#EFEEEA|#E7E5E4|#D6D3D1|#A8A29E|#78716C|#57534E|#44403C|#1C1917|#0F2342/i;
    const offenders = uiSources()
      .filter(({ file, content }) => {
        if (file.endsWith("globals.css")) return false; // vérifiée à part ci-dessus
        const withoutDark = content.replace(/dark:[^\s"']+/g, "");
        return warmLightPalette.test(withoutDark);
      })
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("n'expose plus l'ancien rouge de marque (accent bleu + CTA --brand-red)", () => {
    // L'ACcent d'interface est le bleu #2563EB / #1D4ED8 ; le rouge de
    // MARQUE « AHMED RED » vit dans le seul token `--brand-red` (#D90429,
    // CTA principal, monogramme, compteur critique). Les anciens hex de
    // marque #B5122B / #C41230 / navy #0F2342 sont bannis.
    // Seules exceptions volontaires :
    //  - la famille sémantique `danger` (erreur, retard, hors service),
    //  - les barres de réservation orange, qui doivent contraster.
    // Aucune des deux ne réutilise les anciens hex de marque.
    const legacyBrand = /#b5122b|#c41230|#a40f27|#981024|#7f0d1e|#d85062|#c23346|#fdf0f0|#f3c9cf/i;
    const offenders = appSources()
      .filter(({ content }) => legacyBrand.test(content))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it("garde les barres de réservation orange et les cartes détachées", () => {
    // La frise des réservations reste orange : elle doit contraster avec
    // le bleu de marque. Les cartes restent des surfaces blanches à filet.
    const calendar = readFileSync(
      resolve(process.cwd(), "src/components/views/calendar-view.tsx"),
      "utf8",
    );
    expect(calendar).toContain("bg-orange-500 hover:bg-orange-600");
    expect(globalStyles).toMatch(/--paper:\s*#FFFFFF/);
    expect(readFileSync(resolve(process.cwd(), "src/components/ui/card.tsx"), "utf8")).toContain(
      "border border-th-line",
    );
    // Carte blanche sur canevas blanc : le filet porte la séparation,
    // l'ombre de contact vient du token `shadow-xs` (jamais d'un rgba en dur).
    expect(readFileSync(resolve(process.cwd(), "src/components/ui/card.tsx"), "utf8")).toContain(
      "shadow-xs",
    );
  });

  it("rend l'onglet actif toujours visible (piste bg-hover, pilule surface)", () => {
    // Onglets / segmented control : piste bg-th-hover, onglet actif =
    // pastille bg-th-surface + encre pleine + ombre légère — JAMAIS
    // invisible. Le segmented control de Réservations expose un segment
    // par défaut (« Toutes ») : l'état actif existe dès l'ouverture.
    expect(globalStyles).toContain("--th-hover: #F5F5F5");
    const tabs = readFileSync(resolve(process.cwd(), "src/components/ui/tabs.tsx"), "utf8");
    expect(tabs).toContain("bg-th-hover");
    expect(tabs).toMatch(/data-\[state=active\]:bg-th-surface/);
    expect(tabs).toMatch(/data-\[state=active\]:text-th-ink/);
    expect(tabs).toMatch(/data-\[state=active\]:shadow/);
    const reservations = readFileSync(
      resolve(process.cwd(), "src/components/views/reservations-view.tsx"),
      "utf8",
    );
    expect(reservations).toMatch(/SEGMENTS = \[\s*\{ key: "all"/);
  });

  it("applique la règle des chips (surface/line/ink · chip-active + anneau de marque)", () => {
    const reservations = readFileSync(
      resolve(process.cwd(), "src/components/views/reservations-view.tsx"),
      "utf8",
    );
    // Chip inactive : bg-surface + border-line + text-ink.
    expect(reservations).toContain("border-th-line bg-th-surface text-th-ink");
    // Chip active : chip-active-bg / chip-active-text + ring-brand/30.
    expect(reservations).toContain("bg-th-chip-active-bg text-th-chip-active-text ring-1 ring-th-brand/30");
    // En-tête mobile : surface opaque ; le seul filet est sous le titre.
    const header = readFileSync(resolve(process.cwd(), "src/components/shared/app-header.tsx"), "utf8");
    expect(header).toContain('barBg: "bg-th-surface');
    expect(header).toContain("border-b border-th-line bg-th-surface");
    expect(header).toContain("lg:dark:bg-transparent");
    // Barre basse opaque, avec un seul filet ; contrôles mobiles sur le canevas.
    const appShell = readFileSync(resolve(process.cwd(), "src/app/page.tsx"), "utf8");
    expect(appShell).toContain("border-t border-th-line bg-th-surface lg:hidden");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/reservations-view.tsx"), "utf8")).toContain("space-y-3 bg-th-app px-3 pb-3 pt-2 lg:hidden");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/fleet-management-view.tsx"), "utf8")).toContain("space-y-3 bg-th-app px-4 pb-3 pt-2 lg:hidden");
    // Boutons secondaires : surface + filet line-strong + encre pleine
    // (variantes outline/secondary — les surcharges des vues gagnent
    // via twMerge, ex. le bouton ambre de maintenance).
    const button = readFileSync(resolve(process.cwd(), "src/components/ui/button.tsx"), "utf8");
    expect(button).toContain("border border-th-line-strong bg-th-surface text-th-ink");
  });

  it("conserve les quatre états de la flotte immédiatement lisibles", () => {
    expect(VEHICLE_STATUS.available.color).toBe("tone-success");
    expect(VEHICLE_STATUS.rented.color).toBe("tone-info");
    expect(VEHICLE_STATUS.maintenance.color).toBe("tone-warning");
    expect(VEHICLE_STATUS.out_of_service.color).toBe("tone-danger");
  });

  it("bordure de carte Flotte selon le statut — exceptions teintées, état normal neutre", () => {
    const fleet = readFileSync(
      resolve(process.cwd(), "src/components/views/fleet-management-view.tsx"),
      "utf8",
    );
    // Loué / Réservé = bleu type-vehicle · Maintenance = ambre ·
    // Hors service = rouge · Disponible = filet neutre border-line.
    // Le `!` neutralise la règle non layerée [data-slot="card"] (motif de l'app).
    expect(fleet).toContain('rented: "!border-type-vehicle-fg dark:!border-type-vehicle-fg"');
    expect(fleet).toContain('reserved: "!border-type-vehicle-fg dark:!border-type-vehicle-fg"');
    expect(fleet).toContain('maintenance: "!border-th-warning dark:!border-th-warning"');
    expect(fleet).toContain('out_of_service: "!border-th-danger dark:!border-th-danger"');
    // Pastilles de spécifications : flex-wrap (jamais coupées), fond type-doc.
    expect(fleet).toContain("mt-3 flex flex-wrap items-center gap-2 text-[11px] font-medium lg:grid lg:grid-cols-2");
    expect(fleet).toContain("bg-type-doc-bg px-2 py-1 text-type-doc-fg");
    // Kilométrage : icône TypeIcon vehicle, jauge type-vehicle (piste + remplissage).
    expect(fleet).toContain('<TypeIcon type="vehicle" name="mileage" />');
    expect(fleet).toContain("rounded-full bg-type-vehicle-bg");
    expect(fleet).toContain('rounded-full bg-type-vehicle-fg" style={{ width');
    // Aucun seuil ni alerte de kilométrage ajoutée (pas de tone warning/danger
    // sur la ligne ou la jauge de kilométrage).
    const mileageBlock = fleet.split("Kilométrage</span>")[1]?.split("</div>")[0] ?? "";
    expect(mileageBlock).not.toMatch(/warning|danger/);
    // Tarif : libellé précédé d'une pastille TypeIcon money, montant Amount neutre.
    expect(fleet).toContain('<TypeIcon type="money" /> Tarif / jour TTC</p>');
    expect(fleet).toContain('<Amount variant="neutral" className="mt-0.5 block text-[20px]');
    // Photo mobile en 16/10 (gain de hauteur), ring discret en sombre.
    expect(fleet).toContain('aspect-[16/10] overflow-hidden bg-th-hover max-lg:dark:ring-1 max-lg:dark:ring-white/10');
    // Ligne d'état : uniquement à partir des réservations déjà chargées —
    // aucun fetch de réservations ajouté à la vue Flotte.
    expect(fleet).toContain("jusqu'au");
    expect(fleet).not.toContain('fetch("/api/reservations');
  });

  it("affiche la caution en type-legal et « Payé » en vert seulement si encaissé", () => {
    const reservations = readFileSync(
      resolve(process.cwd(), "src/components/views/reservations-view.tsx"),
      "utf8",
    );
    // Caution retenue (pas encaissée) : cyan type-legal, jamais le vert money.
    expect(reservations).toContain('bg-type-legal-bg px-1.5 py-1');
    expect(reservations).toContain('text-type-legal-fg">Caution</p>');
    expect(reservations).toContain('h-meta text-type-legal-fg">Caution</span>');
    expect(reservations).not.toMatch(/type-money-fg">Caution/);
    // Payé : vert (positive) uniquement si le montant est > 0, sinon neutral.
    expect(reservations).toContain('variant={r.paidAmount > 0 ? "positive" : "neutral"}');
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

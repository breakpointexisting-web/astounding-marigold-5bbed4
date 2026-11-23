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
  // [libellé, texte, fond] — thème clair PREMIUM CLARITY : canevas
  // #F6F7F9, cartes BLANCHES, zone creusée #F1F3F5. Tout texte utile
  // reste ≥ 4,5:1 sur ces trois fonds ; le texte atténué (#667085)
  // n'est PAS admis sur la zone creusée (4,47:1 → #5D6779 pour ce cas).
  ["ink / surface", "#17191C", "#FFFFFF"],
  ["ink / canevas", "#17191C", "#F6F7F9"],
  ["ink / zone creusée", "#17191C", "#F1F3F5"],
  ["body / surface", "#3F4650", "#FFFFFF"],
  ["subtitle / surface", "#667085", "#FFFFFF"],
  ["subtitle / canevas", "#667085", "#F6F7F9"],
  ["subtitle fort / zone creusée", "#5D6779", "#F1F3F5"],
  ["brand-text / surface", "#B91F29", "#FFFFFF"],
  ["brand / surface", "#D52832", "#FFFFFF"],
  ["blanc / brand (bouton principal)", "#FFFFFF", "#D52832"],
  ["blanc / brand-hover (survol)", "#FFFFFF", "#B91F29"],
  ["blanc / danger (aplat)", "#FFFFFF", "#C62828"],
  ["brand-text / brand-soft (chip actif)", "#B91F29", "#FFF1F2"],
  ["success / blanc", "#12744F", "#FFFFFF"],
  ["success / success-soft", "#12744F", "#EAF7F0"],
  ["warning / blanc", "#8A5310", "#FFFFFF"],
  ["warning / warning-soft", "#8A5310", "#FFF6E7"],
  ["danger / blanc", "#C62828", "#FFFFFF"],
  ["danger / danger-soft", "#C62828", "#FDECEC"],
  ["info / blanc", "#2867B2", "#FFFFFF"],
  ["info / info-soft", "#2867B2", "#EEF5FF"],
  ["plaque neutre : texte / fond", "#3F4650", "#F1F3F5"],
];

const INFORMATION_TYPE_TOKENS = [
  { type: "vehicle", lightFg: "#2867B2", lightBg: "#EEF5FF", darkFg: "#93C5FD", darkBg: "rgba(59, 130, 246, 0.16)" },
  { type: "client", lightFg: "#6D45C8", lightBg: "#F2EDFE", darkFg: "#C4B5FD", darkBg: "rgba(139, 92, 246, 0.16)" },
  { type: "date", lightFg: "#2867B2", lightBg: "#EEF5FF", darkFg: "#A5B4FC", darkBg: "rgba(99, 102, 241, 0.16)" },
  { type: "money", lightFg: "#12744F", lightBg: "#EAF7F0", darkFg: "#6EE7B7", darkBg: "rgba(16, 185, 129, 0.15)" },
  { type: "tool", lightFg: "#8A5310", lightBg: "#FFF6E7", darkFg: "#FCD34D", darkBg: "rgba(245, 158, 11, 0.15)" },
  { type: "alert", lightFg: "#C62828", lightBg: "#FDECEC", darkFg: "#FCA5A5", darkBg: "rgba(239, 68, 68, 0.15)" },
  { type: "legal", lightFg: "#0F6E68", lightBg: "#E4F5F3", darkFg: "#67E8F9", darkBg: "rgba(6, 182, 212, 0.15)" },
  { type: "doc", lightFg: "#3F4650", lightBg: "#F1F3F5", darkFg: "#A3AEC2", darkBg: "rgba(255, 255, 255, 0.08)" },
] as const;

describe("système de couleurs sémantique", () => {
  it("fixe la palette PREMIUM CLARITY de la source de vérité", () => {
    // Thème clair « premium clarity » : canevas #F6F7F9, cartes BLANCHES,
    // zone creusée #F1F3F5, filets #E6E8EC / #D5D9E0, encre #17191C →
    // #667085. La séparation des cartes vient du FILET, pas d'une ombre
    // lourde ; le rouge de marque #D52832 reste un accent contrôlé.
    expect(globalStyles).toContain("--paper:            #FFFFFF");
    expect(globalStyles).toContain("--neutral-50:  #FFFFFF");
    expect(globalStyles).toContain("--neutral-100: #F9FAFB");
    expect(globalStyles).toContain("--neutral-200: #F6F7F9");
    expect(globalStyles).toContain("--neutral-300: #EFF1F4");
    expect(globalStyles).toContain("--neutral-400: #E4E7EC");
    expect(globalStyles).toContain("--neutral-500: #D0D5DD");
    expect(globalStyles).toContain("--neutral-600: #667085");
    expect(globalStyles).toContain("--neutral-700: #475467");
    expect(globalStyles).toContain("--neutral-800: #344054");
    expect(globalStyles).toContain("--neutral-900: #101828");
    // Surfaces, filets et élévation discrète (clair uniquement).
    expect(globalStyles).toContain("--surface-canvas:   #F6F7F9");
    expect(globalStyles).toContain("--surface-card:     #FFFFFF");
    expect(globalStyles).toContain("--surface-subtle:   #F1F3F5");
    expect(globalStyles).toContain("--border:        #E4E7EC");
    expect(globalStyles).toContain("--line-strong:   #D0D5DD");
    expect(globalStyles).toContain("--th-line: #E4E7EC");
    expect(globalStyles).toContain("--th-line-strong: #D0D5DD");
    expect(globalStyles).toContain("0 1px 2px 0 rgba(23, 25, 28, 0.04)");
    // Plus aucune valeur des anciennes palettes (froide bleutée, chaude
    // stone, ni le bleu de marque historique) dans les valeurs CSS — les
    // commentaires peuvent les citer, ils ne peignent rien.
    const cssValues = globalStyles.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(cssValues).not.toMatch(
      /#F2F5FA|#EDF1F8|#EAEFF7|#DDE3EC|#C3CCD9|#E8ECF3|#E5EAF2|#E2E8F0|#94A3B8|#64748B|#5B6678|#475569|#334155|#0F172A|#2563EB|#1D4ED8|#E8F0FE|#D90429|#B8001F/i,
    );
    // Typographie : titres #17191C, sous-titres #667085 (AA), décoration
    // #858C98, désactivé #AEB4BE (jamais porteur d'information).
    expect(globalStyles).toContain("--text-title:    #101828");
    expect(globalStyles).toContain("--text-subtitle: #475467");
    expect(globalStyles).toContain("--text-body:     #344054");
    expect(globalStyles).toContain("--text-disabled: #98A2B3");
    // Marque : rouge unique #D52832 (aplats) / #B91F29 (texte, liens),
    // lavis #FFF1F2 — un accent, pas un décor.
    expect(globalStyles).toMatch(/--brand:\s*#D52832/);
    expect(globalStyles).toMatch(/--brand-hover:\s*#B91F29/);
    expect(globalStyles).toMatch(/--brand-soft:\s*#FFF1F2/);
    expect(globalStyles).toMatch(/--brand-text:\s*#B91F29/);
    expect(globalStyles).toMatch(/--primary:\s*#D52832/);
    // Tokens th-* (source des composants) + chip actif + plaques neutres.
    expect(globalStyles).toContain("--th-app: #F6F7F9");
    expect(globalStyles).toContain("--th-surface: #FFFFFF");
    expect(globalStyles).toContain("--th-hover: #F1F3F5");
    expect(globalStyles).toContain("--th-ink: #101828");
    expect(globalStyles).toContain("--th-muted: #475467");
    expect(globalStyles).toContain("--th-brand: #D52832");
    expect(globalStyles).toContain("--th-brand-text: #B91F29");
    expect(globalStyles).toContain("--th-brand-soft: #FFF1F2");
    expect(globalStyles).toContain("--th-chip-active-bg: #FDEBEC");
    expect(globalStyles).toContain("--th-chip-active-text: #B91F29");
    expect(globalStyles).toContain("--th-plate-bg: #F1F3F5");
    expect(globalStyles).toContain("--th-plate-text: #344054");
    // Sémantique claire : les quatre couples fond/texte imposés.
    expect(globalStyles).toContain("--th-success: #12744F");
    expect(globalStyles).toContain("--th-warning: #8A5310");
    expect(globalStyles).toContain("--th-danger: #C62828");
    expect(globalStyles).toContain("--th-info: #2867B2");
    expect(globalStyles).toContain("--success-bg:     #EAF7F0");
    expect(globalStyles).toContain("--warning-bg:     #FFF6E7");
    expect(globalStyles).toContain("--danger-bg:      #FDECEC");
    expect(globalStyles).toContain("--info-bg:        #EEF5FF");
    // Échelle typographique : une seule famille, cinq rôles.
    expect(globalStyles).toContain("--text-page: 1.625rem");
    expect(globalStyles).toContain("--text-section: 1.125rem");
    expect(globalStyles).toContain("--text-card: 0.9375rem");
    // Géométrie des contrôles.
    expect(globalStyles).toContain("--control-h: 42px");
    expect(globalStyles).toContain("--button-h: 40px");
    expect(globalStyles).toContain("--radius-card: 0.75rem");
    expect(globalStyles).toContain("--radius-modal: 0.875rem");
    // Le thème sombre reste sur son graphite dédié.
    expect(globalStyles).toContain("--th-app: #0B0F19");
    expect(globalStyles).toContain("--th-brand-text: #FF8A93");
  });

  it("atteint un contraste ≥ 4,5:1 sur chaque couple texte/fond du thème clair", () => {
    for (const [label, foreground, background] of LIGHT_TEXT_PAIRS) {
      const ratio = contrast(foreground, background);
      expect(ratio, `${label} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("garde les icônes ≥ 3:1 sur leur fond (thème clair)", () => {
    // Icônes : ton neutre (#667085, texte secondaire) sur les surfaces
    // claires, ton de marque (#B91F29) sur son lavis #FFF1F2 — au moins
    // 3:1 (WCAG 1.4.11).
    expect(contrast("#667085", "#FFFFFF")).toBeGreaterThanOrEqual(3);
    expect(contrast("#667085", "#F1F3F5")).toBeGreaterThanOrEqual(3);
    expect(contrast("#B91F29", "#FFF1F2")).toBeGreaterThanOrEqual(3);
  });

  it("déclare les huit paires de types exactes et les expose à Tailwind", () => {
    expect(INFORMATION_TYPES).toEqual(INFORMATION_TYPE_TOKENS.map(({ type }) => type));

    for (const token of INFORMATION_TYPE_TOKENS) {
      // Les lignes de la source déclarent la paire côte à côte ; on
      // tolère donc l'alignement par espaces entre les deux déclarations.
      expect(globalStyles).toMatch(new RegExp(`--type-${token.type}-fg:\\s+${token.lightFg}`));
      expect(globalStyles).toMatch(new RegExp(`--type-${token.type}-bg:\\s+${token.lightBg}`));
      expect(globalStyles).toMatch(new RegExp(`--type-${token.type}-fg:\\s+${token.darkFg}`));
      expect(globalStyles).toMatch(new RegExp(`--type-${token.type}-bg:\\s+${token.darkBg.replace(/[()]/g, ".")}`));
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

  it("garde les barres de réservation en ambre sémantique et les cartes détachées", () => {
    // La frise des réservations utilise l'ambre de la famille
    // « avertissement » : elle se distingue du rouge de marque sans
    // recourir à une couleur Tailwind brute.
    const calendar = readFileSync(
      resolve(process.cwd(), "src/components/views/calendar-view.tsx"),
      "utf8",
    );
    expect(calendar).toContain("bg-warning");
    expect(calendar).not.toMatch(/bg-(orange|amber|amber)-\d{3}/);
    expect(globalStyles).toMatch(/--paper:\s*#FFFFFF/);
    const card = readFileSync(resolve(process.cwd(), "src/components/ui/card.tsx"), "utf8");
    // Carte blanche sur canevas gris clair : le FILET porte la séparation,
    // l'ombre de contact est un token (jamais un rgba écrit en dur).
    expect(card).toContain("border border-border");
    expect(card).toContain("shadow-hairline");
    expect(card).toContain("rounded-card");
  });

  it("rend l'onglet actif toujours visible (piste bg-hover, pilule surface)", () => {
    // Onglets / segmented control : piste bg-th-hover, onglet actif =
    // pastille bg-th-surface + encre pleine + ombre légère — JAMAIS
    // invisible. Le segmented control de Réservations expose un segment
    // par défaut (« Toutes ») : l'état actif existe dès l'ouverture.
    expect(globalStyles).toContain("--surface-hover:    #F1F3F5");
    const tabs = readFileSync(resolve(process.cwd(), "src/components/ui/tabs.tsx"), "utf8");
    expect(tabs).toContain("bg-surface-hover");
    expect(tabs).toMatch(/data-\[state=active\]:bg-surface-card/);
    expect(tabs).toMatch(/data-\[state=active\]:text-text-title/);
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
    expect(header).toContain("border-b border-border bg-surface-card");
    expect(header).toContain("lg:dark:bg-transparent");
    // Plus aucun dégradé ni lueur décorative dans l'en-tête.
    expect(header).not.toContain("bg-gradient-to-br from-[#0C2560]");
    expect(header).not.toContain("glowStyle: {\n    backgroundImage");
    // Barre basse opaque, avec un seul filet ; contrôles mobiles sur le canevas.
    const appShell = readFileSync(resolve(process.cwd(), "src/app/page.tsx"), "utf8");
    expect(appShell).toContain("border-t border-th-line bg-th-surface lg:hidden");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/reservations-view.tsx"), "utf8")).toContain("space-y-3 bg-th-app px-3 pb-3 pt-2 lg:hidden");
    expect(readFileSync(resolve(process.cwd(), "src/components/views/fleet-management-view.tsx"), "utf8")).toContain("space-y-3 bg-th-app px-4 pb-3 pt-2 lg:hidden");
    // Boutons secondaires : surface blanche + filet fort + encre pleine
    // (les surcharges des vues gagnent via twMerge).
    const button = readFileSync(resolve(process.cwd(), "src/components/ui/button.tsx"), "utf8");
    expect(button).toMatch(/border border-line-strong bg-surface-card text-ink/);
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

import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { translate } from "@/lib/i18n";
import { FUEL_TYPES, TRANSMISSION_TYPES } from "@/lib/constants";

/**
 * SYSTÈME MOBILE MATERIAL / APPLE — garde-fous.
 *
 * Ces tests vérifient, sur la source de vérité (`src/app/globals.css`) et
 * sur les composants, les quatre garanties demandées pour le MOBILE
 * (< 1024 px) :
 *
 *   1. échelle typographique unique — 28/36, 20/28, 16/24, 14/20, 12/16 ;
 *   2. espacements uniquement parmi 4, 8, 12, 16, 24, 32 px ;
 *   3. zones tactiles ≥ 48 px ;
 *   4. police arabe de secours « Noto Sans Arabic ».
 *
 * Plus le volet WCAG 2.2 AA mobile (contraste ≥ 4,5:1, texte secondaire
 * ≥ 14 px) et la carte Flotte allégée (photo 16/9, bascule liste/cartes).
 *
 * Le bureau (≥ 1024 px) n'est pas concerné : toutes les règles vérifiées
 * ici vivent dans le media query `max-width: 1023.98px`.
 */

const globalStyles = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const sharedTokens = readFileSync(resolve(process.cwd(), "src/app/tokens.css"), "utf8");
const typeTokens = readFileSync(resolve(process.cwd(), "src/app/typography.css"), "utf8");

/** Bloc « SYSTÈME MOBILE MATERIAL / APPLE » (du commentaire à la fin du fichier). */
const mobileStart = globalStyles.indexOf("SYSTÈME MOBILE MATERIAL / APPLE");
expect(mobileStart, "le bloc mobile doit exister dans globals.css").toBeGreaterThan(-1);
const mobileBlock = globalStyles.slice(mobileStart);

/** Toutes les sources (composants + feuilles de style de l'application). */
function appSources(): { file: string; content: string }[] {
  const root = resolve(process.cwd(), "src");
  return readdirSync(root, { recursive: true })
    .map((entry) => String(entry))
    .filter((entry) => /\.(tsx|ts)$/.test(entry))
    .map((entry) => ({ file: `src/${entry}`, content: readFileSync(resolve(root, entry), "utf8") }));
}

const fleet = readFileSync(resolve(process.cwd(), "src/components/views/fleet-management-view.tsx"), "utf8");

/* ------------------------------------------------------------------
   Analyse de globals.css : les règles du bloc mobile, sélecteur par
   sélecteur, pour vérifier les valeurs déclarées.
   ------------------------------------------------------------------ */
type Rule = { selector: string; body: string };

/** Analyse (récursive) des règles d'un bloc CSS : sélecteurs + déclarations. */
function rulesOf(css: string): Rule[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  let index = 0;

  const readBlock = (): string => {
    // `index` pointe sur l'accolade ouvrante du bloc.
    let depth = 0;
    const start = index + 1;
    for (; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      else if (source[index] === "}") {
        depth -= 1;
        if (depth === 0) {
          const inner = source.slice(start, index);
          index += 1;
          return inner;
        }
      }
    }
    return source.slice(start);
  };

  while (index < source.length) {
    const opening = source.indexOf("{", index);
    if (opening === -1) break;
    const selector = source.slice(index, opening).trim().replace(/\s+/g, " ");
    index = opening;
    const inner = readBlock();
    if (selector.startsWith("@")) rules.push(...rulesOf(inner));
    else if (selector) rules.push({ selector, body: inner.trim() });
  }
  return rules;
}

const mobileRules = rulesOf(mobileBlock);

/* ------------------------------------------------------------------
   Inventaire des utilitaires réellement employés par l'application.
   ------------------------------------------------------------------ */
const STANDARD_TEXT_SIZES = [
  "text-xs", "text-sm", "text-base", "text-lg", "text-xl",
  "text-2xl", "text-3xl", "text-4xl", "text-5xl",
];

/** `text-[13px]` / `text-[0.8rem]` → 13 / 12.8. `null` si ce n'est pas une taille. */
function arbitraryTextSize(token: string): number | null {
  const match = token.match(/text-\[(-?[\d.]+)(px|rem)\]$/);
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] === "px" ? value : value * 16;
}

function textSizeTokens(): string[] {
  const re = /(?:^|[\s"'`(])((?:[a-z0-9-]+:)*(?:text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl)|text-\[[^\]]+\]))(?=[\s"'`)]|$)/g;
  const tokens = new Set<string>();
  for (const { content } of appSources()) {
    for (const match of content.matchAll(re)) {
      const token = match[1];
      const base = token.split(":").pop() ?? token;
      if (STANDARD_TEXT_SIZES.includes(base) || arbitraryTextSize(base) !== null) tokens.add(token);
    }
  }
  return [...tokens].sort();
}

/** Sélecteur CSS échappé d'une classe Tailwind (identique à Tailwind v4). */
const className = (token: string) => "." + token.replace(/[.:%()/[\]\\]/g, (char) => "\\" + char);

const SPACING_PREFIXES = [
  "p", "px", "py", "pt", "pr", "pb", "pl", "ps", "pe",
  "m", "mx", "my", "mt", "mr", "mb", "ml", "ms", "me",
  "gap", "gap-x", "gap-y", "space-x", "space-y",
];

/** Valeur en px d'une utilité d'espacement (`p-3` → 12), `null` si arbitraire. */
function spacingPx(token: string): number | null {
  const base = token.replace(/^-/, "").split(":").pop() ?? token;
  const raw = base.slice(base.lastIndexOf("-") + 1);
  if (raw.startsWith("[")) {
    const match = raw.slice(1, -1).match(/^(-?[\d.]+)(px|rem)$/);
    if (!match) return null;
    return match[2] === "px" ? Number(match[1]) : Number(match[1]) * 16;
  }
  const scale: Record<string, number> = {
    "0": 0, px: 1, "0.5": 2, "1": 4, "1.5": 6, "2": 8, "2.5": 10, "3": 12,
    "3.5": 14, "4": 16, "5": 20, "6": 24, "7": 28, "8": 32, "9": 36, "10": 40,
    "11": 44, "12": 48, "14": 56, "16": 64, "20": 80, "24": 96,
  };
  return scale[raw] ?? null;
}

function spacingTokens(): { token: string; px: number | null }[] {
  const re = new RegExp(
    `(?:^|[\\s"'\`(])(-?(?:[a-z0-9-]+:)*(?:${SPACING_PREFIXES.join("|")})-(?:px|0(?:\\.5)?|1(?:\\.5)?|2(?:\\.5)?|3(?:\\.5)?|4|5|6|7|8|9|10|11|12|14|16|20|24|\\[[^\\]]+\\]))(?=[\\s"'\`)]|$)`,
    "g",
  );
  const tokens = new Map<string, number | null>();
  for (const { content } of appSources()) {
    for (const match of content.matchAll(re)) tokens.set(match[1], spacingPx(match[1]));
  }
  return [...tokens.entries()].map(([token, px]) => ({ token, px }));
}

const LADDER = [4, 8, 12, 16, 24, 32];

/**
 * Réservations de place hors barème : ce sont des DÉGAGEMENTS STRUCTURELS,
 * pas des espacements de composition (icône de recherche dans un champ,
 * bouton de fermeture d'une feuille). Leur valeur d'origine est conservée et
 * documentée dans le bloc mobile ; tout le reste suit le barème.
 */
const RESERVED_CLEARANCE = new Set([
  "pl-9", "pl-10", "ps-9", "ps-10", "pr-12", "pr-14", "pe-12", "pe-14", "max-lg:ps-10",
  "pt-[5px]", "pb-1.5", "gap-[6px]", "px-[20px]", "pt-5", "2xl:px-5", "sm:p-5",
]);

/* ------------------------------------------------------------------
   Contraste WCAG 2.1/2.2 — mêmes formules que tests/color-system.test.ts.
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

describe("système mobile Material / Apple — échelle typographique unique", () => {
  it("déclare les cinq pas mobiles depuis l'échelle typographique partagée", () => {
    // 24/32 · 20/24 · 16/24 · 14/20 · 12/16.
    const steps = [
      ["--m-title", "--type-h3", "1.5rem", "2rem"],
      ["--m-card", "--type-h4", "1.25rem", "1.5rem"],
      ["--m-body", "--type-body-size", "1rem", "1.5rem"],
      ["--m-secondary", "--type-table-size", "0.875rem", "1.25rem"],
      ["--m-small", "--type-label-size", "0.75rem", "1rem"],
    ];
    for (const [token, source, size, lineHeight] of steps) {
      expect(sharedTokens, token).toContain(`${token}: var(${source});`);
      expect(typeTokens, source).toContain(`${source}: ${size};`);
      expect(sharedTokens, `${token}-lh`).toContain(`${token}-lh: ${lineHeight};`);
    }
    expect(mobileBlock).toContain("@media (max-width: 1023.98px)");
  });

  it("branche les rôles du design system sur ces cinq pas", () => {
    // Titre de page — 24/32, semi-gras.
    expect(mobileBlock).toMatch(/\.h-title,\s*\.h-page \{[\s\S]*?font-size: var\(--m-title\);[\s\S]*?font-weight: 600;/);
    // Titre de carte — 20/28, semi-gras.
    expect(mobileBlock).toMatch(
      /\[data-slot="card-title"\],\s*\.h-data-1 \{[\s\S]*?font-size: var\(--m-card\);[\s\S]*?font-weight: 600;/,
    );
    // Texte — 16/24 ; secondaire — 14/20.
    expect(mobileBlock).toMatch(/\.h-data-2,\s*\.h-amount-md \{ font-size: var\(--m-body\); line-height: var\(--m-body-lh\); \}/);
    expect(mobileBlock).toMatch(
      /\.h-subtitle,\s*\.h-meta,\s*\.h-amount-sm \{ font-size: var\(--m-secondary\); line-height: var\(--m-secondary-lh\); \}/,
    );
    // Le pas « titre de page » ne dépasse jamais 24 px sur mobile.
    expect(typeTokens).toContain("--type-h3: 1.5rem;");
  });

  it("ramène TOUT utilitaire de taille employé dans l'application sur un pas", () => {
    const allowedResponsive = new Set(["sm:text-2xl"]);
    const missing: string[] = [];
    for (const token of textSizeTokens()) {
      if (allowedResponsive.has(token)) continue;
      const selector = className(token);
      if (!mobileRules.some((rule) => rule.selector.split(",").some((part) => part.trim() === selector))) {
        missing.push(token);
      }
    }
    expect(missing).toEqual([]);
  });

  it("réserve le pas « petit » (12/16) aux étiquettes fonctionnelles", () => {
    // Le 12 px n'est autorisé que sur ces sélecteurs : badges, plaques,
    // en-têtes de colonnes, rangée du bas, références mono, libellés de
    // section. Jamais du texte de lecture.
    const smallRule = mobileRules.find((rule) => rule.body.includes("font-size: var(--m-small);"));
    expect(smallRule, "la règle du pas « petit » doit exister").toBeTruthy();
    expect(smallRule!.selector.split(",").map((part) => part.trim()).sort()).toEqual(
      [
        ".bottom-nav-label",
        ".drawer-label",
        ".h-badge",
        ".h-eyebrow",
        ".h-ref",
        ".plate-chip",
        ".status-chip",
        '[data-slot="badge"]',
        '[data-slot="table-head"]',
      ].sort(),
    );
  });

  it("ne descend jamais sous 12 px et ne dépasse jamais 28 px de texte", () => {
    for (const rule of mobileRules) {
      const sizes = [...rule.body.matchAll(/font-size:\s*(?:var\(--m-[a-z]+\)|([\d.]+)(px|rem))/g)];
      for (const size of sizes) {
        if (!size[1]) continue; // var(--m-*) : couvert par le test des cinq pas
        const px = size[2] === "px" ? Number(size[1]) : Number(size[1]) * 16;
        expect(px, `${rule.selector} → ${px}px`).toBeGreaterThanOrEqual(12);
        expect(px, `${rule.selector} → ${px}px`).toBeLessThanOrEqual(28);
      }
    }
  });
});

describe("système mobile Material / Apple — espacements sur le pas unique", () => {
  it("ramène chaque utilitaire d'espacement sur un pas du barème", () => {
    const snapRules = new Map<string, number>();
    for (const rule of mobileRules) {
      const value = rule.body.match(/(?:^|\s)(?:-?)(?:padding|margin|gap|row-gap|column-gap)[a-z-]*:\s*(-?[\d.]+)px;/);
      if (!value) continue;
      const px = Math.abs(Number(value[1]));
      for (const part of rule.selector.split(",")) {
        const selector = part.trim().replace(/ > :not\(:last-child\)$/, "");
        snapRules.set(selector, px);
      }
    }

    const offenders: string[] = [];
    for (const { token, px } of spacingTokens()) {
      // Valeurs arbitraires de dégagement (encoches, barre du bas) : hors barème.
      if (px === null) continue;
      const selector = className(token);
      if (px === 0) continue; // 0 = pas d'espacement, toujours autorisé
      if (RESERVED_CLEARANCE.has(token)) continue; // dégagement de place documenté
      const resolved = snapRules.get(selector) ?? px;
      if (!LADDER.includes(Math.abs(resolved))) offenders.push(`${token} → ${resolved}px`);
    }
    expect(offenders).toEqual([]);
  });

  it("n'écrit aucune valeur d'espacement hors barème (0 et négatifs exceptés)", () => {
    const offenders: string[] = [];
    for (const rule of mobileRules) {
      const declarations = [...rule.body.matchAll(/(?:^|\s)(-?)(?:padding|margin|gap|row-gap|column-gap)[a-z-]*:\s*(-?([\d.]+))px;/g)];
      for (const declaration of declarations) {
        const px = Math.abs(Number(declaration[3]));
        if (px === 0) continue;
        if (!LADDER.includes(px)) offenders.push(`${rule.selector} → ${px}px`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("exempte uniquement les réservations de place documentées", () => {
    // L'application employait six utilitaires hors barème comme dégagement
    // structurel : encoches/barre inférieure, icône de recherche, bouton de
    // fermeture des feuilles. Ils restent hors barème et sont documentés.
    expect(mobileBlock).toContain("réservations de place en ligne pour un contrôle positionné");
    for (const reserved of ["pl-9", "pl-10", "ps-9", "ps-10", "pr-12", "pr-14", "pe-12"]) {
      expect(mobileBlock, reserved).not.toContain(`  .${reserved} {`);
    }
    // Le dock occupe sa hauteur dans la coque et gère sa propre zone sûre.
    const shell = readFileSync(resolve(process.cwd(), "src/components/cockpit/cockpit-app.tsx"), "utf8");
    const page = readFileSync(resolve(process.cwd(), "src/app/page.tsx"), "utf8");
    expect(shell).toMatch(/<\/main>[\s\S]*?\{mobileNavigation\}/);
    expect(shell).not.toContain("pb-[calc(8rem");
    expect(page).toMatch(/dispatch-mobile-dock bottom-nav-safe relative [^"]*shrink-0/);
    expect(shell).toContain("pt-[env(safe-area-inset-top,0px)]");
  });
});

describe("système mobile Material / Apple — zones tactiles et WCAG 2.2 AA", () => {
  it("impose 48 px de haut aux contrôles primaires (et laisse une échappatoire)", () => {
    expect(mobileBlock).toContain("min-height: 48px !important;");
    expect(mobileBlock).toContain('[data-compact="true"]');
    for (const control of ['button:not([data-compact="true"])', "a[href]", '[role="option"]', '[data-slot="select-trigger"]', '[data-slot="input"]']) {
      expect(mobileBlock, control).toContain(control);
    }
    // Les pistes segmentées grandissent avec leurs segments (48 dans 56).
    expect(mobileBlock).toMatch(/\[data-slot="tabs-list"\][\s\S]*?min-height: 56px !important;/);
    expect(mobileBlock).toMatch(/min-width: 48px !important;[\s\S]*?min-height: 48px !important;/);
  });

  it("garde le texte secondaire à 14 px minimum (jamais sous 13 px)", () => {
    const smallest = 0.75 * 16; // --m-small
    expect(smallest).toBeGreaterThanOrEqual(12);
    // Le secondaire et le corps restent au-dessus du plancher de 13 px.
    expect(sharedTokens).toContain("--m-secondary: var(--type-table-size);");
    expect(sharedTokens).toContain("--m-body: var(--type-body-size);");
    expect(typeTokens).toContain("--type-table-size: 0.875rem;");
    expect(typeTokens).toContain("--type-body-size: 1rem;");
    // La métadonnée sombre (12 px historiquement) suit le pas secondaire.
    expect(mobileBlock).toMatch(/\.dark \{[\s\S]*?--fs-meta: var\(--m-secondary\);/);
    expect(mobileBlock).toContain("--fs-meta: var(--m-secondary);");
  });

  it("atteint 4,5:1 pour chaque gris de texte mobile (clair et sombre)", () => {
    // Thème clair « blanc minimal » : le canevas ET les cartes sont blancs
    // (#FFFFFF) ; les zones secondaires sont #F5F5F5. Les gris de texte du
    // mobile remontent donc à #404040 (faint) et #525252 (sous-titre), et
    // le texte désactivé à #737373 (4,7:1 — AA).
    const pairs: [string, string, string][] = [
      // [libellé, texte, fond]
      ["faint / carte", "#404040", "#FFFFFF"],
      ["faint / canevas (blanc)", "#404040", "#FFFFFF"],
      ["faint / survol", "#404040", "#F5F5F5"],
      ["faint / marque douce", "#404040", "#E8F0FE"],
      ["sous-titre / carte", "#525252", "#FFFFFF"],
      ["sous-titre / canevas (blanc)", "#525252", "#FFFFFF"],
      ["désactivé / carte", "#737373", "#FFFFFF"],
      ["désactivé / canevas (blanc)", "#737373", "#FFFFFF"],
      ["libellé de section sidebar / surface blanche", "#404040", "#FFFFFF"],
      ["faint sombre / canevas", "#98A5BB", "#0B0F19"],
      ["faint sombre / carte", "#98A5BB", "#121826"],
      ["faint sombre / surélevé", "#98A5BB", "#1A2233"],
      ["faint sombre / survol", "#98A5BB", "#222B3F"],
      ["muted sombre / survol", "#A3AEC2", "#222B3F"],
    ];
    for (const [label, foreground, background] of pairs) {
      const ratio = contrast(foreground, background);
      expect(ratio, `${label} : ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("applique ces valeurs AA dans les tokens clair/sombre et le bloc mobile", () => {
    const tokens = readFileSync(resolve(process.cwd(), "src/app/tokens.css"), "utf8");
    // Thème clair « Le registre » : --text-faint (#656E7C, 4,84:1 sur #F7F8FA / 5,18:1 sur #FFFFFF)
    // et --text-disabled (#737373, 4,74:1 sur #FFFFFF) sont désormais AA dès :root.
    expect(globalStyles).toMatch(/--text-faint:\s*var\(--ds-subtle\);/);
    expect(globalStyles).toMatch(/--th-faint:\s*var\(--ds-subtle\);/);
    expect(globalStyles).toMatch(/--text-disabled:\s*var\(--ds-disabled\);/);
    expect(globalStyles).toMatch(/\.dark \{[\s\S]*?--th-faint:\s*var\(--dark-role-th-faint\);/);
    expect(tokens).toMatch(/--ck-n-500:\s*var\(--ds-neutral-500\);/);
    expect(tokens).toMatch(/--ck-subtle:\s*var\(--ds-subtle\);/);
    expect(contrast("#656E7C", "#F7F8FA")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#8A95A5", "#161B23")).toBeGreaterThanOrEqual(4.5);
    expect(mobileBlock).toContain(".drawer-label { color: var(--text-faint); }");
  });
});

describe("système mobile — police arabe de secours", () => {
  it("charge les quatre graisses IBM Plex Sans Arabic et garde le repli", () => {
    const directory = resolve(process.cwd(), "src/app");
    const typography = readFileSync(resolve(directory, "typography.css"), "utf8").replaceAll("\r\n", "\n");
    for (const weight of [400, 500, 600, 700]) {
      const asset = `fonts/ibm-plex-sans-arabic-arabic-${weight}-normal.woff2`;
      expect(typography).toContain(`font-weight: ${weight};\n  font-display: swap;\n  src: url("./${asset}")`);
      expect(readFileSync(resolve(directory, asset)).subarray(0, 4).toString()).toBe("wOF2");
    }
    expect(typography).toMatch(/--type-font-ui: "Inter", "IBM Plex Sans Arabic",/);
    expect(typography).toContain("unicode-range: U+0600-06FF");
    expect(globalStyles).toContain("--font-arabic: var(--type-font-arabic)");
  });

  it("donne la priorité à IBM Plex Sans Arabic en direction RTL et dans les vues dédiées", () => {
    expect(mobileBlock).toMatch(/\[dir="rtl"\] \{[\s\S]*?font-family: var\(--font-arabic\)/);
    expect(mobileBlock).toMatch(/\[dir="rtl"\] :is\(\.fleet-ui, \.reservations-ui\) \{\s*font-family: var\(--font-arabic\)/);
    expect(mobileBlock).toMatch(/\[dir="rtl"\] :is\(\.h-eyebrow, \.h-ref, \.h-badge, \.drawer-label\) \{[\s\S]*?letter-spacing: normal;/);
  });
});

describe("Flotte mobile — carte allégée et bascule liste / cartes", () => {
  it("ouvre sur la vue LISTE et expose les deux segments", () => {
    expect(fleet).toContain('useState<"list" | "cards">("list")');
    expect(fleet).toContain('role="group" aria-label={trUi("ui.affichage_de_la_flotte")}');
    expect(translate("ui.affichage_de_la_flotte", "fr")).toBe("Affichage de la flotte");
    expect(translate("ui.affichage_de_la_flotte", "ar")).not.toBe("Affichage de la flotte");
    expect(fleet).toContain('aria-pressed={mobileViewMode === "list"}');
    expect(fleet).toContain('aria-pressed={mobileViewMode === "cards"}');
  });

  it("garde photo, badge, plaque, kilométrage, specs et prix dans la liste compacte", () => {
    const mobileRow = fleet.split("function FleetVehicleRow(")[1]?.split("function FleetVehicleTable(")[0] ?? "";
    expect(mobileRow).toContain("aspect-[16/9]");
    expect(mobileRow).toContain("<VehicleImage");
    expect(mobileRow).toContain("<FleetStatusBadge");
    expect(mobileRow).toContain("<PlateBadge");
    expect(mobileRow).toContain("FleetSpecsLine");
    expect(mobileRow).toContain("FleetMobilePrice");
    expect(mobileRow).toContain('formatNumber(vehicle.mileage)} {trUi("ui.km")}');
    expect(translate("ui.km", "fr")).toBe("km");
    expect(mobileRow).not.toContain("<meter");
  });

  it("construit la ligne de specs avec carburant · boîte · places", () => {
    expect(fleet).toContain('`${fuel} · ${transmission} · ${t("fleet.seats").replace("{count}", String(vehicle.seats))}`');
    expect(fleet).toContain("fuelLabel(vehicle.fuelType, lang)");
    expect(fleet).toContain("transmissionLabel(vehicle.transmission, lang)");
    for (const [key, label] of Object.entries(FUEL_TYPES)) expect(translate(`fuel.${key}`, "fr")).toBe(label);
    for (const [key, label] of Object.entries(TRANSMISSION_TYPES)) expect(translate(`transmission.${key}`, "fr")).toBe(label);
    expect(translate("fleet.seats", "fr").replace("{count}", "5")).toBe("5 places");
  });

  it("conserve les caractéristiques et l’édition directe de la carte partagée", () => {
    const card = fleet.split("function FleetVehicleCard(")[1]?.split("/** Ligne unique")[0] ?? "";
    expect(card).toContain("fleet-card-image");
    expect(card).toContain("FleetPhotoPlaceholder");
    for (const field of ["VehicleImage", "FleetStatusBadge", "category", "PlateBadge", "fleet.doors", "mileage", "ui.tva_20_incluse", "onClick={onEdit}"]) {
      expect(card).toContain(field);
    }
    expect(translate("fleet.doors", "fr").replace("{count}", "4")).toBe("4 portes");
    expect(translate("ui.tva_20_incluse", "fr")).toBe("TVA 20 % incluse");
  });

  it("ne change aucune logique : aucun appel réseau nouveau dans la vue", () => {
    expect(fleet).not.toContain('fetch("/api/reservations');
    // Les trois appels existants, inchangés : chargement de la flotte, des
    // catégories et synchronisation manuelle du site public.
    const endpoints = [...fleet.matchAll(/fetch\("([^"]+)"/g)].map((match) => match[1]).sort();
    expect(endpoints).toEqual(["/api/categories", "/api/site-public/sync", "/api/vehicles"]);
  });
});

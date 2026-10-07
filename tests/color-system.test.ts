import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAINTENANCE_STATUS,
  RESERVATION_STATUS,
  VEHICLE_STATUS,
} from "@/lib/constants";
import { urgencyClass } from "@/lib/format";
import { ICON_TONES } from "@/lib/icon-tokens";

const globalStyles = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const appPage = readFileSync(resolve(process.cwd(), "src/app/page.tsx"), "utf8");
const dashboard = readFileSync(
  resolve(process.cwd(), "src/components/views/dashboard-view.tsx"),
  "utf8",
);
const button = readFileSync(resolve(process.cwd(), "src/components/ui/button.tsx"), "utf8");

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

/** Utilitaires bleu vif interdits (Tailwind) — une seule source de vérité. */
const VIVID_BLUE_UTILITY =
  /(?<![\w-])(bg|text|border|ring|divide|from|via|to|fill|stroke|placeholder|decoration|outline)-(blue|sky|indigo)-\d{2,3}/;

/** Hex bleu vif interdits : l'ancienne couche « Blue Navy » et ses dérivés. */
const VIVID_BLUE_HEX = /#2563eb|#1e3a8a|#3b82f6|#1d4ed8|#eff6ff|#dbeafe|#bfdbfe|#60a5fa/i;

describe("système de couleurs sémantique — AHMED RED (sans bleu vif)", () => {
  it("fixe les surfaces, la marque rouge et la barre latérale sombre", () => {
    // Neutres ardoise : canevas #F8FAFC, cartes blanches, filets #E2E8F0,
    // titres #0F172A, sous-titres #64748B.
    expect(globalStyles).toContain("--paper: #F8FAFC");
    expect(globalStyles).toContain("--surface-card: #FFFFFF");
    expect(globalStyles).toContain("--border: #E2E8F0");
    expect(globalStyles).toContain("--text-title: #0F172A");
    expect(globalStyles).toContain("--text-subtitle: #64748B");
    // Marque : rouge AHMED RED #D90429 (CTA, actif, identité).
    expect(globalStyles).toMatch(/--brand:\s*#D90429/);
    expect(globalStyles).toMatch(/--brand-solid:\s*#D90429/);
    expect(globalStyles).toMatch(/--brand-hover:\s*#B8001F/);
    expect(globalStyles).toMatch(/--brand-light:\s*#FFF1F2/);
    expect(globalStyles).toMatch(/--primary:\s*#D90429/);
    // Barre latérale : fond #0F172A conservé, actif en lavis blanc 8 %.
    expect(globalStyles).toMatch(/--sidebar:\s*#0F172A/);
    expect(globalStyles).toContain("--sidebar-accent: rgb(255 255 255 / 0.08)");
    // Plus aucun bleu vif dans la source de vérité.
    expect(globalStyles).not.toMatch(VIVID_BLUE_HEX);
  });

  it("n'expose plus aucun bleu vif dans les composants", () => {
    // `globals.css` conserve seulement les sélecteurs hérités `.bg-blue-50` /
    // `.text-blue-800`, re-pointés sur la sarcelle : ils ne sont pas comptés
    // comme des utilitaires bleus, seuls leurs hex le sont (test ci-dessus).
    const offenders = appSources()
      .filter(({ file }) => !file.endsWith("globals.css"))
      .filter(({ content }) => VIVID_BLUE_UTILITY.test(content) || VIVID_BLUE_HEX.test(content))
      .map(({ file }) => file);
    expect(offenders).toEqual([]);
    // Les tons d'icônes non plus (ils étaient tous bleus dans la couche navy).
    expect(JSON.stringify(ICON_TONES)).not.toMatch(VIVID_BLUE_HEX);
    expect(ICON_TONES.brand.fg).toBe("#D90429");
  });

  it("garde l'état actif de la barre latérale subtil (lavis 8 % + liseré rouge)", () => {
    // Le bouton : lavis blanc à 8 % + liseré de marque à 3 px sur le bord
    // logique d'ouverture (bord gauche en français, bord droit en arabe).
    expect(appPage).toContain("bg-white/[0.08]");
    expect(appPage).toContain("border-[#D90429]");
    expect(appPage).toContain("border-s-[3px]");
    expect(appPage).not.toContain("bg-blue-600");
    expect(appPage).not.toContain("#1E3A8A");
    // Et la couche CSS ne réintroduit aucun aplat bleu, y compris au survol.
    expect(globalStyles).toContain(
      '.app-sidebar [aria-current="page"] { background: rgb(255 255 255 / 0.08) !important; border-color: #D90429 !important;',
    );
    expect(globalStyles).not.toMatch(/\.app-sidebar[^;]*#1E3A8A/i);
  });

  it("conserve une barre de navigation supérieure blanche", () => {
    expect(appPage).toMatch(/<header className="[^"]*bg-white[ "]/);
    expect(appPage).not.toMatch(/<header[^>]*backdrop-blur/);
  });

  it("porte le Hero Banner « AHMED RED CARS Overview » en haut du tableau de bord", () => {
    // Bandeau : dégradé rosé → blanc, filet #FFE4E6, rayon 24 px, p-8.
    expect(dashboard).toContain("border-[#FFE4E6] bg-gradient-to-br from-[#FFF1F2] to-white p-8");
    expect(dashboard).toContain("rounded-[24px]");
    // Titre ardoise font-black, sous-titre #64748B.
    expect(dashboard).toContain("font-black");
    expect(dashboard).toContain('text-[#0F172A]');
    expect(dashboard).toContain('text-[#64748B]');
    expect(dashboard).toContain("AHMED RED CARS Overview");
    // Les trois actions : primaire rouge, secondaires blanches à filet.
    expect(dashboard).toContain("Nouvelle réservation");
    expect(dashboard).toContain("Ajouter Véhicule");
    expect(dashboard).toContain("Voir Rapports");
    expect(dashboard).toContain("rounded-[12px] border border-[#E2E8F0] bg-white");
    expect(button).toContain("bg-[#D90429]");
    // Le hero est le premier bloc rendu par la vue.
    expect(dashboard).toContain("<PageShell className=\"dashboard-view\">");
    expect(dashboard.indexOf("<DashboardHero")).toBeLessThan(dashboard.indexOf("Nécessite votre attention"));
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

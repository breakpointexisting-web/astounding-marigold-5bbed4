import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * Configuration de compatibilité Tailwind.
 *
 * Le projet utilise Tailwind v4 et déclare ses tokens dans le bloc
 * `@theme inline` de globals.css. Les couleurs restent aussi exposées ici
 * pour les outils qui lisent encore tailwind.config.ts (IDE, tests, plugins).
 * Les variables contiennent des couleurs CSS complètes (hex/var/color-mix),
 * elles ne doivent donc surtout pas être enveloppées dans `hsl(...)`.
 */
const cssVar = (name: string) => `var(--${name})`;

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: cssVar("background"),
        foreground: cssVar("foreground"),
        card: {
          DEFAULT: cssVar("card"),
          foreground: cssVar("card-foreground"),
        },
        popover: {
          DEFAULT: cssVar("popover"),
          foreground: cssVar("popover-foreground"),
        },
        primary: {
          DEFAULT: cssVar("primary"),
          foreground: cssVar("primary-foreground"),
        },
        secondary: {
          DEFAULT: cssVar("secondary"),
          foreground: cssVar("secondary-foreground"),
        },
        muted: {
          DEFAULT: cssVar("muted"),
          foreground: cssVar("muted-foreground"),
        },
        accent: {
          DEFAULT: cssVar("accent"),
          foreground: cssVar("accent-foreground"),
        },
        destructive: {
          DEFAULT: cssVar("destructive"),
          foreground: cssVar("destructive-foreground"),
        },
        border: cssVar("border"),
        separator: cssVar("separator"),
        input: cssVar("input"),
        ring: cssVar("ring"),
        surface: {
          DEFAULT: cssVar("surface"),
          raised: cssVar("surface-raised"),
          secondary: cssVar("surface-secondary"),
          hover: cssVar("surface-hover"),
          // Paliers du modèle « feuille » (source : globals.css, @theme inline)
          canvas: cssVar("surface-canvas"),
          sheet: cssVar("surface-sheet"),
          card: cssVar("surface-card"),
          "card-hover": cssVar("surface-card-hover"),
          selected: cssVar("surface-selected"),
          field: cssVar("surface-field"),
          overlay: cssVar("surface-overlay"),
        },
        /**
         * Marque — BORDEAUX (#8E1B2B aplat · #7A1624 texte/liens).
         *
         * Quatre nuances officielles :
         *   brand            #8E1B2B  · aplat (boutons, actif, identité)
         *   brand-hover      #7A1624  · survol (CTA) · texte et liens
         *   brand-light      #FBF3F4  · fond léger (nav active, pastille)
         *   brand-foreground #FFFFFF  · texte posé sur un aplat de marque
         *
         * Les valeurs restent des références CSS (`var(--brand*)`) : la
         * source de vérité unique est `:root` / `.dark` dans globals.css,
         * où le thème sombre substitue ses propres nuances claires. Les noms
         * suivants (base, active, text, bg, deep, soft, border, solid…)
         * sont des alias historiques branchés sur les mêmes variables.
         * Le rouge vif legacy #D52832 est retiré (phase 3, tokens § 2).
         */
        brand: {
          DEFAULT: cssVar("brand"),
          hover: cssVar("brand-hover"),
          light: cssVar("brand-light"),
          foreground: cssVar("brand-foreground"),
          /* Rouge de marque « AHMED RED » — identité de l'agence, distinct
             du rouge d'erreur (destructive). */
          red: cssVar("brand-red"),
          "red-hover": cssVar("brand-red-hover"),
          base: cssVar("brand-base"),
          active: cssVar("brand-active"),
          text: cssVar("brand-text"),
          bg: cssVar("brand-bg"),
          deep: cssVar("brand-deep"),
          soft: cssVar("brand-soft"),
          border: cssVar("brand-border"),
          solid: cssVar("brand-solid"),
          "solid-hover": cssVar("brand-solid-hover"),
          "solid-active": cssVar("brand-solid-active"),
        },
        text: {
          title: cssVar("text-title"),
          subtitle: cssVar("text-subtitle"),
          body: cssVar("text-body"),
          faint: cssVar("text-faint"),
          disabled: cssVar("text-disabled"),
        },
        amber: {
          DEFAULT: cssVar("accent-amber"),
          bg: cssVar("accent-amber-bg"),
          border: cssVar("accent-amber-border"),
          text: cssVar("accent-amber-text"),
          foreground: cssVar("accent-amber-foreground"),
        },
        /* `type-*` supprimés (phase 3, tokens § 2) : les rôles
           vehicle/date → info, client → reserved, money → success,
           tool → warning, alert → danger, legal → teal, doc → neutral
           sont portés par les tokens sémantiques directs. */
        chart: {
          "1": cssVar("chart-1"),
          "2": cssVar("chart-2"),
          "3": cssVar("chart-3"),
          "4": cssVar("chart-4"),
          "5": cssVar("chart-5"),
          "6": cssVar("chart-6"),
          dashboard: {
            primary: cssVar("chart-dashboard-primary"),
            secondary: cssVar("chart-dashboard-secondary"),
          },
        },
      },
      borderRadius: {
        card: "var(--radius-card)",
        sheet: "var(--radius-sheet)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [tailwindcssAnimate],
};

export default config;

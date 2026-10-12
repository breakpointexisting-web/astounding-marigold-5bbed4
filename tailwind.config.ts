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
        "border-default": cssVar("border-default"),
        "border-strong": cssVar("border-strong"),
        "border-focus": cssVar("border-focus"),
        "border-on-brand": cssVar("border-on-brand"),
        "border-error": cssVar("border-error"),
        "border-hover": cssVar("border-hover"),
        "border-disabled": cssVar("border-disabled"),
        "warning-border": cssVar("warning-border"),
        separator: cssVar("separator"),
        input: cssVar("input"),
        ring: cssVar("ring"),
        "page-bg": cssVar("page-bg"),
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
         * Marque — BLEU (#2563EB aplat · #1D4ED8 texte/liens).
         *
         * Quatre nuances officielles :
         *   brand            #2563EB  · aplat (boutons, actif, identité)
         *   brand-hover      #1D4ED8  · survol (CTA) · texte et liens
         *   brand-light      #E8F0FE  · fond léger (nav active, pastille)
         *   brand-foreground #FFFFFF  · texte posé sur un aplat de marque
         *
         * Les valeurs restent des références CSS (`var(--brand*)`) : la
         * source de vérité unique est `:root` / `.dark` dans globals.css,
         * où le thème sombre substitue ses propres nuances claires. Les noms
         * suivants (base, active, text, bg, deep, soft, border, solid…)
         * sont des alias historiques branchés sur les mêmes variables.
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
        type: {
          "vehicle-fg": cssVar("type-vehicle-fg"),
          "vehicle-bg": cssVar("type-vehicle-bg"),
          "client-fg": cssVar("type-client-fg"),
          "client-bg": cssVar("type-client-bg"),
          "date-fg": cssVar("type-date-fg"),
          "date-bg": cssVar("type-date-bg"),
          "money-fg": cssVar("type-money-fg"),
          "money-bg": cssVar("type-money-bg"),
          "tool-fg": cssVar("type-tool-fg"),
          "tool-bg": cssVar("type-tool-bg"),
          "alert-fg": cssVar("type-alert-fg"),
          "alert-bg": cssVar("type-alert-bg"),
          "legal-fg": cssVar("type-legal-fg"),
          "legal-bg": cssVar("type-legal-bg"),
          "doc-fg": cssVar("type-doc-fg"),
          "doc-bg": cssVar("type-doc-bg"),
        },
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

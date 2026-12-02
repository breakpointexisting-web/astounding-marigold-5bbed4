import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

/* Polices — direction « Plein Jour » (OFL, 100 % auto-hébergées) :
   - Display latin : « Archivo », variable 100–900, largeur 62,5–125 %,
     /fonts/archivo/archivo-latin.woff2 (@font-face dans tokens.css).
   - Sans latin (UI) : « Inter », variable 100–900,
     /fonts/inter/inter-latin.woff2 (@font-face dans tokens.css).
   - Sans arabe : « Plex Cockpit Arabic » 400/500/600/700,
     /fonts/plex-arabic/*.woff2 (@font-face dans tokens.css).
   - Mono (plaques, références) : « Plex Mono » 400/500/600,
     /fonts/v2/ibm-plex-mono-latin-*.woff2 (@font-face dans tokens.css).
   « Plex Cockpit » latin reste déclaré (@font-face dans tokens.css)
   mais ne sert plus qu'aux deux vues à police dédiée (Flotte,
   Réservations — `.fleet-ui`, `.reservations-ui` dans globals.css).
   Zéro dépendance réseau au build et au runtime ; les 4 paquets
   @fontsource sortent. Piles : cf. --font-sans / --font-mono /
   --font-arabic dans globals.css. Chiffres latins partout.
   (next/font/google a été écarté : le téléchargement au build échoue
   dans cette VM — TLS coupé par le proxy sortant — cf. phase3-fonts.md.) */

export const metadata: Metadata = {
  title: "AHMED RED CARS — Gestion d'agence de location automobile",
  description: "Système de gestion d'agence de location de voitures conforme aux standards du marché marocain.",
  keywords: ["location voiture", "Maroc", "agence", "flotte", "réservations", "maintenance"],
  // iOS « Ajouter à l'écran d'accueil » : icône apple-icon.png (auto), nom court.
  appleWebApp: {
    capable: true,
    title: "Red Cars",
    statusBarStyle: "default",
  },
  // Icônes — monogramme « AR » bordeaux (phase 6, finitions) : public/icon.png
  // (512), public/favicon.ico (16/32/48) et public/apple-icon.png (180),
  // dessinés en IBM Plex Sans SemiBold ; les icônes PWA /icons/*.png du
  // manifeste sont issues du même monogramme.
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
      { url: "/favicon.ico", type: "image/x-icon", sizes: "any" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "180x180" }],
  },
};

/* color-scheme : champs, sélecteurs et barres de défilement natifs suivent le
   thème, et Chrome ne ré-inverse pas les couleurs (le CSS fixe light / dark).
   themeColor : couleur de la barre d'état (clair #F7F8FA, sombre #06080B = --ck-bg).
   Suit d'abord la préférence système ; ThemeToggle et CockpitApp la remettent
   en phase avec le choix manuel de l'utilisateur. */
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8FA" },
    { media: "(prefers-color-scheme: dark)", color: "#06080B" },
  ],
};

/*
 * Applique la préférence mémorisée AVANT que le navigateur ne peigne le
 * document. `next-themes` réconcilie ensuite le même état côté React, mais son
 * script rendu dans le body peut arriver après le premier paint sur mobile.
 */
const themeInitializationScript = `(() => {
  try {
    const root = document.documentElement;
    const savedTheme = localStorage.getItem("theme");
    const isDark = savedTheme === "dark" || (
      savedTheme !== "light" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
    root.classList.remove("light", "dark");
    root.classList.add(isDark ? "dark" : "light");
    root.style.colorScheme = isDark ? "dark" : "light";
  } catch (_) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning className="bg-ck-bg text-ck-ink">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
      </head>
      {/* Fond et couleur de texte du thème, définis UNE SEULE FOIS ici :
          bg-ck-bg (clair #F7F8FA · sombre #06080B) et text-ck-ink.
          Aucune page ne doit redéfinir son propre fond de page. */}
      <body className="antialiased bg-ck-bg text-ck-ink font-sans">
        {/* Lien d'évitement — premier élément focusable du DOM, visible
            au focus clavier uniquement (sr-only sinon) ; cible le <main>
            de la coque cockpit (id="contenu-principal"). Présent sur
            toutes les routes via ce layout ; les pages hors coque
            (login, demo, design-system, erreurs) ont leur propre <main>
            sans cette cible — à compléter dans un lot ultérieur. */}
        <a
          href="#contenu-principal"
          className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-[100] focus:rounded-ck-md focus:bg-ck-surface focus:px-3 focus:py-2 focus:text-ck-sm focus:font-medium focus:text-ck-ink focus:outline-2 focus:outline-offset-2 focus:outline-ck-nav-focus"
        >
          Aller au contenu principal
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

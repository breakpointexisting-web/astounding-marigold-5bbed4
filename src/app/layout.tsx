import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

/* Polices — phase 3 « Le registre » (IBM Plex, OFL, 100 % auto-hébergées) :
   - Sans latin : « Plex Cockpit », variable 100–700,
     /fonts/v2/ibm-plex-sans-latin.woff2 (@font-face dans cockpit.css).
   - Sans arabe : « Plex Cockpit Arabic » 400/500/600/700,
     /fonts/plex-arabic/*.woff2 (@font-face dans cockpit.css).
   - Mono (plaques, références) : « Plex Mono » 400/500/600,
     /fonts/v2/ibm-plex-mono-latin-*.woff2 (@font-face dans cockpit.css).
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
};

/* color-scheme : champs, sélecteurs et barres de défilement natifs suivent le
   thème, et Chrome ne ré-inverse pas les couleurs (le CSS fixe light / dark).
   themeColor : couleur de la barre d'état (clair #FFFFFF, sombre --th-app du
   thème sombre). Suit d'abord la préférence système ; ThemeToggle la remet
   en phase avec le choix manuel de l'utilisateur. */
export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0F19" },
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
    <html lang="fr" suppressHydrationWarning className="bg-th-app text-th-ink">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
      </head>
      {/* Fond et couleur de texte du thème, définis UNE SEULE FOIS ici :
          bg-th-app (clair #FFFFFF · sombre #0B0F19) et text-th-ink.
          Aucune page ne doit redéfinir son propre fond de page. */}
      <body className="antialiased bg-th-app text-th-ink font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

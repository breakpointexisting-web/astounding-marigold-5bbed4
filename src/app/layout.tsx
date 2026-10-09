import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
/* Police arabe (OFL) — @font-face avec unicode-range : le subset arabe
   (~162 Ko) ne se télécharge QUE si l'écran contient des glyphes arabes.
   Pile : cf. --font-sans / --font-mono dans globals.css. Chiffres latins. */
import "@fontsource-variable/noto-sans-arabic";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "AHMED RED CARS — Gestion d'agence de location automobile",
  description: "Système de gestion d'agence de location de voitures conforme aux standards du marché marocain.",
  keywords: ["location voiture", "Maroc", "agence", "flotte", "réservations", "maintenance"],
};

/* color-scheme : champs, sélecteurs et barres de défilement natifs suivent le
   thème, et Chrome ne ré-inverse pas les couleurs (le CSS fixe light / dark). */
export const viewport: Viewport = {
  colorScheme: "light dark",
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
          bg-th-app (clair #F6F8FB · sombre #0B0F19) et text-th-ink.
          Aucune page ne doit redéfinir son propre fond de page. */}
      <body className="antialiased bg-th-app text-th-ink font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

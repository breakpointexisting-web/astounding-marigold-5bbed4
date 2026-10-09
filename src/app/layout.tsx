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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      {/* Fond global : blanc cassé CHAUD #F9F8F6 (alias `--paper`) — c'est la
          même valeur que le canevas de la coque applicative, pour qu'aucune
          bande grise bleutée n'apparaisse au-delà du viewport. */}
      <body className="antialiased bg-[#F9F8F6] text-foreground font-sans dark:bg-background">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

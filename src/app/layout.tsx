import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "AHMED RED CARS — Gestion d'agence de location automobile",
  description: "Système de gestion d'agence de location de voitures conforme aux standards du marché marocain.",
  keywords: ["location voiture", "Maroc", "agence", "flotte", "réservations", "maintenance"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`antialiased bg-background text-foreground font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@fontsource/jost/500.css";
import "@fontsource/jost/600.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import { Navbar } from "@/components/site/navbar";
import { Footer } from "@/components/site/footer";
import { FloatingWhatsApp } from "@/components/site/floating-whatsapp";
import { I18nProvider } from "@/components/site/i18n-provider";
import { getAgency } from "@/lib/repo";

const siteName = "AHMED RED CARS";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://ahmed-red-cars.ma";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName} — Location de voitures premium au Maroc`,
    template: `%s | ${siteName}`,
  },
  description:
    "AHMED RED CARS, agence de location de voitures premium au Maroc. Flotte récente, disponibilité temps réel, tarifs transparents HT avec TVA 20% incluse au total. Réservez en ligne à Casablanca, Rabat et partout au Maroc.",
  keywords: [
    "location voiture Maroc",
    "location voiture Casablanca",
    "location voiture Rabat",
    "agence location voiture premium",
    "rent a car maroc",
    "location voiture économique Maroc",
    "location SUV maroc",
    "location voiture premium maroc",
    "AHMED RED CARS",
    "AHMED-RED-CARS",
  ],
  authors: [{ name: siteName }],
  creator: siteName,
  publisher: siteName,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "fr_MA",
    url: siteUrl,
    siteName,
    title: `${siteName} — Location de voitures premium au Maroc`,
    description:
      "Flotte récente, disponibilité temps réel vérifiée par le backend, tarifs transparents HT avec TVA 20% incluse au total. Réservez en ligne votre véhicule idéal.",
    images: [
      {
        url: "/hero-arc-wide.jpg",
        width: 1672,
        height: 941,
        alt: "AHMED RED CARS — Flotte premium",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${siteName} — Location de voitures premium`,
    description: "Réservez en ligne votre véhicule premium — disponibilité temps réel, tarifs transparents.",
    images: ["/hero-arc-wide.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  alternates: {
    canonical: siteUrl,
  },
  verification: {
    google: undefined,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0A" },
    { media: "(prefers-color-scheme: light)", color: "#FAF9F6" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const agency = await getAgency();
  return (
    <html lang="fr" dir="ltr" suppressHydrationWarning>
      <body className="bg-background font-sans text-foreground antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lift"
        >
          Aller au contenu principal
        </a>
        <I18nProvider>
          <div className="flex min-h-screen flex-col">
            <Navbar agency={agency} />
            <main id="main-content" className="flex-1 focus:outline-none" tabIndex={-1}>
              {children}
            </main>
            <Footer agency={agency} />
            <FloatingWhatsApp phone={agency.phone} />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "AutoRental",
                  name: agency.name,
                  url: siteUrl,
                  logo: `${siteUrl}/arc-logo.png`,
                  image: `${siteUrl}/hero-arc-wide.jpg`,
                  telephone: agency.phone,
                  email: agency.email,
                  priceRange: "MAD",
                  address: {
                    "@type": "PostalAddress",
                    streetAddress: agency.address,
                    addressLocality: agency.city,
                    addressCountry: "MA",
                  },
                  openingHours: "Mo-Su 08:00-20:00",
                  aggregateRating: {
                    "@type": "AggregateRating",
                    ratingValue: "4.9",
                    reviewCount: "127",
                  },
                }),
              }}
            />
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}

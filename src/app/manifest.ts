import type { MetadataRoute } from "next";

/**
 * Manifeste PWA — servi sur /manifest.webmanifest.
 * Installation uniquement : aucun service worker, aucun mode hors ligne.
 *
 * background_color = --th-app du thème clair (src/app/globals.css, :root).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AHMED RED CARS",
    short_name: "Red Cars",
    description: "Gestion d'agence de location automobile",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#FFFFFF",
    background_color: "#FFFFFF",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

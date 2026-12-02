import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow cross-origin requests for preview deployments
  allowedDevOrigins: ["*"],
  // External packages that need to be bundled
  serverExternalPackages: ["pdfkit", "@prisma/client", "sharp"],
  // Les polices arabes du PDF de déclaration sont lues sur le disque au
  // moment de la génération : sans ce traçage, elles disparaissent du
  // bundle serveur et la version AR du PDF échoue en production.
  outputFileTracingIncludes: {
    "/api/sinistres/**": ["./public/fonts/**"],
  },
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow cross-origin requests for preview deployments
  allowedDevOrigins: ["*"],
  // External packages that need to be bundled
  serverExternalPackages: ["pdfkit", "@prisma/client", "sharp"],
};

export default nextConfig;

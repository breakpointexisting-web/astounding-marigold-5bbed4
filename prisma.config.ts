/**
 * Config Prisma — utilisée UNIQUEMENT par le bac à sable de test local
 * (LOCAL_PG_ADAPTER=1) : le réseau y bloque le téléchargement des moteurs
 * natifs Prisma, on passe donc par le moteur JS/WASM + l'adaptateur `pg`
 * pour `prisma db push` / `migrate diff`.
 *
 * SANS cette variable (production Vercel/Netlify, postes des développeurs),
 * ce fichier est strictement équivalent à l'absence de config : mêmes
 * moteurs, même comportement de `prisma generate` qu'avant.
 */
import { defineConfig } from "@prisma/config";

const config =
  process.env.LOCAL_PG_ADAPTER === "1"
    ? defineConfig({
        schema: "prisma/schema.prisma",
        engine: "js",
        experimental: { adapter: true },
        adapter: async () => {
          const { PrismaPg } = await import("@prisma/adapter-pg");
          return new PrismaPg({
            connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
          });
        },
      })
    : defineConfig({
        schema: "prisma/schema.prisma",
      });

export default config;

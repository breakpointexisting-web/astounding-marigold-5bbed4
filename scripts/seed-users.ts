/**
 * Seed des utilisateurs — AtlasDrive
 * 3 comptes : admin, agent, comptable
 * Mot de passe pour tous : "atlas2026"
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  console.log("🔐 Création des utilisateurs...");

  await db.user.deleteMany({});

  const password = await bcrypt.hash("atlas2026", 10);

  const users = [
    {
      email: "admin@atlasdrive.ma",
      name: "Administrateur",
      password,
      role: "admin",
      agency: "Casablanca",
    },
    {
      email: "agent@atlasdrive.ma",
      name: "Agent Agence",
      password,
      role: "agent",
      agency: "Casablanca",
    },
    {
      email: "comptable@atlasdrive.ma",
      name: "Comptable",
      password,
      role: "comptable",
      agency: "Casablanca",
    },
  ];

  for (const u of users) {
    const created = await db.user.create({ data: u });
    console.log(`  ✓ ${created.email} (${created.role})`);
  }

  console.log("\n📋 Comptes créés :");
  console.log("  Admin      : admin@atlasdrive.ma / atlas2026");
  console.log("  Agent      : agent@atlasdrive.ma / atlas2026");
  console.log("  Comptable  : comptable@atlasdrive.ma / atlas2026");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });

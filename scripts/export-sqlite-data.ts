/**
 * Step 1: Export all data from SQLite to JSON files
 * Run this while .env still points to SQLite
 * 
 * Usage: bun run scripts/export-sqlite-data.ts
 */

import { PrismaClient } from "@prisma/client";
import { writeFileSync, mkdirSync } from "fs";

const db = new PrismaClient();

async function main() {
  mkdirSync("db/export", { recursive: true });

  console.log("📤 Exporting data from SQLite...\n");

  const tables = [
    { name: "agencySettings", file: "agencySettings.json" },
    { name: "user", file: "users.json" },
    { name: "vehicleCategory", file: "categories.json" },
    { name: "vehicle", file: "vehicles.json" },
    { name: "client", file: "clients.json" },
    { name: "reservation", file: "reservations.json" },
    { name: "inspection", file: "inspections.json" },
    { name: "maintenanceRecord", file: "maintenance.json" },
    { name: "invoice", file: "invoices.json" },
    { name: "vehicleExpense", file: "expenses.json" },
    { name: "auditLog", file: "auditLogs.json" },
  ];

  for (const { name, file } of tables) {
    try {
      // @ts-expect-error - dynamic table name
      const data = await db[name].findMany();
      writeFileSync(`db/export/${file}`, JSON.stringify(data, null, 2));
      console.log(`  ✅ ${name}: ${data.length} records → db/export/${file}`);
    } catch (e) {
      console.log(`  ⚠️  ${name}: skipped (${e instanceof Error ? e.message : "error"})`);
    }
  }

  console.log("\n✅ Export complete! Files saved to db/export/");
  console.log("   Next: switch .env to PostgreSQL, run db:push, then import-postgres-data.ts");
}

main()
  .catch((e) => { console.error("❌ Export error:", e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });

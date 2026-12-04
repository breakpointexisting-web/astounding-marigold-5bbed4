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
    { name: "agencySettings", file: "agencySettings.json", read: () => db.agencySettings.findMany() },
    { name: "user", file: "users.json", read: () => db.user.findMany() },
    { name: "vehicleCategory", file: "categories.json", read: () => db.vehicleCategory.findMany() },
    { name: "vehicle", file: "vehicles.json", read: () => db.vehicle.findMany() },
    { name: "client", file: "clients.json", read: () => db.client.findMany() },
    { name: "reservation", file: "reservations.json", read: () => db.reservation.findMany() },
    { name: "inspection", file: "inspections.json", read: () => db.inspection.findMany() },
    { name: "maintenanceRecord", file: "maintenance.json", read: () => db.maintenanceRecord.findMany() },
    { name: "invoice", file: "invoices.json", read: () => db.invoice.findMany() },
    { name: "vehicleExpense", file: "expenses.json", read: () => db.vehicleExpense.findMany() },
    { name: "auditLog", file: "auditLogs.json", read: () => db.auditLog.findMany() },
  ] as const;

  for (const { name, file, read } of tables) {
    try {
      const data = await read();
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

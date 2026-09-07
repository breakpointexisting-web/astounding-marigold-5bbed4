/**
 * Step 2: Import all data from JSON files into PostgreSQL (Supabase)
 * Run this AFTER:
 *   1. export-sqlite-data.ts (while .env = SQLite)
 *   2. Switch .env to PostgreSQL
 *   3. bun run db:push (creates tables on Supabase)
 * 
 * Usage: bun run scripts/import-postgres-data.ts
 */

import { PrismaClient } from "@prisma/client";
import { readFileSync, existsSync } from "fs";

const db = new PrismaClient();

function loadJSON(file: string): any[] {
  const path = `db/export/${file}`;
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, "utf-8"));
}

async function main() {
  console.log("📥 Importing data into PostgreSQL (Supabase)...\n");

  // Import in dependency order (parents before children)

  // 1. AgencySettings (singleton)
  const settings = loadJSON("agencySettings.json");
  for (const s of settings) {
    await db.agencySettings.upsert({
      where: { id: s.id },
      create: s,
      update: s,
    });
  }
  console.log(`  ✅ AgencySettings: ${settings.length} records`);

  // 2. Users
  const users = loadJSON("users.json");
  for (const u of users) {
    await db.user.upsert({
      where: { id: u.id },
      create: u,
      update: u,
    });
  }
  console.log(`  ✅ Users: ${users.length} records`);

  // 3. Vehicle Categories
  const categories = loadJSON("categories.json");
  for (const c of categories) {
    await db.vehicleCategory.upsert({
      where: { id: c.id },
      create: c,
      update: c,
    });
  }
  console.log(`  ✅ VehicleCategories: ${categories.length} records`);

  // 4. Vehicles
  const vehicles = loadJSON("vehicles.json");
  for (const v of vehicles) {
    await db.vehicle.upsert({
      where: { id: v.id },
      create: v,
      update: v,
    });
  }
  console.log(`  ✅ Vehicles: ${vehicles.length} records`);

  // 5. Clients
  const clients = loadJSON("clients.json");
  for (const c of clients) {
    await db.client.upsert({
      where: { id: c.id },
      create: c,
      update: c,
    });
  }
  console.log(`  ✅ Clients: ${clients.length} records`);

  // 6. Reservations
  const reservations = loadJSON("reservations.json");
  for (const r of reservations) {
    await db.reservation.upsert({
      where: { id: r.id },
      create: r,
      update: r,
    });
  }
  console.log(`  ✅ Reservations: ${reservations.length} records`);

  // 7. Inspections
  const inspections = loadJSON("inspections.json");
  for (const i of inspections) {
    await db.inspection.upsert({
      where: { id: i.id },
      create: i,
      update: i,
    });
  }
  console.log(`  ✅ Inspections: ${inspections.length} records`);

  // 8. Maintenance Records
  const maintenance = loadJSON("maintenance.json");
  for (const m of maintenance) {
    await db.maintenanceRecord.upsert({
      where: { id: m.id },
      create: m,
      update: m,
    });
  }
  console.log(`  ✅ MaintenanceRecords: ${maintenance.length} records`);

  // 9. Invoices
  const invoices = loadJSON("invoices.json");
  for (const i of invoices) {
    await db.invoice.upsert({
      where: { id: i.id },
      create: i,
      update: i,
    });
  }
  console.log(`  ✅ Invoices: ${invoices.length} records`);

  // 10. Vehicle Expenses
  const expenses = loadJSON("expenses.json");
  for (const e of expenses) {
    await db.vehicleExpense.upsert({
      where: { id: e.id },
      create: e,
      update: e,
    });
  }
  console.log(`  ✅ VehicleExpenses: ${expenses.length} records`);

  // 11. Audit Logs
  const auditLogs = loadJSON("auditLogs.json");
  for (const a of auditLogs) {
    await db.auditLog.upsert({
      where: { id: a.id },
      create: a,
      update: a,
    });
  }
  console.log(`  ✅ AuditLogs: ${auditLogs.length} records`);

  // Verification
  console.log("\n📊 Verification — PostgreSQL record counts:");
  const counts = {
    agencySettings: await db.agencySettings.count(),
    users: await db.user.count(),
    vehicleCategories: await db.vehicleCategory.count(),
    vehicles: await db.vehicle.count(),
    clients: await db.client.count(),
    reservations: await db.reservation.count(),
    inspections: await db.inspection.count(),
    maintenanceRecords: await db.maintenanceRecord.count(),
    invoices: await db.invoice.count(),
    vehicleExpenses: await db.vehicleExpense.count(),
    auditLogs: await db.auditLog.count(),
  };
  
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table}: ${count}`);
  }

  console.log("\n✅ Import complete! Data is now on PostgreSQL (Supabase).");
}

main()
  .catch((e) => { console.error("❌ Import error:", e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });

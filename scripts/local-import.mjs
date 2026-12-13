// Import local (bac à sable) : db/export/*.json -> Postgres local, via adapter pg.
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import fs from "fs";
import path from "path";
import { importTarget, importVehicles, validateVehicleImport, verifyImportTarget } from "./vehicle-import-agency.mjs";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
const target = importTarget(connectionString);
const adapter = new PrismaPg({ connectionString });
const db = new PrismaClient({ adapter });

const FILE_TO_MODEL = {
  "agencySettings.json": "agencySettings",
  "users.json": "user",
  "categories.json": "vehicleCategory",
  "vehicles.json": "vehicle",
  "expenses.json": "vehicleExpense",
  "clients.json": "client",
  "reservations.json": "reservation",
  "inspections.json": "inspection",
  "maintenance.json": "maintenanceRecord",
  "invoices.json": "invoice",
  "auditLogs.json": "auditLog",
};
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const revive = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) =>
  [k, typeof v === "string" && ISO.test(v) ? new Date(v) : v]));

await verifyImportTarget(db,target);
const vehicleFile = path.join("db/export","vehicles.json");
if (fs.existsSync(vehicleFile)) await validateVehicleImport(db,JSON.parse(fs.readFileSync(vehicleFile,"utf8")),target.actor);
for (const [file, model] of Object.entries(FILE_TO_MODEL)) {
  const p = path.join("db/export", file);
  if (!fs.existsSync(p)) { console.log(`- ${file} absent`); continue; }
  const rows = JSON.parse(fs.readFileSync(p, "utf8"));
  if (model === "vehicle") {
    console.log(`Véhicules : ${await importVehicles(db,rows.map(revive),target.actor)} importés`);
    continue;
  }
  let n = 0;
  for (const row of rows) {
    try { await db[model].create({ data: revive(row) }); n++; }
    catch { console.error(`  ! ${model}: ligne non importée`); }
  }
  console.log(`✓ ${model}: ${n}/${rows.length}`);
}
await db.$disconnect();

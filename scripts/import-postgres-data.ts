/**
 * Import JSON -> PostgreSQL (Supabase)
 * A lancer APRES avoir basculé .env vers Postgres et fait `npx prisma db push`
 * (les tables doivent déjà exister sur Supabase).
 */
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import { importTarget, importVehicles, validateVehicleImport, verifyImportTarget } from "./vehicle-import-agency.mjs";

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
const target = importTarget(url);
const db = new PrismaClient({ datasourceUrl: url, log: [] });

// Correspondance nom de fichier JSON -> nom du modèle Prisma.
// Respecte l'ordre de dépendance des clés étrangères.
const FILE_TO_MODEL: Record<string, string> = {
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

// Les DateTime exportés en JSON deviennent des strings ISO 8601 —
// on les reconvertit en objets Date pour que Prisma les accepte.
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
function reviveDates(_key: string, value: unknown) {
  if (typeof value === "string" && ISO_DATE_RE.test(value)) {
    return new Date(value);
  }
  return value;
}

async function main() {
  const exportDir = path.join(process.cwd(), "db", "export");
  if (!fs.existsSync(exportDir)) {
    throw new Error(`Dossier introuvable: ${exportDir}`);
  }

  await verifyImportTarget(db,target);
  const vehicleFile = path.join(exportDir,"vehicles.json");
  if (fs.existsSync(vehicleFile)) await validateVehicleImport(db,JSON.parse(fs.readFileSync(vehicleFile,"utf8"),reviveDates),target.actor);
  console.log("Import JSON -> PostgreSQL");
  let total = 0;

  for (const [fileName, model] of Object.entries(FILE_TO_MODEL)) {
    const filePath = path.join(exportDir, fileName);
    if (!fs.existsSync(filePath)) {
      console.log(`  ${fileName}: fichier absent, ignoré`);
      continue;
    }

    const raw = fs.readFileSync(filePath, "utf-8");
    const rows = JSON.parse(raw, reviveDates);

    if (rows.length === 0) {
      console.log(`  ${fileName}: 0 enregistrement, ignoré`);
      continue;
    }

    if (model === "vehicle") {
      const count = await importVehicles(db,rows,target.actor);
      console.log(`  véhicules : ${count} importés`);
      total += count;
      continue;
    }

    // @ts-ignore
    const result = await db[model].createMany({
      data: rows,
      skipDuplicates: true,
    });
    console.log(`  ${fileName} -> ${model}: ${result.count} enregistrement(s) importé(s)`);
    total += result.count;
  }

  console.log(`Terminé. ${total} enregistrement(s) importés.`);
}

main()
  .catch(() => {
    console.error("Import interrompu. Vérifiez la cible, les droits et les données.");
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
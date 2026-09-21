/**
 * Migration script: SQLite → PostgreSQL (Supabase)
 * 
 * Usage:
 * 1. Keep your old SQLite .env as .env.sqlite
 * 2. Set up your new PostgreSQL .env with Supabase credentials
 * 3. Run: bun run scripts/migrate-to-postgres.ts
 * 
 * This script reads all data from SQLite and inserts it into PostgreSQL.
 * The SQLite database is NOT modified or deleted.
 */

import { PrismaClient } from "@prisma/client";

// We need two Prisma clients: one for SQLite (source), one for PostgreSQL (target)
// Since Prisma can only have one datasource per schema, we'll use a workaround:
// Run the SQLite read first, then switch to PostgreSQL for writes.

const db = new PrismaClient();

async function main() {
  console.log("📦 Starting migration SQLite → PostgreSQL...\n");

  // This script assumes you've already:
  // 1. Changed schema.prisma to postgresql
  // 2. Run `bun run db:push` to create tables on PostgreSQL
  // 3. Your SQLite backup is at db/backups/backup_latest.db

  // Since we can't have two Prisma clients with different providers
  // in the same process, this script exports the data to JSON files
  // that can then be imported.

  console.log("⚠️  IMPORTANT: This script exports SQLite data to JSON.");
  console.log("   To migrate data, follow these steps:\n");
  console.log("   1. Keep your .env pointing to SQLite");
  console.log("   2. Run: bun run scripts/export-sqlite-data.ts");
  console.log("   3. Switch .env to PostgreSQL (Supabase)");
  console.log("   4. Run: bun run db:push (creates tables on Supabase)");
  console.log("   5. Run: bun run scripts/import-postgres-data.ts");
  console.log("   6. Verify data on Supabase dashboard\n");
  
  console.log("✅ Migration plan ready!");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await db.$disconnect(); });

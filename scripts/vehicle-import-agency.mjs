/** Shared fleet import preparation. No connection is opened with a missing confirmation. */
export function importTarget(connectionString) {
  const target = process.env.FINANCE_DB_TARGET;
  const name = process.env.FINANCE_DB_NAME;
  const host = process.env.FINANCE_DB_HOST;
  const token = process.env.FINANCE_DB_MARKER;
  const actor = process.env.FINANCE_IMPORT_ACTOR;
  if (!connectionString || !["test","development"].includes(target ?? "") || !actor ||
      !name || !host || !token || !/^[A-Za-z0-9_-]{16,128}$/.test(token)) throw new Error("Cible ou auteur d’import non confirmé.");
  const url = new URL(connectionString);
  // A client option can rewrite libpq/driver routing. Imports use a direct host.
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.hostname !== host ||
      decodeURIComponent(url.pathname.slice(1)) !== name || url.search) throw new Error("La connexion ne correspond pas à la cible directe d’import.");
  return { target, name, token, actor };
}

/** @param {import('@prisma/client').PrismaClient} db @param {ReturnType<typeof importTarget>} t */
export async function verifyImportTarget(db,t) {
  const [identity] = await db.$queryRaw`SELECT current_database() name, pg_catalog.shobj_description(oid,'pg_database') marker,
    pg_catalog.to_regclass('finance_target_guard.marker') IS NOT NULL fallback
    FROM pg_catalog.pg_database WHERE datname=current_database()`;
  if (identity?.name !== t.name) throw new Error("Base d’import refusée.");
  if (identity.marker?.startsWith("finance-nonprod:")) {
    if (identity.marker !== `finance-nonprod:${t.target}:${t.token}`) throw new Error("Base d’import refusée.");
  } else {
    if (!identity.fallback) throw new Error("Base d’import refusée.");
    const [match] = await db.$queryRaw`SELECT EXISTS (SELECT FROM finance_target_guard.marker WHERE target=${t.target} AND token=${t.token}) ok`;
    if (!match?.ok) throw new Error("Base d’import refusée.");
  }
}

/** @param {import('@prisma/client').PrismaClient} db @param {Record<string,any>[]} rows @param {string} actor */
export async function validateVehicleImport(db,rows,actor) {
  const user = await db.user.findUnique({ where:{id:actor}, select:{role:true, active:true, agencyAccess:{select:{agencyId:true}}} });
  if (!user?.active || user.role !== "admin") throw new Error("L’auteur de l’import véhicules doit être administrateur actif.");
  const allowed = new Set(user.agencyAccess.map(a=>a.agencyId));
  const today = new Intl.DateTimeFormat("fr-CA",{timeZone:"Africa/Casablanca",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  for (const row of rows) {
    const on = row.agencyEffectiveOn;
    if (typeof row.agencyId !== "string" || !allowed.has(row.agencyId) || typeof on !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(on) || !Number.isFinite(Date.parse(on)) ||
        new Date(on).toISOString().slice(0,10)!==on || on>today) {
      throw new Error("Chaque véhicule importé doit avoir une agence autorisée et une date d’effet civile.");
    }
  }
}

/** @param {import('@prisma/client').PrismaClient} db @param {Record<string,any>[]} rows @param {string} actor */
export async function importVehicles(db,rows,actor) {
  return db.$transaction(async tx => {
    let count=0;
    for (const {agencyEffectiveOn,...vehicle} of rows) {
      const {count:added}=await tx.vehicle.createMany({data:[vehicle],skipDuplicates:true});
      if (!added) continue;
      const created=await tx.vehicle.findUniqueOrThrow({where:{plate:vehicle.plate},select:{id:true}});
      await tx.$executeRaw`INSERT INTO finance.fleet_period (vehicle_id,agency_id,starts_on,created_by)
        VALUES (${created.id},${vehicle.agencyId},${agencyEffectiveOn}::date,${actor})`;
      count+=added;
    }
    return count;
  });
}

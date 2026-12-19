/** Shared import safety checks. No connection is opened with a missing confirmation. */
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

/** Importing vehicles requires an active administrator. */
export async function validateImportActor(db, actor) {
  const user = await db.user.findUnique({ where: { id: actor }, select: { role: true, active: true } });
  if (!user?.active || user.role !== "admin") throw new Error("L’auteur de l’import véhicules doit être administrateur actif.");
}

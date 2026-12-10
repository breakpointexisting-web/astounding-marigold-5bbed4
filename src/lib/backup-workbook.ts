import type { VerifiedClaims } from "./backup-supabase-auth";
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { FUSEAU_MAROC, instantEnMaroc } from "@/lib/date-maroc";
import { backupTables, type BackupTable } from "./backup-catalog";
import { backupColumns, frenchHeaders } from "./backup-columns";

const PAGE_SIZE = 1000;
const MAX_ROWS = 75000;
const MAX_TEXT_BYTES = 24 * 1024 * 1024;
const MAX_DOWNLOAD = 4 * 1024 * 1024;
const MAX_CELL = 32767;
const APP = "AHMED-RED-CARS";
type ExportCode = "INVALID" | "RLS" | "MISSING" | "VOLUME" | "CELL" | "COUNT";

export class BackupError extends Error {
  constructor(public readonly code: ExportCode, public readonly tables: string[] = []) {
    super(code);
  }
}

const models = new Map(Prisma.dmmf.datamodel.models.map(model => [model.name, model]));
const identifier = (name: string) => Prisma.raw('"' + name.replaceAll('"', '""') + '"');
const relation = (name: string) => Prisma.sql`"public".${identifier(name)}`;
const formatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: FUSEAU_MAROC, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "shortOffset",
});
const dateOnlyColumns = new Set(["firstDueDate", "paidDate", "dateDebut", "dateFin"]);
const jsonTextColumns = new Set(["checklist", "damages", "lines", "options", "preparedData"]);

function redactAttachment(key: string, value: unknown) {
  if (/^(?:signature|croquis|storage[_-]?path|(?:signed|upload|download)[_-]?url|file[_-]?url|password|token)$/i.test(key)) return undefined;
  if (typeof value === "string" && /^data:[^,]*,/i.test(value)) return undefined;
  if (typeof value === "string" && /\/storage\/v1\/object\/(?:sign|authenticated)\//i.test(value)) return undefined;
  return value;
}

function cell(value: unknown, column: string, table: string): ExcelJS.CellValue {
  if (value == null || redactAttachment("", value) === undefined) return null;
  if (value instanceof Date) {
    return dateOnlyColumns.has(column) ? value.toISOString().slice(0, 10) : formatter.format(value);
  }
  if (Prisma.Decimal.isDecimal(value)) return value.toNumber();
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number" || typeof value === "boolean") return value;
  let str: string | undefined;
  if (typeof value === "string") {
    str = value;
    if (jsonTextColumns.has(column)) {
      try { str = JSON.stringify(JSON.parse(value), redactAttachment); } catch { /* historique en texte libre */ }
    }
  } else str = JSON.stringify(value, redactAttachment);
  if (str === undefined) return null;
  if (/^[\s\u200B-\u200F\uFEFF]*[=+@-]/u.test(str)) str = "'" + str;
  if (str.length > MAX_CELL) throw new BackupError("CELL", [table]);
  return str;
}

function civilDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BackupError("INVALID");
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) throw new BackupError("INVALID");
  return date;
}

export function parseBackupRequest(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new BackupError("INVALID");
  const { table, from, to } = input as Record<string, unknown>;
  if (Object.keys(input).some(key => !["table", "from", "to"].includes(key))) throw new BackupError("INVALID");
  const target = backupTables.find(row => row[0] === table);
  if (table !== "all" && !target) throw new BackupError("INVALID");
  if (from === undefined && to === undefined) return { tables: target ? [target] : backupTables };
  if (!target?.[4]) throw new BackupError("INVALID");
  const start = civilDate(from), end = civilDate(to);
  if (start > end) throw new BackupError("INVALID");
  end.setUTCDate(end.getUTCDate() + 1);
  if (end.getUTCFullYear() > 9999) throw new BackupError("INVALID");
  const bounds = dateOnlyColumns.has(target[4]) ? [start, end] :
    [start, end].map(date => instantEnMaroc({ annee: date.getUTCFullYear(), mois: date.getUTCMonth() + 1, jour: date.getUTCDate() }));
  if (!bounds[0] || !bounds[1]) throw new BackupError("INVALID");
  return { tables: [target], bounds: bounds as [Date, Date] };
}

type CatalogRow = { name: string; rls: boolean; canSelect: boolean; backupPolicy: boolean; backupExpression: string | null; restrictivePolicy: boolean; otherPolicy: boolean };

type ExportInput = ReturnType<typeof parseBackupRequest>;

function descriptor(entry: BackupTable) {
  const model = models.get(entry[1])!;
  const fields = backupColumns[model.name].split(" ").map(name => {
    const field = model.fields.find(f => f.name === name)!;
    const dbName = field.dbName ?? name;
    return { name, dbName, sql: identifier(dbName) };
  });
  return { entry, table: model.dbName ?? model.name, fields };
}

const humanize = (value: string) => (value[0].toUpperCase() + value.slice(1)).replace(/([a-zà-ÿ])([A-Z])/g, "$1 $2");
const labels = [
  ["clientId", "Client", "Nom du client associé", Prisma.sql`coalesce(nullif(ref."companyName", ''), concat_ws(' ', ref."firstName", ref."lastName"))`],
  ["vehicleId", "Vehicle", "Véhicule associé", Prisma.sql`concat_ws(' · ', ref."plate", concat_ws(' ', ref."brand", ref."model"))`],
  ["reservationId", "Reservation", "Référence de réservation", Prisma.sql`ref."reference"`],
  ["categoryId", "VehicleCategory", "Nom de catégorie", Prisma.sql`ref."name"`],
] as const;

export async function generateBackup(input: ExportInput, admin: { id: string; agency: string }, claims?: VerifiedClaims) {
  const { agency } = admin;
  const workbook = new ExcelJS.Workbook();
  const now = new Date();
  const summary = workbook.addWorksheet("Résumé", { views: [{ state: "frozen", ySplit: 1 }] });
  summary.columns = [{ header: "Élément", width: 36 }, { header: "Valeur", width: 60 }];
  summary.addRows([
    ["Application", APP], ["Date de génération", formatter.format(now)], ["Fuseau horaire", FUSEAU_MAROC],
    ["Périmètre", "Données métier autorisées. Pièces jointes, signatures et secrets exclus."],
    ["Table", "Nombre de lignes"],
  ]);
  if (input.bounds) summary.addRow(["Période", "Filtre appliqué sur : " + input.tables[0][5]]);
  let size = 0;
  let totalRows = 0;
  const selected = input.tables.map(descriptor);

  await db.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (claims) {
      await tx.$executeRaw`SET LOCAL ROLE atlas_backup_readonly`;
      await tx.$queryRaw`SELECT set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
      const [current] = await tx.$queryRaw<{ valid: boolean }[]>`
        SELECT EXISTS (SELECT 1 FROM public."User"
          WHERE id = ${admin.id} AND agency = ${agency} AND active = true AND role = 'admin')
          AND current_user = 'atlas_backup_readonly'
          AND (SELECT NOT rolsuper AND NOT rolbypassrls AND NOT rolcanlogin FROM pg_roles WHERE rolname = current_user)
          AS valid
      `;
      if (!current?.valid) throw new BackupError("RLS");
    }
    // Fail closed even if the existing connection is an owner or has BYPASSRLS.
    // This application session does not supply a Supabase JWT to apply RLS policies.
    const catalog = await tx.$queryRaw<CatalogRow[]>`
      SELECT c.relname AS name, c.relrowsecurity AS rls, has_any_column_privilege(c.oid, 'SELECT') AS "canSelect",
        EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid
          AND p.polname = 'atlas_backup_verified' AND p.polcmd = 'r' AND p.polpermissive
          AND p.polroles = ARRAY[(SELECT oid FROM pg_roles WHERE rolname = 'atlas_backup_readonly')]) AS "backupPolicy",
        (SELECT pg_get_expr(p.polqual, p.polrelid) FROM pg_policy p
          WHERE p.polrelid = c.oid AND p.polname = 'atlas_backup_verified') AS "backupExpression",
        EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid
          AND (0::oid = ANY(p.polroles) OR (SELECT oid FROM pg_roles WHERE rolname = 'atlas_backup_readonly') = ANY(p.polroles))
          AND p.polcmd IN ('r', '*') AND NOT p.polpermissive) AS "restrictivePolicy",
        EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid
          AND (0::oid = ANY(p.polroles) OR (SELECT oid FROM pg_roles WHERE rolname = 'atlas_backup_readonly') = ANY(p.polroles))
          AND p.polcmd IN ('r', '*') AND p.polname <> 'atlas_backup_verified') AS "otherPolicy"
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    `;
    const access = new Map(catalog.map(row => [row.name, row]));
    if (claims && (!access.has("User") || access.get("User")!.rls)) throw new BackupError("RLS", ["users"]);
    const missing = selected.filter(t => !access.has(t.table));
    const forbidden = selected.filter(t => {
      const row = access.get(t.table);
      if (!row) return false;
      if (!row.rls) return !row.canSelect || t.table.startsWith("Tasrih") || t.table === "AgencySettings" || t.fields.some(field => field.name === "agencyId");
      if (!claims || !row.backupPolicy || row.restrictivePolicy ||
          row.otherPolicy) return true;
      const safeId = admin.id.replaceAll("'", "''");
      const auth = `(auth.uid() = '${claims.sub}'::uuid)`;
      const scope = t.fields.some(field => field.name === "agencyId") ? ` AND (u.agency = ${t.table}.agency_id)` : "";
      const linked = `(EXISTS ( SELECT 1 FROM "User" u WHERE ((u.id = '${safeId}'::text) AND (u.active = true) AND (u.role = 'admin'::text)${scope})))`;
      const expected = `(${auth} AND ${linked})`;
      const actual = row.backupExpression?.replace("public.current_agency()", "current_agency()")
        .replace('public."User"', '"User"').replace(/\s+/g, " ").trim();
      return actual !== expected;
    });
    if (forbidden.length) throw new BackupError("RLS", forbidden.map(t => t.entry[0]));
    if (missing.length) throw new BackupError("MISSING", missing.map(t => t.entry[0]));
    for (const { entry, table, fields } of selected) {
      const protectedTable = access.get(table)!.rls;
      if (protectedTable) {
        // The JWT was verified by Supabase Auth before this transaction.
        // A transaction-local role and claim context ensure PostgreSQL applies RLS.
        const [{ allowed }] = await tx.$queryRaw<{ allowed: boolean }[]>`
          SELECT current_user = 'atlas_backup_readonly'
            AND row_security_active(${'public.' + '"' + table.replaceAll('"', '""') + '"'}::regclass)
            AND (SELECT NOT rolsuper AND NOT rolbypassrls FROM pg_roles WHERE rolname = current_user)
            AND has_column_privilege(current_user, 'public."User"', 'id', 'SELECT')
            AND has_column_privilege(current_user, 'public."User"', 'active', 'SELECT')
            AND has_column_privilege(current_user, 'public."User"', 'role', 'SELECT')
            AND ${Prisma.join(fields.map(field =>
              Prisma.sql`has_column_privilege(current_user, ${'public.' + '"' + table.replaceAll('"', '""') + '"'}::regclass, ${field.dbName}, 'SELECT')`), " AND ")} AS allowed
        `;
        if (!allowed) throw new BackupError("RLS", [entry[0]]);
      }
      const dateColumn = fields.find(f => f.name === entry[4]);
      const scope = fields.find(f => f.name === "agencyId");
      const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];
      if (scope) conditions.push(Prisma.sql`src.${scope.sql} = ${agency}`);
      if (input.bounds && dateColumn) {
        const bound = (date: Date) => {
          const stamp = date.toISOString();
          if (dateOnlyColumns.has(dateColumn.name)) return Prisma.sql`${stamp.slice(0, 10)}::date`;
          if (dateColumn.name === "dateHeure") return Prisma.sql`${stamp}::timestamptz`;
          return Prisma.sql`(${stamp}::timestamptz AT TIME ZONE 'UTC')`;
        };
        conditions.push(Prisma.sql`src.${dateColumn.sql} >= ${bound(input.bounds[0])} AND src.${dateColumn.sql} < ${bound(input.bounds[1])}`);
      }
      const where = Prisma.join(conditions, " AND ");
      const [{ count }] = await tx.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) FROM ${relation(table)} src WHERE ${where}
      `;
      if (count > BigInt(MAX_ROWS - totalRows) || count > BigInt(1048575)) throw new BackupError("VOLUME", [entry[0]]);
      const columns = fields.map(f => ({ key: f.name, header: frenchHeaders[f.name] ?? humanize(f.name),
        expression: Prisma.sql`src.${f.sql} AS ${identifier(f.name)}` }));
      for (const [key, refTable, header, expression] of labels) {
        const foreign = fields.find(f => f.name === key), allowed = access.get(refTable);
        if (protectedTable || !foreign || !allowed?.canSelect || allowed.rls) continue;
        const output = key + "Label";
        columns.splice(columns.findIndex(col => col.key === key) + 1, 0, {
          key: output, header,
          expression: Prisma.sql`(SELECT ${expression} FROM ${relation(refTable)} ref WHERE ref."id" = src.${foreign.sql}) AS ${identifier(output)}`,
        });
      }
      const sheet = workbook.addWorksheet(entry[2], { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = columns.map(({ key, header }) => ({ key, header, width: Math.max(16, Math.min(32, header.length + 2)) }));
      sheet.getRow(1).font = { bold: true };
      let cursor: string | undefined;
      let written = 0;
      for (;;) {
        const id = table === entry[1] ? Prisma.sql`${cursor}` : Prisma.sql`${cursor}::uuid`;
        const next = cursor === undefined ? Prisma.empty : Prisma.sql` AND src."id" > ${id}`;
        const rows: Record<string, unknown>[] = await tx.$queryRaw`
          SELECT ${Prisma.join(columns.map(c => c.expression))} FROM ${relation(table)} src
          WHERE ${where}${next} ORDER BY src."id" LIMIT ${PAGE_SIZE}
        `;
        for (const row of rows) {
          const cells = columns.map(col => cell(row[col.key], col.key, entry[0]));
          size += cells.reduce<number>((bytes, value) => bytes + (typeof value === "string" ? Buffer.byteLength(value) + 12 : 16), 0);
          if (size > MAX_TEXT_BYTES) throw new BackupError("VOLUME", [entry[0]]);
          sheet.addRow(cells);
        }
        written += rows.length;
        if (rows.length < PAGE_SIZE) break;
        cursor = String(rows[rows.length - 1].id);
      }
      if (BigInt(written) !== count) throw new BackupError("COUNT", [entry[0]]);
      totalRows += written;
      sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, sheet.rowCount), column: columns.length } };
      summary.addRow([entry[2], written]);
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 40000 });

  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  if (bytes.byteLength > MAX_DOWNLOAD) throw new BackupError("VOLUME");
  const date = formatter.format(now).slice(0, 16).replace(" ", "_").replace(":", "h");
  const prefix = input.tables.length === 1 ? "export_" + input.tables[0][0] : "sauvegarde";
  return { bytes, filename: `${prefix}_${APP}_${date}.xlsx` };
}

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { isCivilDate } from "@/lib/vehicle-finance";
import { financeDb } from "./access";
import { dateDuJourMaroc } from "@/lib/date-maroc";

const civil = z.string().refine(isCivilDate);
const id = z.string().trim().min(1).max(150);
const amount = z.string().regex(/^\d{1,11}(?:\.\d{1,2})?$/);
const nullableAmount = z.union([amount, z.null()]);
const signedAmount = z.union([z.string().regex(/^-?\d{1,11}(?:\.\d{1,2})?$/), z.null()]);
const percent = nullableAmount.refine(v => v === null || Number(v) <= 100);
const period = { startsOn:civil, endsBefore:civil };
export const configInput = z.discriminatedUnion("action", [
  z.object({ action:z.literal("read"), agencyId:id, vehicleId:id.optional(), page:z.number().int().min(0).max(10000).default(0) }),
  z.object({ action:z.literal("cost"), agencyId:id, vehicleId:id, label:z.string().trim().min(1).max(180),
    category:z.enum(["insurance","vignette","inspection","financing_interest","amortization","lease_payment","other"]),
    amountHT:amount, source:z.enum(["invoice","contract","estimate"]), status:z.enum(["justified","estimated"]),
    frequency:z.enum(["once","monthly","quarterly","annual"]), ...period,
    evidenceRef:z.string().trim().max(250).nullable(), expenseId:id.nullable(),
    confirmedDistinct:z.literal(true) }),
  z.object({ action:z.literal("coverage"), agencyId:id, vehicleId:id, ...period,
    category:z.enum(["insurance","vignette","inspection","financing","maintenance","claim","infraction","other"]),
    status:z.enum(["attested","not_applicable"]) }),
  z.object({ action:z.literal("thresholds"), agencyId:id, lossBelowHT:signedAmount, profitableFromHT:signedAmount,
    underutilizationPct:percent, troughPct:percent, peakPct:percent }),
]).superRefine((v, ctx) => {
  if ("startsOn" in v && v.startsOn >= v.endsBefore) ctx.addIssue({ code:"custom", message:"Période invalide." });
  if (v.action === "cost") {
    if (v.source === "estimate" && v.status !== "estimated") ctx.addIssue({ code:"custom", message:"Une estimation doit être indiquée comme estimée." });
    if (v.frequency === "once" && Date.parse(v.endsBefore) - Date.parse(v.startsOn) !== 86400000)
      ctx.addIssue({code:"custom",message:"Un coût ponctuel couvre un jour."});
    if (v.category === "lease_payment" && v.frequency !== "monthly")
      ctx.addIssue({code:"custom",message:"Le crédit-bail doit être mensuel."});
  }
  if (v.action === "thresholds") {
    if (v.lossBelowHT !== null && v.profitableFromHT !== null && Number(v.lossBelowHT) >= Number(v.profitableFromHT))
      ctx.addIssue({code:"custom",message:"Seuils de marge incohérents."});
    if (v.troughPct !== null && v.peakPct !== null && Number(v.troughPct) >= Number(v.peakPct))
      ctx.addIssue({code:"custom",message:"Seuils d’occupation incohérents."});
  }
});
export type ConfigInput = z.infer<typeof configInput>;

export async function readConfig(agencyId:string, vehicleId:string|undefined, page:number) {
  const db = financeDb();
  const today = dateDuJourMaroc();
  const [vehicles, thresholds, costs, coverage] = await Promise.all([
    db.$queryRaw<Array<{id:string;label:string}>>`SELECT v.id, concat_ws(' · ', v.brand, v.model, v.plate) AS label
      FROM public."Vehicle" v WHERE EXISTS (
        SELECT FROM finance.fleet_period f WHERE f.vehicle_id=v.id AND f.agency_id=${agencyId}
        AND f.starts_on<=${today}::date AND (f.ends_before IS NULL OR f.ends_before>${today}::date)) ORDER BY v.plate`,
    db.$queryRaw`SELECT loss_below_ht::text AS "lossBelowHT", profitable_from_ht::text AS "profitableFromHT",
      underutilization_below_pct::text AS "underutilizationPct", trough_below_pct::text AS "troughPct",
      peak_from_pct::text AS "peakPct" FROM finance.alert_settings WHERE agency_id=${agencyId}`,
    vehicleId ? db.$queryRaw`SELECT c.id,c.category,c.label,c.amount_ht::text AS "amountHT",c.frequency,
      c.source_kind AS source,c.evidence_status AS status,c.evidence_ref AS "evidenceRef",
      c.starts_on::text AS "startsOn",c.ends_before::text AS "endsBefore",c.expense_id AS "expenseId"
      FROM finance.cost c JOIN finance.fleet_period f ON f.vehicle_id=c.vehicle_id AND f.agency_id=${agencyId}
      AND f.starts_on<=c.starts_on AND (f.ends_before IS NULL OR f.ends_before>=c.ends_before)
      WHERE c.vehicle_id=${vehicleId} ORDER BY c.starts_on DESC,c.id LIMIT 26 OFFSET ${page*25}` : Promise.resolve([]),
    vehicleId ? db.$queryRaw`SELECT c.category,c.status,c.starts_on::text AS "startsOn",c.ends_before::text AS "endsBefore"
      FROM finance.cost_coverage c JOIN finance.fleet_period f ON f.vehicle_id=c.vehicle_id AND f.agency_id=${agencyId}
      AND f.starts_on<=c.starts_on AND (f.ends_before IS NULL OR f.ends_before>=c.ends_before)
      WHERE c.vehicle_id=${vehicleId} ORDER BY c.starts_on DESC,c.category LIMIT 26 OFFSET ${page*25}` : Promise.resolve([]),
  ]);
  if (vehicleId && !vehicles.some(v=>v.id===vehicleId)) return null;
  return { vehicles, thresholds:(thresholds as unknown[])[0] ?? null, costs, coverage };
}

export async function saveConfig(userId:string, input:Exclude<ConfigInput,{action:"read"}>) {
  const db=financeDb();
  if (input.action === "thresholds") {
    await db.$executeRaw`INSERT INTO finance.alert_settings
      (agency_id,loss_below_ht,profitable_from_ht,underutilization_below_pct,trough_below_pct,peak_from_pct)
      SELECT ${input.agencyId},${input.lossBelowHT}::numeric,${input.profitableFromHT}::numeric,
        ${input.underutilizationPct}::numeric,${input.troughPct}::numeric,${input.peakPct}::numeric
      WHERE EXISTS (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${input.agencyId})
      ON CONFLICT (agency_id) DO UPDATE SET loss_below_ht=EXCLUDED.loss_below_ht,
        profitable_from_ht=EXCLUDED.profitable_from_ht,underutilization_below_pct=EXCLUDED.underutilization_below_pct,
        trough_below_pct=EXCLUDED.trough_below_pct,peak_from_pct=EXCLUDED.peak_from_pct`;
    return true;
  }
  return db.$transaction(async tx => {
    // A historical transfer
    // must be split at the agency boundary so a role cannot enter another agency’s costs.
    const valid=await tx.$queryRaw<Array<{id:string}>>`SELECT v.id FROM public."Vehicle" v
      JOIN finance.fleet_period f ON f.vehicle_id=v.id AND f.agency_id=${input.agencyId}
      WHERE v.id=${input.vehicleId}
      AND f.starts_on<=${input.startsOn}::date AND (f.ends_before IS NULL OR f.ends_before>=${input.endsBefore}::date)
      AND EXISTS (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${input.agencyId})`;
    if (!valid.length) return false;
    if (input.action === "coverage") {
      await tx.$executeRaw`INSERT INTO finance.cost_coverage (vehicle_id,category,starts_on,ends_before,status,created_by)
        VALUES (${input.vehicleId},${input.category},${input.startsOn}::date,${input.endsBefore}::date,${input.status},${userId})`;
    } else {
      if (input.expenseId) {
        const linked=await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM public."VehicleExpense"
          WHERE id=${input.expenseId} AND "vehicleId"=${input.vehicleId} AND "amountHT"::numeric=${input.amountHT}::numeric`;
        if (!linked.length) return false;
      }
      await tx.$executeRaw`INSERT INTO finance.cost
        (id,vehicle_id,category,label,amount_ht,source_kind,evidence_status,evidence_ref,expense_id,frequency,starts_on,ends_before,created_by)
        VALUES (${randomUUID()},${input.vehicleId},${input.category},${input.label},${input.amountHT}::numeric,
          ${input.source},${input.status},${input.evidenceRef},${input.expenseId},${input.frequency},
          ${input.startsOn}::date,${input.endsBefore}::date,${userId})`;
    }
    return true;
  }, { isolationLevel:Prisma.TransactionIsolationLevel.Serializable });
}

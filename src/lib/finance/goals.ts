import { z } from "zod";
import { db } from "@/lib/db";
import { financeDb } from "./access";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { readReport } from "./report";

const value=z.string().regex(/^\d{1,11}(?:\.\d{1,2})?$/).refine(v=>Number(v)>0);
export const goalsInput=z.discriminatedUnion("action",[
  z.object({action:z.literal("read"),agencyId:z.string().trim().min(1).max(150),month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/)}),
  z.object({action:z.literal("save"),agencyId:z.string().trim().min(1).max(150),month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/),
    revenueHT:z.union([value,z.null()]),utilizationPct:z.union([value.refine(v=>Number(v)<=100),z.null()])})
    .refine(v=>v.revenueHT!==null || v.utilizationPct!==null),
]);
export type GoalInput=z.infer<typeof goalsInput>;
export type Goal={version:number;revenueHT:string|null;utilizationPct:string|null;recordedAt:Date};

export async function getGoals(agencyId:string,month:string,userId:string) {
  const goals=await financeDb().$queryRaw<Goal[]>`SELECT version, revenue_ht::text AS "revenueHT",
      utilization_pct::text AS "utilizationPct", recorded_at AS "recordedAt"
    FROM finance.monthly_goal_version WHERE agency_id=${agencyId} AND month_on=${month}::date
    AND EXISTS (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${agencyId})
    ORDER BY version DESC LIMIT 100`;
  const settings=await db.agencySettings.findUnique({where:{id:"singleton"},select:{tvaRate:true}});
  const taxRate=settings?.tvaRate;
  const tvaRate=taxRate !== undefined && Number.isFinite(taxRate) && taxRate>=0 ? taxRate : null;
  const today=dateDuJourMaroc();
  if (month>today) return {goals,current:null,tvaRate};
  const [year,m]=month.split("-").map(Number);
  const end=new Date(Date.UTC(year,m,0)).toISOString().slice(0,10);
  const through=today<end?today:end;
  const current=await readReport(userId,{agencyId,period:{from:month,through},mode:"prorata",page:0},"summary");
  return {goals,current,tvaRate};
}

export async function saveGoal(userId:string,input:Extract<GoalInput,{action:"save"}>) {
  const db=financeDb();
  // One advisory lock per agency and month prevents two administrators from
  // assigning the same version; the old versions remain untouched.
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.agencyId+"|"+input.month},0))::text`;
    const [row]=await tx.$queryRaw<Array<{version:number}>>`INSERT INTO finance.monthly_goal_version
      (agency_id,month_on,version,revenue_ht,utilization_pct,recorded_by)
      SELECT ${input.agencyId},${input.month}::date,
        coalesce((SELECT max(version) FROM finance.monthly_goal_version WHERE agency_id=${input.agencyId} AND month_on=${input.month}::date),0)+1,
        ${input.revenueHT}::numeric,${input.utilizationPct}::numeric,${userId}
      WHERE EXISTS (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${input.agencyId})
      RETURNING version`;
    return row?.version ?? null;
  });
}


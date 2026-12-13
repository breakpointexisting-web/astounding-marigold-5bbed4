import { Prisma } from "@prisma/client";
import { z } from "zod";
import { dateDuJourMaroc, FUSEAU_MAROC } from "@/lib/date-maroc";
import { isCivilDate } from "@/lib/vehicle-finance";
import { financeDb } from "./access";

const date = z.string().refine(isCivilDate);
export const reportInput = z.object({
  agencyId: z.string().min(1).max(150),
  period: z.object({ from: date, through: date }).refine(
    p => p.from <= p.through && p.through <= dateDuJourMaroc() &&
      Date.parse(p.through) - Date.parse(p.from) <= 366 * 86400000,
  ),
  mode: z.enum(["prorata", "departure", "cash"]).default("prorata"),
  vehicleId: z.string().min(1).max(150).optional(),
  page: z.number().int().nonnegative().max(50000).default(0),
});

export type ReportInput = z.infer<typeof reportInput>;
export function previousPeriod({ from, through }: ReportInput["period"]) {
  const start = new Date(from);
  const end = new Date(through);
  const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
  if (start.getUTCDate() === 1 && start.getUTCMonth() === end.getUTCMonth() &&
      start.getUTCFullYear() === end.getUTCFullYear()) {
    const previous = Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1);
    const complete = end.getUTCDate() === new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth()+1,0)).getUTCDate();
    return { from: iso(previous), through: iso(complete ? +start-86400000 : Math.min(previous + +end - +start, +start - 86400000)) };
  }
  const length = +end - +start + 86400000;
  return { from: iso(+start - length), through: iso(+start - 86400000) };
}

/** All metrics and source attribution live in this query. Intervals are [start,end). */
export function reportQuery(userId: string, input: ReportInput, kind: "summary" | "search" | "detail") {
  const { agencyId, period: { from, through }, mode, vehicleId, page } = input;
  return Prisma.sql`
WITH params AS (
  SELECT ${agencyId}::text agency, ${mode}::text mode, ${from}::date first_day, ${through}::date last_day,
    ${FUSEAU_MAROC}::text tz, current_timestamp at time zone 'UTC' AS now_at
  WHERE EXISTS (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${agencyId})
), bounds AS (
  SELECT p.*, (first_day::timestamp AT TIME ZONE tz) AT TIME ZONE 'UTC' AS lo,
    least(((last_day + 1)::timestamp AT TIME ZONE tz) AT TIME ZONE 'UTC', now_at) AS hi FROM params p
), periods AS (
  SELECT f.vehicle_id, f.agency_id, f.starts_on, f.ends_before,
    tsrange((f.starts_on::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC',
      (f.ends_before::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC', '[)') AS stint
  FROM finance.fleet_period f JOIN bounds b ON b.agency=f.agency_id
  WHERE (${vehicleId ?? null}::text IS NULL OR f.vehicle_id=${vehicleId ?? null})
), scoped AS (
  SELECT DISTINCT p.vehicle_id FROM periods p CROSS JOIN bounds b
  WHERE p.stint && tsrange(b.lo,b.hi,'[)')
), leases AS (
  SELECT r.id, r.reference, r."vehicleId" vehicle_id, r.status, r."startDate" planned,
    r."actualStartDate" dep, coalesce(r."actualEndDate",r."endDate") ret,
    r."totalTTC"::numeric ttc,
    CASE WHEN r."tvaRate" BETWEEN 0 AND 1 AND r."tvaAmount">0 AND r."subtotalHT"+r."tvaAmount"=r."totalTTC"
      THEN CASE
        WHEN abs(r."subtotalHT" - r."totalTTC"::numeric/(1+r."tvaRate"::numeric))<1
          THEN r."totalTTC"::numeric/(1+r."tvaRate"::numeric)
        ELSE r."subtotalHT"::numeric END
      WHEN r."totalTTC"=0 THEN 0
      ELSE NULL END ht
  FROM public."Reservation" r JOIN scoped s ON s.vehicle_id=r."vehicleId"
  CROSS JOIN bounds b
  WHERE r.status IN ('active','completed') AND r."actualStartDate" IS NOT NULL
    AND coalesce(r."actualEndDate",r."endDate")>r."actualStartDate"
    AND (r.status<>'completed' OR r."actualEndDate" IS NOT NULL)
    AND EXISTS (SELECT FROM periods p WHERE p.vehicle_id=s.vehicle_id
      AND p.stint @> tsrange(r."actualStartDate",coalesce(r."actualEndDate",r."endDate"),'[)'))
), slices AS (
  SELECT l.*, greatest(dep,b.lo) a, least(ret,b.hi) z,
    extract(epoch FROM ret-dep)::numeric/86400 duration_days
  FROM leases l CROSS JOIN bounds b
  WHERE b.mode='prorata' AND l.dep<b.hi AND l.ret>b.lo
), weights AS (
  SELECT s.*,
    extract(epoch FROM a-dep)::numeric/86400 da, extract(epoch FROM z-dep)::numeric/86400 dz
  FROM slices s
), revenue AS (
  SELECT w.id,w.id source_id,w.reference,w.vehicle_id,w.a AS at,
    (least(dz,floor(duration_days))-least(da,floor(duration_days))
      +coalesce((greatest(0,dz-floor(duration_days))-greatest(0,da-floor(duration_days))) /
          nullif(duration_days-floor(duration_days),0),0))/ceil(duration_days) AS share,
    w.ht,w.ttc FROM weights w
  UNION ALL
  SELECT l.id,l.id,l.reference,l.vehicle_id,l.dep,1,l.ht,l.ttc FROM leases l CROSS JOIN bounds b
  WHERE b.mode='departure' AND l.dep>=b.lo AND l.dep<b.hi
  UNION ALL
  SELECT p.id,l.id,l.reference,l.vehicle_id,p."occurredAt",p.amount::numeric/nullif(l.ttc,0),l.ht,l.ttc
  FROM public."RentalPaymentHistory" p JOIN leases l ON l.id=p."reservationId"
  CROSS JOIN bounds b WHERE b.mode='cash' AND p."occurredAt">=b.lo AND p."occurredAt"<b.hi
), home AS (
  SELECT p.vehicle_id, tick.day::date AS day
  FROM periods p CROSS JOIN bounds b
  CROSS JOIN LATERAL generate_series(greatest(p.starts_on,b.first_day)::timestamp,
    least(coalesce(p.ends_before-1,b.last_day),b.last_day)::timestamp,interval '1 day') tick(day)
), civil AS (
  SELECT h.vehicle_id,h.day,
    (h.day::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC' a,
    ((h.day+1)::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC' z,b.hi
  FROM home h CROSS JOIN bounds b
), blocks AS (
  SELECT d.vehicle_id, tsrange((d.starts_on::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC',
     (d.ends_before::timestamp AT TIME ZONE b.tz) AT TIME ZONE 'UTC','[)') span
  FROM finance.downtime d JOIN scoped s USING (vehicle_id) CROSS JOIN bounds b
  UNION ALL
  SELECT z.vehicle_id,tsrange(z.immobilisation_debut AT TIME ZONE 'UTC',
    z.immobilisation_fin_reelle AT TIME ZONE 'UTC','[)')
  FROM public.sinistres z JOIN scoped s USING (vehicle_id) JOIN bounds b ON b.agency=z.agency_id
  WHERE z.immobilisation_debut IS NOT NULL AND (z.immobilisation_fin_reelle IS NULL OR z.immobilisation_fin_reelle>=z.immobilisation_debut)
), calendar AS (
 SELECT c.vehicle_id,c.day,c.a,c.z,
   tsmultirange(tsrange(c.a,least(c.z,c.hi),'[)')) -
    coalesce((SELECT range_agg(k.span * tsrange(c.a,least(c.z,c.hi),'[)')) FROM blocks k WHERE k.vehicle_id=c.vehicle_id AND k.span && tsrange(c.a,least(c.z,c.hi),'[)')), '{}'::tsmultirange) available,
    coalesce((SELECT range_agg(tsrange(l.dep,l.ret,'[)') * tsrange(c.a,least(c.z,c.hi),'[)')) FROM leases l
      WHERE l.vehicle_id=c.vehicle_id AND l.dep<least(c.z,c.hi) AND l.ret>c.a),'{}'::tsmultirange) rented
 FROM civil c WHERE c.a<c.hi
), usage AS (
  SELECT vehicle_id,
    sum(coalesce((SELECT sum(extract(epoch FROM upper(x)-lower(x))) FROM unnest(available) x),0)/extract(epoch FROM z-a)) available,
    sum(coalesce((SELECT sum(extract(epoch FROM upper(x)-lower(x))) FROM unnest(available*rented) x),0)/extract(epoch FROM z-a)) rented
  FROM calendar GROUP BY vehicle_id
), charge AS (
  SELECT c.vehicle_id,k.id,k.label,'registry'::text source,k.evidence_status='estimated' estimated,c.day,
    k.amount_ht / (n.finish-n.start_on)::numeric ht
  FROM calendar c JOIN finance.cost k ON k.vehicle_id=c.vehicle_id AND c.day>=k.starts_on AND c.day<k.ends_before
  CROSS JOIN LATERAL (SELECT CASE k.frequency WHEN 'monthly' THEN 1 WHEN 'quarterly' THEN 3 WHEN 'annual' THEN 12 END AS step) f
  CROSS JOIN LATERAL (SELECT (extract(year FROM age(c.day,k.starts_on))*12 + extract(month FROM age(c.day,k.starts_on)))::int AS m) age_months
  CROSS JOIN LATERAL (SELECT greatest(0,m/nullif(step,0)) AS idx) i
  CROSS JOIN LATERAL (SELECT CASE WHEN c.day >= (k.starts_on+make_interval(months => (idx+1)*step))::date THEN idx+1 ELSE idx END AS ix) cursor_cycle
  CROSS JOIN LATERAL (SELECT coalesce((k.starts_on+make_interval(months=>ix*step))::date,k.starts_on) start_on,
    coalesce((k.starts_on+make_interval(months=>(ix+1)*step))::date,k.ends_before) finish) n
  UNION ALL
  SELECT c.vehicle_id,m.id,m.title,'maintenance',false,c.day,m."costHT"::numeric
  FROM calendar c JOIN public."MaintenanceRecord" m ON c.vehicle_id=m."vehicleId" AND m.status='completed'
  CROSS JOIN bounds b WHERE (((m."completedDate" AT TIME ZONE 'UTC') AT TIME ZONE b.tz)::date)=c.day
  UNION ALL
  SELECT c.vehicle_id,e.id,e.title,'expense',false,c.day,e."amountHT"::numeric
  FROM calendar c JOIN public."VehicleExpense" e ON c.vehicle_id=e."vehicleId"
  CROSS JOIN bounds b WHERE (((e."expenseDate" AT TIME ZONE 'UTC') AT TIME ZONE b.tz)::date)=c.day
  AND e.type NOT IN ('maintenance','repair')
  AND NOT EXISTS (SELECT FROM finance.cost k WHERE k.expense_id=e.id)
  UNION ALL
  SELECT c.vehicle_id,z.id::text,z.reference,'claim',false,c.day,
    CASE WHEN c.day=k.repair_on THEN k.repair_cost_ht ELSE 0 END
      - CASE WHEN c.day=k.insurer_recovery_on THEN z.montant_indemnise ELSE 0 END
  FROM calendar c JOIN public.sinistres z ON z.vehicle_id=c.vehicle_id
  JOIN finance.claim_cost k ON z.id=k.claim_id JOIN bounds b ON z.agency_id=b.agency
  WHERE c.day IN (k.repair_on,k.insurer_recovery_on)
  UNION ALL
  SELECT c.vehicle_id,z.id::text,z.reference,'claim',false,c.day,NULL
  FROM calendar c JOIN public.sinistres z ON z.vehicle_id=c.vehicle_id
  JOIN bounds b ON z.agency_id=b.agency
  LEFT JOIN finance.claim_cost k ON k.claim_id=z.id
  WHERE ((z.date_heure AT TIME ZONE b.tz)::date)=c.day
    AND (k.repair_cost_ht IS NULL OR (z.montant_indemnise>0 AND k.insurer_recovery_on IS NULL))
), coverage AS (
 SELECT c.vehicle_id,array_agg(DISTINCT category) missing
 FROM calendar c CROSS JOIN unnest(ARRAY['insurance','vignette','inspection','financing','maintenance','claim','infraction','other']) AS kinds(category)
 WHERE NOT EXISTS (SELECT FROM finance.cost_coverage f WHERE f.vehicle_id=c.vehicle_id AND f.category=kinds.category AND c.day>=f.starts_on AND c.day<f.ends_before)
 GROUP BY c.vehicle_id
), anomalies AS (
 SELECT r.id,r.reference,r."vehicleId" vehicle_id,
   CASE WHEN r.status='confirmed' THEN 'stale_confirmed'
        WHEN r."actualStartDate" IS NULL OR (r.status='completed' AND r."actualEndDate" IS NULL) THEN 'missing_dates'
        ELSE 'cross_agency' END reason
 FROM public."Reservation" r JOIN scoped s ON s.vehicle_id=r."vehicleId" CROSS JOIN bounds b
 WHERE coalesce(r."actualStartDate",r."startDate")<b.hi
   AND coalesce(r."actualEndDate",r."endDate")>=b.lo
   AND EXISTS (SELECT FROM periods p WHERE p.vehicle_id=s.vehicle_id AND
     p.stint @> coalesce(r."actualStartDate",r."startDate"))
   AND ((r.status='confirmed' AND r."actualStartDate" IS NULL AND r."startDate"<b.now_at)
     OR (r.status IN ('active','completed') AND NOT EXISTS (SELECT FROM leases l WHERE l.id=r.id)))
), incomplete AS (
 SELECT vehicle_id FROM anomalies WHERE reason<>'stale_confirmed'
 UNION
 SELECT l.vehicle_id FROM leases l JOIN public."RentalPaymentHistory" p ON p."reservationId"=l.id
 CROSS JOIN bounds b WHERE b.mode='cash' AND p."occurredAt" IS NULL
), amounts AS (
 SELECT vehicle_id,sum(ht*share) ht,sum(ttc*share) ttc,bool_or(ht IS NULL OR share IS NULL) missing FROM revenue GROUP BY vehicle_id
), charges AS (
 SELECT vehicle_id,sum(ht) ht,bool_or(ht IS NULL) missing,bool_or(estimated) estimated FROM charge GROUP BY vehicle_id
), cars AS (
 SELECT v.id "vehicleId",b.agency "agencyId",v.brand,v.model,v.plate,cat.name category,
   CASE WHEN a.missing OR i.vehicle_id IS NOT NULL THEN NULL ELSE coalesce(a.ht,0) END "revenueHT",
   CASE WHEN i.vehicle_id IS NOT NULL THEN NULL ELSE coalesce(a.ttc,0) END "revenueTTC",
   CASE WHEN c.missing OR f.missing IS NOT NULL THEN NULL ELSE coalesce(c.ht,0) END "costHT",
   coalesce(c.ht,0) "documentedCostHT", coalesce(c.estimated,false) "hasEstimates",
   coalesce(f.missing,'{}'::text[]) || CASE WHEN c.missing THEN ARRAY['source_cost'] ELSE '{}' END
      || CASE WHEN a.missing THEN ARRAY['tax'] ELSE '{}' END
      || CASE WHEN i.vehicle_id IS NOT NULL THEN ARRAY['revenue_source'] ELSE '{}' END "missing",
   u.available "availableDays",u.rented "rentedDays"
 FROM scoped s JOIN public."Vehicle" v ON v.id=s.vehicle_id
 JOIN public."VehicleCategory" cat ON cat.id=v."categoryId" CROSS JOIN bounds b
 LEFT JOIN usage u USING (vehicle_id) LEFT JOIN coverage f USING (vehicle_id)
 LEFT JOIN amounts a USING (vehicle_id) LEFT JOIN charges c USING (vehicle_id)
 LEFT JOIN incomplete i USING (vehicle_id)
), metrics AS (
 SELECT cars.*, "revenueHT"-"costHT" "marginHT",100*("revenueHT"-"costHT")/nullif("revenueHT",0) "marginPct",
 100*"rentedDays"/nullif("availableDays",0) utilization, "revenueHT"/nullif("rentedDays",0) "pricePerDayHT",
 "revenueTTC"/nullif("rentedDays",0) "pricePerDayTTC",
 "revenueHT"/nullif("availableDays",0) "revenuePerAvailableDayHT",
 CASE WHEN "revenueHT"-"costHT" < f.loss_below_ht THEN 'loss'
      WHEN "revenueHT"-"costHT" >= f.profitable_from_ht THEN 'profitable' END "marginSignal",
 CASE WHEN 100*"rentedDays"/nullif("availableDays",0)<f.underutilization_below_pct THEN true ELSE false END "lowUse"
 FROM cars LEFT JOIN finance.alert_settings f ON f.agency_id=cars."agencyId"
), group_totals AS (
 SELECT CASE WHEN grouping(category)=0 THEN 'category' WHEN grouping(model)=0 THEN 'model' ELSE 'agency' END kind,
   coalesce(category,nullif(concat_ws(' ',brand,model),''),"agencyId") label,
   CASE WHEN count("revenueHT")=count(*) THEN sum("revenueHT") END "revenueHT",
   CASE WHEN count("revenueTTC")=count(*) THEN sum("revenueTTC") END "revenueTTC",
   CASE WHEN count("costHT")=count(*) THEN sum("costHT") END "costHT",
   sum("rentedDays") "rentedDays",sum("availableDays") "availableDays"
 FROM cars GROUP BY GROUPING SETS ((category),(brand,model),("agencyId"))
), groups AS (
 SELECT *, "revenueHT"-"costHT" "marginHT",
 100*("revenueHT"-"costHT")/nullif("revenueHT",0) "marginPct",
 100*"rentedDays"/nullif("availableDays",0) utilization,
 "revenueHT"/nullif("rentedDays",0) "pricePerDayHT","revenueTTC"/nullif("rentedDays",0) "pricePerDayTTC" FROM group_totals
), cockpit_basis AS (
 SELECT coalesce(sum(r."totalTTC"),0) AS ttc
 FROM public."Reservation" r JOIN scoped s ON r."vehicleId"=s.vehicle_id CROSS JOIN bounds b
 WHERE r.status IN ('active','confirmed','completed') AND r."startDate">=b.lo AND r."startDate"<b.hi
 AND EXISTS (SELECT FROM periods p WHERE p.vehicle_id=s.vehicle_id AND p.stint @> r."startDate")
), totals AS (
 SELECT CASE WHEN count("revenueHT")=count(*) THEN sum("revenueHT") END "revenueHT",
   CASE WHEN count("revenueTTC")=count(*) THEN sum("revenueTTC") END "revenueTTC", CASE WHEN count("costHT")=count(*) THEN sum("costHT") END "costHT",
   sum("rentedDays") "rentedDays",sum("availableDays") "availableDays",count(*)::int "vehicleCount" FROM cars
), lines AS (
 SELECT id,source_id "sourceId", reference label,'reservation'::text source,
   min(((at AT TIME ZONE 'UTC') AT TIME ZONE b.tz)::date) AS day,sum(ht*share) ht,sum(ttc*share) ttc
 FROM revenue CROSS JOIN bounds b GROUP BY id,source_id,reference
 UNION ALL SELECT id,id,label,source,min(day),CASE WHEN bool_or(ht IS NULL) THEN NULL ELSE sum(ht) END,NULL
 FROM charge GROUP BY id,label,source
)
SELECT ${kind === "summary" ? Prisma.sql`
  (SELECT to_jsonb(t) || jsonb_build_object('agencyId',b.agency,
    'cockpitBasisTTC',(SELECT ttc FROM cockpit_basis),
    'marginHT',t."revenueHT"-t."costHT",'marginPct',100*(t."revenueHT"-t."costHT")/nullif(t."revenueHT",0),
     'vehicles',coalesce((SELECT jsonb_agg(to_jsonb(m)) FROM metrics m),'[]'),
    'utilization',100*t."rentedDays"/nullif(t."availableDays",0),
    'pricePerDayHT',t."revenueHT"/nullif(t."rentedDays",0),'pricePerDayTTC',t."revenueTTC"/nullif(t."rentedDays",0))
    FROM totals t CROSS JOIN bounds b)`
: kind === "search" ? Prisma.sql`jsonb_build_object('items',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.plate) FROM metrics m),'[]'),
  'groups',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.kind,g.label) FROM groups g),'[]'),
  'anomalies',coalesce((SELECT jsonb_agg(to_jsonb(a)) FROM (SELECT * FROM anomalies ORDER BY id LIMIT 25) a),'[]'),
  'anomalyCount',(SELECT count(*) FROM anomalies))`
: Prisma.sql`(SELECT to_jsonb(m) || jsonb_build_object('lines',
  coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.day DESC,d.id) FROM
    (SELECT * FROM lines ORDER BY day DESC,id LIMIT 31 OFFSET ${page*30}) d),'[]'))
  FROM metrics m)`} AS data
`;
}

export async function readReport(userId: string, input: ReportInput, kind: "summary" | "search" | "detail") {
  const [row] = await financeDb().$queryRaw<[{ data: unknown }]>(reportQuery(userId,input,kind));
  return row?.data ?? null;
}

type ContributionRow = {
  vehicleId: string; brand: string; model: string; plate: string;
  revenueHT: number | null; revenueTTC: number | null; costHT: number | null;
  marginHT: number | null; availableDays: number | null; rentedDays: number | null;
};
export type SummaryRow = Omit<ContributionRow,"vehicleId"|"brand"|"model"|"plate"> & { vehicles: ContributionRow[] };

export function contributions(current: SummaryRow, prior: SummaryRow) {
  const choose = {
    revenueHT: (row: ContributionRow) => row.revenueHT,
    revenueTTC: (row: ContributionRow) => row.revenueTTC,
    costHT: (row: ContributionRow) => row.costHT,
    marginHT: (row: ContributionRow) => row.marginHT,
    marginPct: (row: ContributionRow, all: SummaryRow) => ratio(row.marginHT, all.revenueHT,100),
    utilization: (row: ContributionRow, all: SummaryRow) => ratio(row.rentedDays,all.availableDays,100),
    pricePerDayHT: (row: ContributionRow, all: SummaryRow) => ratio(row.revenueHT,all.rentedDays),
    pricePerDayTTC: (row: ContributionRow, all: SummaryRow) => ratio(row.revenueTTC,all.rentedDays),
  };
  const earlier = new Map(prior.vehicles.map(v => [v.vehicleId,v]));
  const later = new Map(current.vehicles.map(v => [v.vehicleId,v]));
  return Object.fromEntries(Object.entries(choose).map(([key, get]) => [key,
    [...new Map([...earlier,...later]).values()].flatMap(v => {
      const before = earlier.get(v.vehicleId), after = later.get(v.vehicleId);
      const b = before ? get(before,prior) : 0;
      const a = after ? get(after,current) : 0;
      return a == null || b == null || a === b ? [] : [{ vehicleId:v.vehicleId, label:`${v.brand} ${v.model} · ${v.plate}`, delta:a-b }];
    }).sort((a,b) => Math.abs(b.delta)-Math.abs(a.delta)).slice(0,5),
  ]));
}

function ratio(numerator: number | null, denominator: number | null, scale = 1) {
  return numerator == null || !denominator ? null : scale * numerator / denominator;
}

export async function readMonthly(userId: string, input: ReportInput) {
  const [year, month] = input.period.through.split("-").map(Number);
  const iso = (time: number) => new Date(time).toISOString().slice(0,10);
  const windows = Array.from({ length:12 }, (_, index) => {
    const m = month - 12 + index;
    const from = iso(Date.UTC(year,m,1));
    const through = index === 11 ? input.period.through : iso(Date.UTC(year,m+1,0));
    return { from, through };
  });
  return financeDb().$queryRaw(Prisma.join(windows.map(period => Prisma.sql`
    SELECT ${period.from}::text AS month, x.data - 'vehicles' AS data FROM
      (${reportQuery(userId,{ ...input, period },"summary")}) x
  `)," UNION ALL "));
}

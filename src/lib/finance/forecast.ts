import { z } from "zod";
import { dateDuJourMaroc, FUSEAU_MAROC } from "@/lib/date-maroc";
import { financeDb } from "./access";
import { readReport } from "./report";

export const forecastInput=z.object({agencyId:z.string().trim().min(1).max(150),days:z.union([z.literal(30),z.literal(60),z.literal(90)])});
export type ForecastInput=z.infer<typeof forecastInput>;
type Historical={ revenueHT:number|null;availableDays:number|null;vehicleCount:number };
export type ForecastDay={day:string;available:number;occupied:number;pending:number;confirmedHT:number|null;confirmedTTC:number|null;activeHT:number|null;ambiguous:boolean};
export function estimatePerDay(historical:Historical|null,available:number,occupied:number) {
  if (!historical || historical.revenueHT===null || !historical.availableDays || !historical.vehicleCount) return null;
  return historical.revenueHT / historical.availableDays * Math.max(0, available-occupied);
}
export async function forecast(userId:string,input:ForecastInput) {
  const today=dateDuJourMaroc();
  const [year,month]=today.split("-").map(Number);
  const iso=(v:number)=>new Date(v).toISOString().slice(0,10);
  const from=iso(Date.UTC(year,month-2,1));
  const through=iso(Date.UTC(year,month-1,0));
  const history=await readReport(userId,{agencyId:input.agencyId,period:{from,through},mode:"prorata",page:0},"summary") as Historical|null;
  // PostgreSQL produces one row per day after grouping all vehicles and reservations.
  // Reservations crossing an agency boundary cannot be attributed safely.
  const rows=await financeDb().$queryRaw<ForecastDay[]>`
    WITH authorized AS (
      SELECT ${input.agencyId}::text AS agency WHERE EXISTS
      (SELECT FROM public."AgencyAccess" WHERE "userId"=${userId} AND "agencyId"=${input.agencyId})
    ), days AS (
      SELECT d::date AS day FROM generate_series(${today}::date+1,${today}::date+${input.days}::int,interval '1 day') d
    ), fleet AS (
      SELECT f.vehicle_id,d.day,d.day::timestamp AS civil_start,
        (d.day::timestamp AT TIME ZONE ${FUSEAU_MAROC}) AT TIME ZONE 'UTC' AS lo,
        ((d.day+1)::timestamp AT TIME ZONE ${FUSEAU_MAROC}) AT TIME ZONE 'UTC' AS hi,
        f.starts_on,f.ends_before
      FROM finance.fleet_period f JOIN authorized a ON a.agency=f.agency_id
      JOIN days d ON d.day>=f.starts_on AND (f.ends_before IS NULL OR d.day<f.ends_before)
    ), availability AS (
      SELECT f.*, NOT EXISTS (SELECT FROM finance.downtime x WHERE x.vehicle_id=f.vehicle_id
        AND x.starts_on<=f.day AND (x.ends_before IS NULL OR x.ends_before>f.day))
      AND NOT EXISTS (SELECT FROM public.sinistres z JOIN authorized a ON z.agency_id=a.agency
        WHERE z.vehicle_id=f.vehicle_id AND z.immobilisation_debut<f.hi AT TIME ZONE 'UTC'
          AND coalesce(z.immobilisation_fin_reelle,'infinity'::timestamptz)>f.lo AT TIME ZONE 'UTC') AS available
      FROM fleet f
    ), bookings AS (
      SELECT f.vehicle_id,f.day,r.id,r.status,r."startDate" dep,r."endDate" ret,r."totalTTC"::numeric ttc,
        (r."startDate">=(f.starts_on::timestamp AT TIME ZONE ${FUSEAU_MAROC}) AT TIME ZONE 'UTC'
          AND (f.ends_before IS NULL OR r."endDate"<=(f.ends_before::timestamp AT TIME ZONE ${FUSEAU_MAROC}) AT TIME ZONE 'UTC')) AS within_agency,
        CASE WHEN r."tvaRate" BETWEEN 0 AND 1 AND r."tvaAmount">0 AND r."subtotalHT"+r."tvaAmount"=r."totalTTC"
          THEN CASE WHEN abs(r."subtotalHT"-r."totalTTC"::numeric/(1+r."tvaRate"::numeric))<1
            THEN r."totalTTC"::numeric/(1+r."tvaRate"::numeric) ELSE r."subtotalHT"::numeric END
          WHEN r."totalTTC"=0 THEN 0 ELSE NULL END ht,
        extract(epoch FROM r."endDate"-r."startDate")::numeric/86400 duration_days,
        greatest(0,extract(epoch FROM greatest(f.lo,r."startDate")-r."startDate")::numeric/86400) da,
        least(extract(epoch FROM r."endDate"-r."startDate")::numeric/86400,
             extract(epoch FROM least(f.hi,r."endDate")-r."startDate")::numeric/86400) dz
      FROM availability f JOIN public."Reservation" r ON r."vehicleId"=f.vehicle_id
        AND r."startDate"<f.hi AND r."endDate">f.lo
        AND r."endDate">r."startDate"
        AND ((r.status='confirmed' AND r."actualStartDate" IS NULL AND r."startDate">current_timestamp AT TIME ZONE 'UTC')
             OR (r.status='active' AND r."actualStartDate" IS NOT NULL) OR r.status='pending')
    ), valued AS (
      SELECT *, (least(dz,floor(duration_days))-least(da,floor(duration_days))
        +coalesce((greatest(0,dz-floor(duration_days))-greatest(0,da-floor(duration_days)))/
          nullif(duration_days-floor(duration_days),0),0))/ceil(duration_days) share
      FROM bookings
    ), totals AS (
      SELECT f.day,count(*) FILTER (WHERE f.available)::int AS available,
        count(*) FILTER (WHERE f.available AND EXISTS (SELECT FROM bookings b WHERE b.vehicle_id=f.vehicle_id AND b.day=f.day AND b.status IN ('confirmed','active')))::int AS occupied,
        count(*) FILTER (WHERE f.available AND EXISTS (SELECT FROM bookings b WHERE b.vehicle_id=f.vehicle_id AND b.day=f.day AND b.status='pending'))::int AS pending
      FROM availability f GROUP BY f.day
    ), price AS (
      SELECT day,
        coalesce(bool_or(NOT within_agency) FILTER (WHERE status IN ('confirmed','active')),false) ambiguous,
        CASE WHEN bool_or(ht IS NULL OR NOT within_agency) FILTER (WHERE status='confirmed') THEN NULL ELSE coalesce(sum(ht*share) FILTER (WHERE status='confirmed'),0) END "confirmedHT",
        CASE WHEN bool_or(NOT within_agency) FILTER (WHERE status='confirmed') THEN NULL ELSE coalesce(sum(ttc*share) FILTER (WHERE status='confirmed'),0) END "confirmedTTC",
        CASE WHEN bool_or(ht IS NULL OR NOT within_agency) FILTER (WHERE status='active') THEN NULL ELSE coalesce(sum(ht*share) FILTER (WHERE status='active'),0) END "activeHT"
      FROM valued GROUP BY day
    )
    SELECT d.day::text,coalesce(t.available,0)::int available,coalesce(t.occupied,0)::int occupied,
      coalesce(t.pending,0)::int pending,
      CASE WHEN p.day IS NULL THEN 0 ELSE p."confirmedHT" END AS "confirmedHT",
      CASE WHEN p.day IS NULL THEN 0 ELSE p."confirmedTTC" END AS "confirmedTTC",
      CASE WHEN p.day IS NULL THEN 0 ELSE p."activeHT" END AS "activeHT",coalesce(p.ambiguous,false) ambiguous
    FROM days d LEFT JOIN totals t USING(day) LEFT JOIN price p USING(day) ORDER BY d.day
  `;
  return {asOf:today,history:{from,through},actual:history?.revenueHT??null,
    days:rows.map(row=>({ ...row, confirmedHT:row.confirmedHT===null?null:Number(row.confirmedHT),
      confirmedTTC:row.confirmedTTC===null?null:Number(row.confirmedTTC),activeHT:row.activeHT===null?null:Number(row.activeHT),
      estimateHT:row.ambiguous?null:estimatePerDay(history,Number(row.available),Number(row.occupied)) }))};
}

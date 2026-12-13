export type ForecastMetricDay = {day:string;available:number;occupied:number;pending:number;confirmedHT:number|null;confirmedTTC:number|null;activeHT:number|null;estimateHT:number|null;ambiguous?:boolean};
export function addKnown(values:(number|null)[]) {
  return values.some(v=>v===null) ? null : values.reduce<number>((sum,v)=>sum+(v??0),0);
}
export function forecastSummary(days:ForecastMetricDay[]) {
  return {
    reservedHT:addKnown(days.map(d=>d.confirmedHT)),
    reservedTTC:addKnown(days.map(d=>d.confirmedTTC)),
    activeHT:addKnown(days.map(d=>d.activeHT)),
    estimateHT:addKnown(days.map(d=>d.estimateHT)),
  };
}
export function monthlyProjection(actualHT:number|null, days:ForecastMetricDay[], month:string) {
  const remaining=days.filter(d=>d.day.startsWith(month));
  return addKnown([actualHT,...remaining.flatMap(d=>[d.confirmedHT,d.activeHT,d.estimateHT])]);
}
export function requiredUtilization(rented:number|null,available:number|null,targetPct:number|null,days:ForecastMetricDay[]) {
  if (rented===null || available===null || targetPct===null || !days.length) return null;
  const futureCapacity=days.reduce((sum,d)=>sum+d.available,0);
  const needed=Math.max(0, (available+futureCapacity)*targetPct/100-rented);
  return { perDay:needed/days.length, futureCapacity };
}

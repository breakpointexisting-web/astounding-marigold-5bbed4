export function goalProgress(actual:number|null, target:number|null, remainingDays:number) {
  if (actual===null || target===null || !Number.isFinite(actual) || target<=0) return null;
  return {percent:actual/target*100,difference:actual-target,
    requiredPerDay:remainingDays>0?Math.max(0,target-actual)/remainingDays:null};
}

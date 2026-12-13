import { describe,expect,it } from "vitest";
import { goalProgress } from "@/lib/finance/goal-math";
import { addKnown, forecastSummary, monthlyProjection, requiredUtilization } from "@/lib/finance/forecast-math";

const row=(day:string,confirmedHT:number|null,estimateHT:number|null)=>({
  day, available:10,occupied:3,pending:2,confirmedHT,confirmedTTC:confirmedHT===null?null:confirmedHT*1.2,
  activeHT:20,estimateHT,
});
describe("objectifs et prévisions",()=>{
  it("distingue un objectif manquant, le zéro réel et un mois terminé",()=>{
    expect(goalProgress(0,100,5)).toEqual({percent:0,difference:-100,requiredPerDay:20});
    expect(goalProgress(null,100,5)).toBeNull();
    expect(goalProgress(150,100,0)?.requiredPerDay).toBeNull();
    expect(goalProgress(150,100,2)?.requiredPerDay).toBe(0);
  });
  it("sépare confirmé, locations en cours et estimation sans inclure les attentes",()=>{
    const days=[row("2026-02-27",100,10),row("2026-03-01",200,20)];
    expect(forecastSummary(days)).toEqual({reservedHT:300,reservedTTC:360,activeHT:40,estimateHT:30});
    expect(monthlyProjection(50,days,"2026-02")).toBe(180);
  });
  it("ne remplace pas une donnée inconnue par zéro",()=>{
    expect(addKnown([20,null])).toBeNull();
    expect(monthlyProjection(100,[row("2026-02-27",null,50)],"2026-02")).toBeNull();
    expect(forecastSummary([row("2026-02-27",20,null)]).estimateHT).toBeNull();
  });
  it("calcule le rythme d’utilisation sur la capacité future",()=>{
    expect(requiredUtilization(30,50,50,[row("2026-02-27",100,10),row("2026-02-28",100,10)]))
      .toEqual({perDay:2.5,futureCapacity:20});
    expect(requiredUtilization(30,null,50,[])).toBeNull();
  });
});

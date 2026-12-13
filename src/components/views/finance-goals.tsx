"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { dateDuJourMaroc } from "@/lib/date-maroc";
import { goalProgress } from "@/lib/finance/goal-math";

type Goal={version:number;revenueHT:string|null;utilizationPct:string|null;recordedAt:string};
type Current={revenueHT:number|null;revenueTTC:number|null;utilization:number|null;availableDays:number|null;rentedDays:number|null};
type Data={goals:Goal[];current:Current|null;tvaRate:number|null};
const money=(n:number|null,basis="HT")=>n===null ? "—" : new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(n)+" MAD "+basis;
const pct=(n:number|null)=>n===null ? "—" : new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1,minimumFractionDigits:1}).format(n)+" %";

export function FinanceGoals({agencyId,canEdit}:{agencyId:string;canEdit:boolean}) {
  const {lang}=useI18n(), ar=lang==="ar";
  const l=(fr:string,arabic:string)=>ar?arabic:fr;
  const today=dateDuJourMaroc();
  const [month,setMonth]=useState(today.slice(0,7));
  const [data,setData]=useState<Data|null>(null);
  const [displayTTC,setDisplayTTC]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const currentMonth=today.slice(0,7)===month;
  const [year,n]=month.split("-").map(Number);
  const days=Number.isFinite(year)&&Number.isFinite(n)?new Date(Date.UTC(year,n,0)).getUTCDate():0;
  const remaining=currentMonth ? days-Number(today.slice(-2)) : 0;
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/finance/goals",{method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,
      body:JSON.stringify({action:"read",agencyId,month:month+"-01"})})
      .then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<Data>;})
      .then(result=>{if(!abort.signal.aborted){setData(result);setError("");}})
      .catch(()=>{if(!abort.signal.aborted){setData(null);setError(l("Objectifs indisponibles.","الأهداف غير متاحة."));}});
    return ()=>abort.abort();
  },[agencyId,month,refresh,ar]);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form=event.currentTarget, values=new FormData(form);
    const toValue=(key:string)=>String(values.get(key)??"").trim() || null;
    setBusy(true);setError("");
    try {
      const r=await fetch("/api/finance/goals",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        action:"save",agencyId,month:month+"-01",revenueHT:toValue("revenueHT"),utilizationPct:toValue("utilizationPct"),
      })});
      if(!r.ok)throw Error();
      setData(null);setRefresh(x=>x+1);
    } catch {setError(l("Impossible d’enregistrer cet objectif.","تعذر حفظ هذا الهدف."));}
    finally {setBusy(false);}
  }
  const goal=data?.goals[0], current=data?.current;
  const revenueGoal=goal?.revenueHT==null?null:Number(goal.revenueHT);
  const utilizationGoal=goal?.utilizationPct==null?null:Number(goal.utilizationPct);
  const income=goalProgress(current?.revenueHT??null,revenueGoal,remaining);
  const occupancy=goalProgress(current?.utilization??null,utilizationGoal,0);
  return <section className="space-y-3 rounded-lg border p-3" aria-labelledby="finance-goals-title">
    <h2 id="finance-goals-title" className="text-lg font-semibold">{l("Objectifs mensuels","الأهداف الشهرية")}</h2>
    <p className="text-sm">{l("CA HT réalisé au prorata et utilisation de l’agence.","الإيراد دون ضريبة حسب مدة الإيجار واستخدام الوكالة.")}</p>
    <label className="block max-w-xs">{l("Mois","الشهر")}<Input type="month" value={month} min="2000-01" max="2100-12" onChange={e=>{if(e.target.value){setData(null);setMonth(e.target.value);}}}/></label>
    {error && <p role="alert">{error}</p>}
    {!data&&!error && <p role="status">{l("Chargement…","جار التحميل…")}</p>}
    {data && !goal && <p>{l("Aucun objectif pour ce mois. L’administrateur peut en créer un.","لا يوجد هدف لهذا الشهر. يمكن للمسؤول إنشاء هدف.")}</p>}
    {goal && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={displayTTC} onChange={e=>setDisplayTTC(e.target.checked)}/>{l("Afficher le CA et l’objectif en TTC","عرض الإيراد والهدف شامل الضريبة")}</label>}
    {goal && <dl className="grid gap-2 sm:grid-cols-2">
      <div className="rounded border p-3"><dt>{displayTTC?l("CA TTC","الإيراد شامل الضريبة"):l("CA HT","الإيراد دون ضريبة")}</dt>
        <dd>{displayTTC?money(current?.revenueTTC??null,"TTC"):money(current?.revenueHT??null)} / {displayTTC?money(revenueGoal!==null && data?.tvaRate!==null && data?.tvaRate!==undefined ? revenueGoal*(1+data.tvaRate):null,"TTC"):money(revenueGoal)}</dd>
        {displayTTC && <dd className="text-xs">{l("Objectif TTC calculé au taux actuel de l’application.","الهدف شامل الضريبة محسوب بالمعدل الحالي.")}</dd>}
        <dd>{l("Atteint","المحقق")} : {pct(income?.percent??null)} · {l("Écart","الفارق")} : {money(income?.difference??null)}</dd>
        <dd>{l("Rythme nécessaire par jour restant","المعدل المطلوب يومياً")} : {money(income?.requiredPerDay??null)}</dd>
      </div>
      <div className="rounded border p-3"><dt>{l("Utilisation","الاستخدام")}</dt>
        <dd>{pct(current?.utilization??null)} / {pct(utilizationGoal)}</dd>
        <dd>{l("Atteint","المحقق")} : {pct(occupancy?.percent??null)}</dd>
        <dd>{l("Écart en points","الفارق بالنقاط")} : {occupancy ? new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(occupancy.difference) : "—"}</dd>
        <dd>{l("Rythme nécessaire : données de disponibilité à confirmer.","المعدل المطلوب: يجب تأكيد بيانات التوفر.")}</dd>
      </div>
    </dl>}
    {canEdit && <details><summary className="cursor-pointer font-medium">{l("Définir ou modifier l’objectif","تحديد أو تعديل الهدف")}</summary>
      <form key={goal?.version??"none"} onSubmit={e=>void save(e)} className="mt-2 grid gap-2 sm:grid-cols-2">
        <label>{l("CA HT (MAD)","الإيراد دون ضريبة (درهم)")}<Input name="revenueHT" type="number" min="0.01" step="0.01" defaultValue={goal?.revenueHT??""}/></label>
        <label>{l("Utilisation (%)","الاستخدام (٪)")}<Input name="utilizationPct" type="number" min="0.01" max="100" step="0.01" defaultValue={goal?.utilizationPct??""}/></label>
        <Button disabled={busy}>{l("Enregistrer","حفظ")}</Button>
      </form>
    </details>}
    {goal && <details><summary>{l("Historique des modifications","سجل التعديلات")}</summary>
      <ul>{data?.goals.map(g=><li key={g.version} className="text-sm"><bdi>{new Date(g.recordedAt).toLocaleDateString(ar?"ar-MA":"fr-MA",{timeZone:"Africa/Casablanca"})}</bdi>
        {" · "}{money(g.revenueHT===null?null:Number(g.revenueHT))} · {pct(g.utilizationPct===null?null:Number(g.utilizationPct))}</li>)}</ul>
    </details>}
  </section>;
}
